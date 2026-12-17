import { isValidEmail, normalizeEmail } from "./public-store";
import type { GiftVoucherInput } from "./gift-vouchers";

/** Valide et nettoie la saisie staff d'un bon cadeau. */
export function parseGiftVoucherInput(
  body: Record<string, unknown>
): { input: GiftVoucherInput; error: null } | { input: null; error: string } {
  const str = (k: string, max: number) => String(body[k] ?? "").trim().slice(0, max);
  const input: GiftVoucherInput = {
    recipient_name: str("recipient_name", 120),
    recipient_email: normalizeEmail(str("recipient_email", 200)),
    offered_by_name: str("offered_by_name", 120),
    offer_label: str("offer_label", 160),
    gift_message: str("gift_message", 1000),
    valid_until_date: str("valid_until_date", 10),
    internal_notes: str("internal_notes", 1000),
  };
  if (input.recipient_name.length < 2) {
    return { input: null, error: "Le nom du bénéficiaire est obligatoire" };
  }
  if (!isValidEmail(input.recipient_email)) {
    return { input: null, error: "Email du bénéficiaire invalide" };
  }
  if (!input.offer_label) {
    return { input: null, error: "Précise ce que le bon offre" };
  }
  if (input.valid_until_date && !/^\d{4}-\d{2}-\d{2}$/.test(input.valid_until_date)) {
    return { input: null, error: "Date de validité invalide" };
  }
  return { input, error: null };
}
