import { NextResponse } from "next/server";

const AGENT_URL = process.env.AGENT_URL || "";
const AGENT_SECRET = process.env.AGENT_SECRET || "";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const file = searchParams.get("file") || "core";
  try {
    const res = await fetch(`${AGENT_URL}/memory?file=${file}`, {
      headers: { "X-Dashboard-Secret": AGENT_SECRET },
      cache: "no-store",
    });
    if (!res.ok) throw new Error("Agent unreachable");
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ content: "" }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const body = await req.json();
  try {
    const res = await fetch(`${AGENT_URL}/memory`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Dashboard-Secret": AGENT_SECRET,
      },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ error: "offline" }, { status: 503 });
  }
}
