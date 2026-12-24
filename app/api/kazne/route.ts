/** Izmjene kazni koje važe odmah — čitaju ih pitanja i igra (`PenaltyNote.tsx`). */

import { NextResponse } from "next/server";
import { PENALTIES_ENABLED } from "@/lib/config";
import { izmjeneZaSajt } from "@/lib/kazneSkladiste";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(PENALTIES_ENABLED ? await izmjeneZaSajt() : {}, { headers: { "Cache-Control": "no-store" } });
}
