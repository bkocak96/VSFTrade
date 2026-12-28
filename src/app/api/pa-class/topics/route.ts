import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { scheduleDatabaseJsonSync } from "@/lib/auto-backup-sync";

function extractLeadingTopicNumber(title: string): number | null {
  const m = String(title).trim().match(/^(\d+)[\.\)\-\s]/);
  return m ? parseInt(m[1], 10) : null;
}

function getEffectiveOrder(topic: { title: string; order: number }): number {
  const parsed = extractLeadingTopicNumber(topic.title);
  if (parsed !== null) return parsed;
  return topic.order > 0 ? topic.order : Number.MAX_SAFE_INTEGER;
}

export async function GET() {
  try {
    const topics = await prisma.paTopic.findMany({
      include: {
        materials: {
          orderBy: { createdAt: "asc" },
        },
      },
      orderBy: [{ order: "asc" }, { title: "asc" }],
    });

    topics.sort((a, b) => {
      const ordDiff = getEffectiveOrder(a) - getEffectiveOrder(b);
      if (ordDiff !== 0) return ordDiff;
      return a.title.localeCompare(b.title, "tr", { numeric: true });
    });

    return NextResponse.json(topics);
  } catch (error) {
    console.error("GET /api/pa-class/topics error:", error);
    return NextResponse.json(
      { error: "Failed to fetch PA topics" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title } = body;

    if (!title || String(title).trim().length < 2) {
      return NextResponse.json(
        { error: "Topic title must be at least 2 characters" },
        { status: 400 }
      );
    }

    const cleanTitle = String(title).trim();
    let nextOrder = extractLeadingTopicNumber(cleanTitle);
    if (nextOrder === null) {
      const agg = await prisma.paTopic.aggregate({ _max: { order: true } });
      const count = await prisma.paTopic.count();
      nextOrder = Math.max(agg._max.order ?? 0, count) + 1;
    }

    const created = await prisma.paTopic.create({
      data: {
        title: cleanTitle,
        order: nextOrder,
      },
      include: {
        materials: true,
      },
    });

    scheduleDatabaseJsonSync();
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("POST /api/pa-class/topics error:", error);
    return NextResponse.json(
      { error: "Failed to create PA topic" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const body = await request.json().catch(() => ({}));
    const id = searchParams.get("id") || (body.id ? String(body.id) : "");

    if (!id) {
      return NextResponse.json(
        { error: "Topic ID is required" },
        { status: 400 }
      );
    }

    const existing = await prisma.paTopic.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json(
        { error: "PA topic not found" },
        { status: 404 }
      );
    }

    const cleanTitle =
      typeof body.title === "string" && body.title.trim().length >= 2
        ? body.title.trim()
        : existing.title;

    const leadingOrder = extractLeadingTopicNumber(cleanTitle);
    const nextOrder =
      typeof body.order === "number"
        ? body.order
        : leadingOrder !== null
        ? leadingOrder
        : existing.order;

    const updated = await prisma.paTopic.update({
      where: { id },
      data: {
        title: cleanTitle,
        order: nextOrder,
      },
      include: {
        materials: {
          orderBy: { createdAt: "asc" },
        },
      },
    });

    scheduleDatabaseJsonSync();
    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH /api/pa-class/topics error:", error);
    return NextResponse.json(
      { error: "Failed to update PA topic" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json(
        { error: "Topic ID parameter is required" },
        { status: 400 }
      );
    }

    await prisma.paTopic.delete({
      where: { id },
    });

    scheduleDatabaseJsonSync();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/pa-class/topics error:", error);
    return NextResponse.json(
      { error: "Failed to delete PA topic" },
      { status: 500 }
    );
  }
}
