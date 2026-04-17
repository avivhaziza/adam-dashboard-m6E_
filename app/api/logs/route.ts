import { NextResponse } from "next/server";

const AGENT_URL = process.env.AGENT_URL || "";
const AGENT_SECRET = process.env.AGENT_SECRET || "";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = searchParams.get("limit") || "50";
  try {
    const res = await fetch(`${AGENT_URL}/logs?limit=${limit}`, {
      headers: { "X-Dashboard-Secret": AGENT_SECRET },
      cache: "no-store",
    });
    if (!res.ok) throw new Error("Agent unreachable");
    const data = await res.json();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json({ logs: [] }, { status: 503 });
  }
}
