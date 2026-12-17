import { requireSession } from "@/lib/api-auth";
import { sendGiftVoucherEmail } from "@/lib/club-emails";
import { publicOrigin } from "@/lib/club-format";
import { findGiftVoucher, updateGiftVoucher } from "@/lib/gift-vouchers";
import { nowIso } from "@/lib/ids";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Envoie (ou renvoie) le bon cadeau par email au bénéficiaire. */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const { error } = await requireSession(["admin", "staff"]);
  if (error) return error;

  const voucher = await findGiftVoucher(params.id);
  if (!voucher) {
    return NextResponse.json({ error: "Bon cadeau introuvable" }, { status: 404 });
  }
  if (voucher.voucher_status === "cancelled") {
    return NextResponse.json({ error: "Ce bon est annulé" }, { status: 400 });
  }

  const result = await sendGiftVoucherEmail(voucher, publicOrigin(req));
  // Envoi simulé (pas de clé Brevo) : on ne marque pas le bon comme envoyé.
  const updated = result.simulated
    ? voucher
    : await updateGiftVoucher(voucher._id, result.ok
        ? { send_status: "sent", sent_at: nowIso(), provider_message_id: result.provider_message_id || "" }
        : { send_status: "failed" });

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error || "Envoi Brevo impossible", voucher: updated },
      { status: 502 }
    );
  }
  return NextResponse.json({
    ok: true,
    voucher: updated,
    simulated: result.simulated,
    message: result.simulated
      ? "Clé Brevo absente — email simulé (pas réellement envoyé)"
      : `Bon cadeau envoyé à ${voucher.recipient_email}`,
  });
}
