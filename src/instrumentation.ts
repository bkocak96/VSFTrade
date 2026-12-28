export async function register() {
  // US-157: otomatik veri turu yalnızca Node sunucusunda
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startAutoSync } = await import("./lib/auto-sync");
    startAutoSync();
  }
}
