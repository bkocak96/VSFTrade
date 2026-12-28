import { PrismaClient } from "@prisma/client";
import net from "net";
import { spawn } from "child_process";

const WRITE_OPERATIONS = new Set([
  "create",
  "createMany",
  "createManyAndReturn",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "upsert",
  "delete",
  "deleteMany",
]);

const IDLE_DISCONNECT_MS = 1500;
const RETRY_BACKOFF_MS = [200, 500, 1000, 1800, 2500];

function getDatasourceUrl() {
  const raw = process.env.DATABASE_URL ?? "";
  if (!raw) return undefined;
  let url = raw.replace("@localhost:", "@127.0.0.1:");
  if (!url.includes("pgbouncer=true")) {
    const sep = url.includes("?") ? "&" : "?";
    url = `${url}${sep}pgbouncer=true&connection_limit=1`;
  }
  if (!url.includes("pool_timeout=")) {
    url = `${url}&pool_timeout=30&connect_timeout=15`;
  }
  return url;
}

function checkPortListening(port: number, host = "127.0.0.1"): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(500);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
    socket.connect(port, host);
  });
}

let dbBootPromise: Promise<void> | null = null;

async function ensureLocalPostgresRunning(): Promise<void> {
  if (await checkPortListening(54321)) return;
  if (dbBootPromise) return dbBootPromise;

  dbBootPromise = (async () => {
    try {
      const isWin = process.platform === "win32";
      const cmd = isWin ? "npx.cmd" : "npx";
      const child = spawn(
        cmd,
        ["prisma", "dev", "-n", "vsftrade", "--db-port", "54321"],
        {
          cwd: process.cwd(),
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        }
      );
      child.unref();

      for (let i = 0; i < 25; i++) {
        await new Promise((r) => setTimeout(r, 400));
        if (await checkPortListening(54321)) {
          return;
        }
      }
    } catch {
      // Ignore boot helper error
    } finally {
      dbBootPromise = null;
    }
  })();

  return dbBootPromise;
}

function isTransientConnectionError(err: unknown): boolean {
  if (!err) return false;
  const anyErr = err as Record<string, any>;
  const code = String(anyErr?.code || anyErr?.errorCode || "");
  if (["P1001", "P1002", "P1008", "P1017", "P2024"].includes(code)) {
    return true;
  }
  const msg = String(anyErr?.message || err);
  return (
    msg.includes("Engine is not yet connected") ||
    msg.includes("Can't reach database server") ||
    msg.includes("Connection closed") ||
    msg.includes("Server has closed the connection") ||
    msg.includes("Timed out fetching a new connection") ||
    msg.includes("Response from the Engine was empty") ||
    msg.includes("ECONNREFUSED") ||
    msg.includes("ECONNRESET") ||
    msg.includes("ETIMEDOUT") ||
    msg.includes("EPIPE")
  );
}

function getLatestPrismaClientCtor(): typeof PrismaClient {
  try {
    const req = eval("require") as NodeRequire;
    if (req && req.cache) {
      for (const k of Object.keys(req.cache)) {
        if (k.includes(".prisma") || k.includes("@prisma")) {
          delete req.cache[k];
        }
      }
      const freshMod = req("@prisma/client");
      if (freshMod && freshMod.PrismaClient) {
        return freshMod.PrismaClient;
      }
    }
  } catch {
    // Fallback to static import
  }
  return PrismaClient;
}

