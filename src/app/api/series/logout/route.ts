import { NextResponse } from "next/server";
import { getSeriesSession } from "@/lib/seriesSession";

export async function POST() {
  const session = await getSeriesSession();
  session.destroy();
  return NextResponse.json({ ok: true });
}
