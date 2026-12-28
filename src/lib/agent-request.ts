/** US-147 / US-149: Yerel Claude Code süreci başlatan uçların ortak yardımcıları. */
import { NextRequest, NextResponse } from "next/server";
import { findClaudeCli, type ClaudeAgent } from "@/lib/claude-ta-runner";
import { checkLocalRequest } from "@/lib/local-origins";

/** Yabancı kaynaklı (403, US-223 ortak listesi) veya JSON olmayan (415) istekleri reddeder. */
export function rejectUntrustedRequest(
  request: NextRequest,
  allowedTypes: string[] = ["application/json"]
): NextResponse | null {
  const rejected = checkLocalRequest(request.method, request.headers);
  if (rejected) {
    return NextResponse.json({ success: false, ...rejected }, { status: 403 });
  }
  const contentType = (request.headers.get("content-type") || "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!allowedTypes.includes(contentType)) {
    return NextResponse.json(
      { success: false, error: `Content-Type ${allowedTypes.join(" ya da ")} olmalı.` },
      { status: 415 }
    );
  }
  return null;
}

export function runnerInfo(agent: ClaudeAgent, model: string) {
  return {
    runner: "claude-code" as const,
    agent,
    model,
    sessionPersistence: false,
  };
}

export function dryRunInfo(agent: ClaudeAgent, model: string) {
  return {
    ...runnerInfo(agent, model),
    cliFound: findClaudeCli() !== null,
  };
}

export function conflictResponse(tr: string, en: string): NextResponse {
  return NextResponse.json(
    { success: false, error: `${tr} / ${en}` },
    { status: 409 }
  );
}