function createPrismaClient(): PrismaClient {
  const FreshCtor = getLatestPrismaClientCtor();
  const base = new FreshCtor({
    datasourceUrl: getDatasourceUrl(),
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

  let activeOps = 0;
  let isConnected = false;
  let connectPromise: Promise<void> | null = null;
  let disconnectPromise: Promise<void> | null = null;
  let idleTimer: ReturnType<typeof setTimeout> | null = null;

  const ensureConnected = async (): Promise<void> => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (disconnectPromise) {
      await disconnectPromise.catch(() => {});
    }
    if (isConnected && !connectPromise) {
      return;
    }
    if (!connectPromise) {
      connectPromise = (async () => {
        await ensureLocalPostgresRunning();
        await base.$connect();
        isConnected = true;
      })().finally(() => {
        connectPromise = null;
      });
    }
    await connectPromise;
  };

  const forceReconnect = async (): Promise<void> => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (connectPromise) {
      await connectPromise.catch(() => {});
    }
    if (disconnectPromise) {
      await disconnectPromise.catch(() => {});
    }
    isConnected = false;
    connectPromise = (async () => {
      await base.$disconnect().catch(() => {});
      await ensureLocalPostgresRunning();
      await base.$connect();
      isConnected = true;
    })().finally(() => {
      connectPromise = null;
    });
    await connectPromise;
  };

  const scheduleIdleDisconnect = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      idleTimer = null;
      if (activeOps === 0 && !connectPromise && isConnected) {
        isConnected = false;
        disconnectPromise = base
          .$disconnect()
          .catch(() => {})
          .finally(() => {
            disconnectPromise = null;
          });
      }
    }, IDLE_DISCONNECT_MS);
  };

  const extended = base.$extends({
    client: {
      async $releaseIdleConnection(): Promise<void> {
        if (idleTimer) {
          clearTimeout(idleTimer);
          idleTimer = null;
        }
        if (connectPromise) {
          await connectPromise.catch(() => {});
        }
        if (activeOps === 0 && isConnected) {
          isConnected = false;
          disconnectPromise = base
            .$disconnect()
            .catch(() => {})
            .finally(() => {
              disconnectPromise = null;
            });
          await disconnectPromise;
        }
      },
    },
    query: {
      $allModels: {
        async $allOperations({ model, operation, args, query }) {
          if (idleTimer) {
            clearTimeout(idleTimer);
            idleTimer = null;
          }
          activeOps++;
          try {
            let lastErr: unknown;
            for (let attempt = 0; attempt <= RETRY_BACKOFF_MS.length; attempt++) {
              try {
                await ensureConnected();
                const result = await query(args);
                if (
                  WRITE_OPERATIONS.has(operation) &&
                  model !== "MarketCandle" &&
                  model !== "MarketDataSync"
                ) {
                  void import("@/lib/auto-backup-sync")
                    .then((mod) => mod.scheduleDatabaseJsonSync())
                    .catch(() => {});
                }
                return result;
              } catch (err) {
                lastErr = err;
                if (
                  attempt < RETRY_BACKOFF_MS.length &&
                  isTransientConnectionError(err)
                ) {
                  await new Promise((r) =>
                    setTimeout(r, RETRY_BACKOFF_MS[attempt])
                  );
                  await forceReconnect().catch(() => {});
                  continue;
                }
                throw err;
              }
            }
            throw lastErr;
          } finally {
            activeOps = Math.max(0, activeOps - 1);
            if (activeOps === 0) {
              scheduleIdleDisconnect();
            }
          }
        },
      },
    },
  });

  return extended as unknown as PrismaClient;
}

const globalForPrisma = globalThis as unknown as {
  prismaPooledV28?: PrismaClient;
  prismaPooledV29?: PrismaClient;
  prismaPooledV30?: PrismaClient;
  prismaPooledV31?: PrismaClient;
  prismaPooledV32?: PrismaClient;
  prismaPooledV33?: PrismaClient;
  prismaPooledV34?: PrismaClient;
  prismaPooledV35?: PrismaClient;
  prismaPooledV36?: PrismaClient;
  prismaPooledV37: PrismaClient | undefined;
};

for (const oldKey of [
  "prismaPooledV28",
  "prismaPooledV29",
  "prismaPooledV30",
  "prismaPooledV31",
  "prismaPooledV32",
  "prismaPooledV33",
  "prismaPooledV34",
  "prismaPooledV35",
  "prismaPooledV36",
] as const) {
  if (globalForPrisma[oldKey]) {
    (globalForPrisma[oldKey] as any).$disconnect?.().catch?.(() => {});
    delete globalForPrisma[oldKey];
  }
}

export const prisma =
  globalForPrisma.prismaPooledV37 ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prismaPooledV37 = prisma;
}

export async function releasePrismaConnection(): Promise<void> {
  try {
    const fn = (prisma as unknown as { $releaseIdleConnection?: () => Promise<void> })
      .$releaseIdleConnection;
    if (typeof fn === "function") {
      await fn();
    } else {
      await prisma.$disconnect();
    }
  } catch {
    // Ignore disconnect errors
  }
}
