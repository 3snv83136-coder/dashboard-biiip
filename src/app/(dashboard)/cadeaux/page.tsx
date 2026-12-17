"use client";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  GIFT_OFFER_PRESETS,
  GIFT_VOUCHER_DEFAULT_VALIDITY_MONTHS,
  VOUCHER_STATUS_COLORS,
  VOUCHER_STATUS_LABELS,
} from "@/lib/constants";
import type { GiftVoucher, VoucherStatus } from "@/lib/types";
import { Check, Copy, Eye, Gift, Search, Send, Trash2, Undo2, X } from "lucide-react";
import { useSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useState } from "react";

type VoucherRow = GiftVoucher & { is_expired?: boolean };

type FormState = {
  recipient_name: string;
  recipient_email: string;
  offered_by_name: string;
  offer_label: string;
  gift_message: string;
  valid_until_date: string;
  internal_notes: string;
};

function defaultValidity(): string {
  const d = new Date();
  d.setMonth(d.getMonth() + GIFT_VOUCHER_DEFAULT_VALIDITY_MONTHS);
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
}

function emptyForm(): FormState {
  return {
    recipient_name: "",
    recipient_email: "",
    offered_by_name: "",
    offer_label: GIFT_OFFER_PRESETS[0],
    gift_message: "",
    valid_until_date: defaultValidity(),
    internal_notes: "",
  };
}

