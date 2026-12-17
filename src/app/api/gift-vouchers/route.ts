import { requireSession } from "@/lib/api-auth";
import { sendGiftVoucherEmail } from "@/lib/club-emails";
import { publicOrigin } from "@/lib/club-format";
import { parseGiftVoucherInput } from "@/lib/gift-voucher-input";
import {
  createGiftVoucher,
  isVoucherExpired,
  listGiftVouchers,
  updateGiftVoucher,
} from "@/lib/gift-vouchers";
import { nowIso } from "@/lib/ids";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const { error } = await requireSession(["admin", "staff"]);
  if (error) return error;
  const vouchers = (await listGiftVouchers()).map((v) => ({
    ...v,
    is_expired: isVoucherExpired(v),
  }));
  return NextResponse.json({ vouchers });
}

/** Crée un bon cadeau ; `send: true` l'envoie aussitôt par email. */
export async function POST(req: Request) {
  const gate = await requireSession(["admin", "staff"]);
  if (gate.error || !gate.session) return gate.error;

  const body = await req.json().catch(() => ({}));
  const parsed = parseGiftVoucherInput(body);
  if (parsed.error !== null) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const voucher = await createGiftVoucher(parsed.input, gate.session.user.id);
  if (!body.send) {
    return NextResponse.json({ voucher }, { status: 201 });
  }

  const result = await sendGiftVoucherEmail(voucher, publicOrigin(req));
  // Envoi simulé (pas de clé Brevo) : le bon reste « non envoyé ».
  const updated = result.simulated
    ? voucher
    : await updateGiftVoucher(voucher._id, {
        send_status: result.ok ? "sent" : "failed",
        sent_at: result.ok ? nowIso() : null,
        provider_message_id: result.provider_message_id || "",
      });
  return NextResponse.json(
    {
      voucher: updated ?? voucher,
      email_ok: result.ok,
      simulated: result.simulated,
      error: result.ok ? undefined : result.error || "Envoi impossible",
    },
    { status: 201 }
  );
}
