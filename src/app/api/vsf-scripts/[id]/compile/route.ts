import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import ts from "typescript";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const script = await prisma.vsfEngineScript.findUnique({
      where: { id },
      select: {
        id: true,
        title: true,
        language: true,
        scriptType: true,
        code: true,
        updatedAt: true,
      },
    });

    if (!script) {
      return NextResponse.json(
        { error: "VSF Engine script not found" },
        { status: 404 }
      );
    }

    const transpiled = ts.transpileModule(script.code, {
      compilerOptions: {
        target: ts.ScriptTarget.ES2020,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
        allowJs: true,
        removeComments: false,
      },
      reportDiagnostics: true,
    });

    const errors = (transpiled.diagnostics || [])
      .filter((d) => d.category === ts.DiagnosticCategory.Error)
      .map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));

    if (errors.length > 0) {
      return NextResponse.json(
        { error: `Script compile error: ${errors.join("; ")}` },
        { status: 422 }
      );
    }

    return NextResponse.json({
      id: script.id,
      title: script.title,
      language: script.language,
      scriptType: script.scriptType,
      updatedAt: script.updatedAt.toISOString(),
      compiledCode: transpiled.outputText,
    });
  } catch (error) {
    console.error("GET /api/vsf-scripts/[id]/compile error:", error);
    return NextResponse.json(
      { error: "Failed to compile VSF Engine script" },
      { status: 500 }
    );
  }
}