function frDate(d: string | null) {
  if (!d) return "—";
  const date = d.length === 10 ? new Date(`${d}T12:00:00`) : new Date(d);
  return date.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

export default function CadeauxPage() {
  const { data: session } = useSession();
  const isAdmin = session?.user?.role === "admin";
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [previewHtml, setPreviewHtml] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"" | VoucherStatus | "expired">("");

  const load = useCallback(async () => {
    const res = await fetch("/api/gift-vouchers");
    const json = await res.json().catch(() => ({}));
    setVouchers(json.vouchers ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const set = (k: keyof FormState) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  async function preview() {
    setError("");
    const res = await fetch("/api/gift-vouchers/preview", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(json.error || "Aperçu impossible");
      return;
    }
    setPreviewHtml(json.html || "");
  }

  async function create(send: boolean) {
    if (send && !window.confirm(`Envoyer le bon cadeau à ${form.recipient_email || "ce destinataire"} ?`)) return;
    setBusy(true);
    setError("");
    setNotice("");
    const res = await fetch("/api/gift-vouchers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, send }),
    });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(json.error || "Création impossible");
      return;
    }
    const code = json.voucher?.voucher_code;
    if (!send) setNotice(`Bon ${code} créé (non envoyé).`);
    else if (json.email_ok === false) setError(`Bon ${code} créé, mais l'email n'est pas parti : ${json.error}`);
    else if (json.simulated) setNotice(`Bon ${code} créé — clé Brevo absente, email simulé.`);
    else setNotice(`Bon ${code} envoyé à ${json.voucher?.recipient_email}.`);
    setForm(emptyForm());
    setPreviewHtml("");
    await load();
  }

  async function resend(v: VoucherRow) {
    if (!window.confirm(`${v.sent_at ? "Renvoyer" : "Envoyer"} le bon ${v.voucher_code} à ${v.recipient_email} ?`)) return;
    setBusyId(v._id);
    setError("");
    setNotice("");
    const res = await fetch(`/api/gift-vouchers/${v._id}/send`, { method: "POST" });
    const json = await res.json().catch(() => ({}));
    setBusyId(null);
    if (!res.ok) setError(json.error || "Envoi impossible");
    else setNotice(json.message || "Envoyé");
    await load();
  }

  async function setStatus(v: VoucherRow, status: VoucherStatus) {
    if (status === "cancelled" && !window.confirm(`Annuler le bon ${v.voucher_code} ? Il ne sera plus valable.`)) return;
    setBusyId(v._id);
    setError("");
    const res = await fetch(`/api/gift-vouchers/${v._id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ voucher_status: status }),
    });
    setBusyId(null);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error || "Erreur");
    }
    await load();
  }

  async function remove(v: VoucherRow) {
    if (!window.confirm(`Supprimer définitivement le bon ${v.voucher_code} ? Cette action est irréversible.`)) return;
    setBusyId(v._id);
    const res = await fetch(`/api/gift-vouchers/${v._id}`, { method: "DELETE" });
    setBusyId(null);
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      setError(j.error || "Suppression impossible");
    }
    await load();
  }

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/[\s-]/g, "");
    return vouchers.filter((v) => {
      if (filter === "expired" && !v.is_expired) return false;
      if (filter && filter !== "expired" && (v.voucher_status !== filter || v.is_expired)) return false;
      if (!needle) return true;
      return (
        v.voucher_code.toLowerCase().replace(/-/g, "").includes(needle) ||
        v.recipient_name.toLowerCase().replace(/\s/g, "").includes(needle) ||
        v.recipient_email.includes(needle) ||
        v.offered_by_name.toLowerCase().replace(/\s/g, "").includes(needle)
      );
    });
  }, [vouchers, q, filter]);

  const counts = useMemo(
    () => ({
      active: vouchers.filter((v) => v.voucher_status === "active" && !v.is_expired).length,
      used: vouchers.filter((v) => v.voucher_status === "used").length,
    }),
    [vouchers]
  );

  return (
    <div className="page-stack">
      <div>
        <h1 className="font-display text-2xl font-bold">Bons cadeaux</h1>
        <p className="text-sm text-muted">
          Génère un bon avec un code unique et envoie-le par email. Le règlement éventuel se fait hors de l&apos;app.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="panel space-y-4 p-4 sm:p-5">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
            <Gift size={18} className="text-[#ff2d8a]" /> Nouveau bon
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-field">Bénéficiaire *</label>
              <input className="input-field" placeholder="Prénom Nom" value={form.recipient_name} onChange={set("recipient_name")} />
            </div>
            <div>
              <label className="label-field">Email du bénéficiaire *</label>
              <input className="input-field" type="email" placeholder="email@exemple.fr" value={form.recipient_email} onChange={set("recipient_email")} />
            </div>
            <div className="sm:col-span-2">
              <label className="label-field">Offert par</label>
              <input className="input-field" placeholder="Ex. Julie et Marc (laisser vide si anonyme)" value={form.offered_by_name} onChange={set("offered_by_name")} />
            </div>
            <div className="sm:col-span-2">
              <label className="label-field">Le bon offre *</label>
              <input className="input-field" value={form.offer_label} onChange={set("offer_label")} />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {GIFT_OFFER_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, offer_label: p }))}
                    className={`rounded-full border px-2.5 py-1 text-xs transition ${
                      form.offer_label === p ? "border-[#ff2d8a] text-white" : "border-white/10 text-muted hover:text-white"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="label-field">Message personnel</label>
              <textarea className="input-field min-h-[90px]" placeholder="Joyeux anniversaire ! Prépare-toi à rire…" value={form.gift_message} onChange={set("gift_message")} />
            </div>
            <div>
              <label className="label-field">Valable jusqu&apos;au</label>
              <input className="input-field" type="date" value={form.valid_until_date} onChange={set("valid_until_date")} />
            </div>
            <div>
              <label className="label-field">Note interne</label>
              <input className="input-field" placeholder="Ex. réglé en espèces le 12/12" value={form.internal_notes} onChange={set("internal_notes")} />
            </div>
          </div>
          {error ? <p className="text-sm text-red-300">{error}</p> : null}
          {notice ? <p className="text-sm text-[#3ddc97]">{notice}</p> : null}
          <div className="flex flex-wrap gap-2">
            <Button disabled={busy} onClick={() => create(true)}>
              <Send size={16} /> Générer et envoyer
            </Button>
            <Button variant="secondary" disabled={busy} onClick={() => create(false)}>
              Générer sans envoyer
            </Button>
            <Button variant="ghost" disabled={busy} onClick={preview}>
              <Eye size={16} /> Aperçu
            </Button>
          </div>
        </div>

        <div className="panel overflow-hidden p-0">
          {previewHtml ? (
            <iframe title="Aperçu du bon cadeau" srcDoc={previewHtml} sandbox="" className="h-[640px] w-full border-0 bg-[#05080e]" />
          ) : (
            <div className="flex h-full min-h-[240px] flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted">
              <Eye size={22} />
              Clique sur « Aperçu » pour voir l&apos;email tel que le bénéficiaire le recevra.
            </div>
          )}
        </div>
      </div>

      <div className="panel p-4">
        <div className="toolbar-row">
          <div className="text-sm">
            <b>{counts.active}</b> bon(s) valide(s) · <b>{counts.used}</b> utilisé(s)
          </div>
          <div className="flex flex-wrap gap-2">
            <select className="input-field w-auto" value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)}>
              <option value="">Tous les statuts</option>
              <option value="active">Valides</option>
              <option value="used">Utilisés</option>
              <option value="expired">Expirés</option>
              <option value="cancelled">Annulés</option>
            </select>
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input className="input-field" style={{ paddingLeft: 36 }} placeholder="Code, nom ou email" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
          </div>
        </div>

        {rows.length ? (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-white/10 text-xs uppercase text-muted">
                <tr>
                  <th className="px-3 py-2">Code</th>
                  <th className="px-3 py-2">Bénéficiaire</th>
                  <th className="px-3 py-2">Offre</th>
                  <th className="px-3 py-2">Validité</th>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Statut</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => {
                  const color = v.is_expired ? "#9aa0b4" : VOUCHER_STATUS_COLORS[v.voucher_status];
                  const label = v.is_expired ? "Expiré" : VOUCHER_STATUS_LABELS[v.voucher_status];
                  const disabled = busyId === v._id;
                  return (
                    <tr key={v._id} className="border-b border-white/5 align-top">
                      <td className="px-3 py-2">
                        <button
                          className="inline-flex items-center gap-1 whitespace-nowrap font-mono text-xs text-cyan hover:text-white"
                          title="Copier le code"
                          onClick={() => void navigator.clipboard?.writeText(v.voucher_code)}
                        >
                          {v.voucher_code} <Copy size={12} />
                        </button>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{v.recipient_name}</div>
                        <div className="text-xs text-muted">{v.recipient_email}</div>
                        {v.offered_by_name ? <div className="text-xs text-muted">de {v.offered_by_name}</div> : null}
                      </td>
                      <td className="px-3 py-2">
                        {v.offer_label}
                        {v.internal_notes ? <div className="text-xs text-muted">{v.internal_notes}</div> : null}
                      </td>
                      <td className="px-3 py-2 text-muted">{frDate(v.valid_until_date || null)}</td>
                      <td className="px-3 py-2 text-xs">
                        {v.send_status === "sent" ? (
                          <span className="text-[#3ddc97]">Envoyé le {frDate(v.sent_at)}</span>
                        ) : v.send_status === "failed" ? (
                          <span className="text-red-300">Échec d&apos;envoi</span>
                        ) : (
                          <span className="text-muted">Non envoyé</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded-full px-2 py-0.5 text-xs font-semibold" style={{ backgroundColor: `${color}22`, color }}>
                          {label}
                        </span>
                        {v.voucher_status === "used" && v.used_at ? (
                          <div className="mt-1 text-xs text-muted">le {frDate(v.used_at)}</div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          {v.voucher_status === "active" ? (
                            <>
                              <Button variant="secondary" disabled={disabled} onClick={() => setStatus(v, "used")} title="Marquer utilisé">
                                <Check size={14} /> Utilisé
                              </Button>
                              <Button variant="ghost" disabled={disabled} onClick={() => resend(v)} title={v.sent_at ? "Renvoyer" : "Envoyer"}>
                                <Send size={14} />
                              </Button>
                              <Button variant="danger" disabled={disabled} onClick={() => setStatus(v, "cancelled")} title="Annuler le bon">
                                <X size={14} />
                              </Button>
                            </>
                          ) : (
                            <Button variant="ghost" disabled={disabled} onClick={() => setStatus(v, "active")} title="Remettre valide">
                              <Undo2 size={14} /> Rétablir
                            </Button>
                          )}
                          {isAdmin ? (
                            <Button variant="danger" disabled={disabled} onClick={() => remove(v)} title="Supprimer">
                              <Trash2 size={14} />
                            </Button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : vouchers.length ? (
          <p className="mt-4 text-sm text-muted">Aucun bon ne correspond.</p>
        ) : (
          <EmptyState className="mt-4" title="Aucun bon cadeau" description="Remplis le formulaire ci-dessus pour générer le premier." />
        )}
      </div>
    </div>
  );
}
