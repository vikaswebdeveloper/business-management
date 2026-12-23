import { NextResponse } from "next/server";
import { liveStamp } from "@/lib/live-stamp";

// A tiny "has anything changed?" marker for the open page. The browser asks every few seconds and refreshes
// the page when the marker moves, so entries made by other logins (or on another device) show up on their own.
// It returns only numbers, never any data.

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET() {
  const s = await liveStamp();
  if (s === null) return NextResponse.json({ stamp: null }, { status: 401, headers: NO_STORE });
  return NextResponse.json({ stamp: s }, { headers: NO_STORE });
}
