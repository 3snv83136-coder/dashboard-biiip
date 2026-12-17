import { requireSession } from "@/lib/api-auth";
import { giftVoucherEmailHtml } from "@/lib/club-emails";
import { publicOrigin } from "@/lib/club-format";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Aperçu HTML de l'email avant création (code fictif). */
export async function POST(req: Request) {
  const { error } = await requireSession(["admin", "staff"]);
  if (error) return error;
  const body = await req.json().catch(() => ({}));
  const s = (k: string) => String(body[k] ?? "").slice(0, 1000);
  const html = giftVoucherEmailHtml({
    _id: "preview",
    voucher_code: "CADEAU-XXXX-XXXX",
    recipient_name: s("recipient_name").trim() || "Prénom",
    recipient_email: s("recipient_email"),
    offered_by_name: s("offered_by_name"),
    offer_label: s("offer_label").trim() || "Ce que le bon offre",
    gift_message: s("gift_message"),
    valid_until_date: /^\d{4}-\d{2}-\d{2}$/.test(s("valid_until_date")) ? s("valid_until_date") : "",
    voucher_status: "active",
    used_at: null,
    send_status: "pending",
    sent_at: null,
    provider_message_id: "",
    internal_notes: "",
    created_by: "",
    created_at: "",
    updated_at: "",
  }, publicOrigin(req));
  return NextResponse.json({ html });
}
