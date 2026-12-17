import { requireSession } from "@/lib/api-auth";
import { deleteGiftVoucher, updateGiftVoucher } from "@/lib/gift-vouchers";
import { nowIso } from "@/lib/ids";
import type { VoucherStatus } from "@/lib/types";
import { NextResponse } from "next/server";

const STATUSES: VoucherStatus[] = ["active", "used", "cancelled"];

/** Marquer utilisé / annuler / réactiver, notes internes. */
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const { error } = await requireSession(["admin", "staff"]);
  if (error) return error;

  const body = await req.json().catch(() => ({}));
  const patch: Parameters<typeof updateGiftVoucher>[1] = {};
  if (body.voucher_status !== undefined) {
    const status = body.voucher_status as VoucherStatus;
    if (!STATUSES.includes(status)) {
      return NextResponse.json({ error: "Statut invalide" }, { status: 400 });
    }
    patch.voucher_status = status;
    patch.used_at = status === "used" ? nowIso() : null;
  }
  if (body.internal_notes !== undefined) {
    patch.internal_notes = String(body.internal_notes).trim().slice(0, 1000);
  }
  const voucher = await updateGiftVoucher(params.id, patch);
  if (!voucher) {
    return NextResponse.json({ error: "Bon cadeau introuvable" }, { status: 404 });
  }
  return NextResponse.json({ voucher });
}

/** Suppression définitive (admin). */
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  const { error } = await requireSession(["admin"]);
  if (error) return error;
  const ok = await deleteGiftVoucher(params.id);
  if (!ok) return NextResponse.json({ error: "Bon cadeau introuvable" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
