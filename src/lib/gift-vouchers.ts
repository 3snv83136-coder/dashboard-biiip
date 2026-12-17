/**
 * Bons cadeaux (`gift_vouchers`).
 *
 * Collection hors store principal : écritures unitaires uniquement,
 * jamais via `saveStore()` (qui réécrit toute la base).
 */
import { randomInt } from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import { createId, nowIso } from "./ids";
import { connectMongo, isMongoEnabled } from "./mongodb";
import type { GiftVoucher } from "./types";

function looseModel<T>(name: string, collection: string): Model<T> {
  if (mongoose.models[name]) return mongoose.models[name] as Model<T>;
  const schema = new Schema<T>(
    { _id: { type: String, required: true } },
    { collection, strict: false, versionKey: false }
  );
  return mongoose.model<T>(name, schema);
}

export const GiftVoucherModel = looseModel<GiftVoucher>(
  "GiftVoucher",
  "gift_vouchers"
);

declare global {
  // eslint-disable-next-line no-var
  var __biiipGiftVouchers: GiftVoucher[] | undefined;
}
function mem(): GiftVoucher[] {
  if (!global.__biiipGiftVouchers) global.__biiipGiftVouchers = [];
  return global.__biiipGiftVouchers;
}

function clean<T>(row: unknown): T {
  const obj = { ...(row as Record<string, unknown>) };
  delete obj.__v;
  return obj as T;
}

/** Alphabet sans caractères ambigus (0/O, 1/I/L). */
const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomCode(): string {
  let out = "";
  for (let i = 0; i < 8; i++) out += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `CADEAU-${out.slice(0, 4)}-${out.slice(4)}`;
}

/** Normalise une saisie de code (minuscules, espaces, tirets manquants). */
export function normalizeVoucherCode(raw: string): string {
  const compact = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = compact.startsWith("CADEAU") ? compact.slice(6) : compact;
  if (body.length !== 8) return String(raw || "").trim().toUpperCase();
  return `CADEAU-${body.slice(0, 4)}-${body.slice(4)}`;
}

export async function listGiftVouchers(): Promise<GiftVoucher[]> {
  let rows: GiftVoucher[];
  if (!isMongoEnabled()) {
    rows = [...mem()];
  } else {
    await connectMongo();
    rows = (await GiftVoucherModel.find().lean()).map((r) => clean<GiftVoucher>(r));
  }
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export async function findGiftVoucher(id: string): Promise<GiftVoucher | null> {
  if (!isMongoEnabled()) return mem().find((v) => v._id === id) ?? null;
  await connectMongo();
  const row = await GiftVoucherModel.findById(id).lean();
  return row ? clean<GiftVoucher>(row) : null;
}

async function codeExists(code: string): Promise<boolean> {
  if (!isMongoEnabled()) return mem().some((v) => v.voucher_code === code);
  await connectMongo();
  return Boolean(await GiftVoucherModel.exists({ voucher_code: code }));
}

export type GiftVoucherInput = Pick<
  GiftVoucher,
  | "recipient_name"
  | "recipient_email"
  | "offered_by_name"
  | "offer_label"
  | "gift_message"
  | "valid_until_date"
  | "internal_notes"
>;

export async function createGiftVoucher(
  input: GiftVoucherInput,
  created_by: string
): Promise<GiftVoucher> {
  let voucher_code = randomCode();
  for (let i = 0; i < 5 && (await codeExists(voucher_code)); i++) {
    voucher_code = randomCode();
  }
  const ts = nowIso();
  const voucher: GiftVoucher = {
    _id: createId("gift"),
    voucher_code,
    ...input,
    voucher_status: "active",
    used_at: null,
    send_status: "pending",
    sent_at: null,
    provider_message_id: "",
    created_by,
    created_at: ts,
    updated_at: ts,
  };
  if (!isMongoEnabled()) {
    mem().push(voucher);
    return voucher;
  }
  await connectMongo();
  await GiftVoucherModel.create(voucher);
  return voucher;
}

export async function updateGiftVoucher(
  id: string,
  patch: Partial<Omit<GiftVoucher, "_id" | "voucher_code" | "created_at" | "created_by">>
): Promise<GiftVoucher | null> {
  const $set = { ...patch, updated_at: nowIso() };
  if (!isMongoEnabled()) {
    const list = mem();
    const idx = list.findIndex((v) => v._id === id);
    if (idx < 0) return null;
    list[idx] = { ...list[idx], ...$set };
    return list[idx];
  }
  await connectMongo();
  const row = await GiftVoucherModel.findOneAndUpdate(
    { _id: id },
    { $set },
    { new: true }
  ).lean();
  return row ? clean<GiftVoucher>(row) : null;
}

export async function deleteGiftVoucher(id: string): Promise<boolean> {
  if (!isMongoEnabled()) {
    const list = mem();
    const idx = list.findIndex((v) => v._id === id);
    if (idx < 0) return false;
    list.splice(idx, 1);
    return true;
  }
  await connectMongo();
  const res = await GiftVoucherModel.deleteOne({ _id: id });
  return res.deletedCount > 0;
}

/** Bon actif mais date de validité dépassée. */
export function isVoucherExpired(v: Pick<GiftVoucher, "voucher_status" | "valid_until_date">): boolean {
  if (v.voucher_status !== "active" || !v.valid_until_date) return false;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  return v.valid_until_date < today;
}
