import { NextResponse } from "next/server";

const AGENT_URL = process.env.AGENT_URL || "";
const AGENT_SECRET = process.env.AGENT_SECRET || "";

const headers = () => ({ "X-Dashboard-Secret": AGENT_SECRET });

export async function GET() {
  try {
    const res = await fetch(`${AGENT_URL}/schedules`, { headers: headers(), cache: "no-store" });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ schedules: [] }, { status: 503 });
  }
}

export async function POST(req: Request) {
  const body = await req.json();
  try {
    const res = await fetch(`${AGENT_URL}/schedules`, {
      method: "POST",
      headers: { ...headers(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return NextResponse.json(await res.json());
  } catch {
    return NextResponse.json({ error: "offline" }, { status: 503 });
  }
}
