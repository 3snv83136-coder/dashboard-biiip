import { sendDocumentEmail, type EmailSendResult } from "./brevo";
import { escapeHtml, formatJoinDate, formatLongDate, formatTime } from "./club-format";
import { VENUE_FULL_ADDRESS } from "./constants";
import type { GiftVoucher, Member, SeatReservation, Show } from "./types";

const DEFAULT_FOOTER =
  "Tu reçois cet email suite à ton inscription. Pour faire supprimer tes données, réponds simplement à ce message.";

function shell(inner: string, footer: string = DEFAULT_FOOTER): string {
  return `<!doctype html><html><body style="margin:0;background:#05080e;font-family:Arial,Helvetica,sans-serif;color:#eaf6ff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#05080e"><tr><td align="center" style="padding:28px 14px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:460px;background:#0b111c;border-radius:18px;border:1px solid #24354d">
<tr><td style="padding:28px 26px">
<div style="font-size:40px;font-weight:900;color:#19b2ea;line-height:1">BIIIP</div>
<div style="font-size:13px;font-weight:700;letter-spacing:5px;color:#8fe3ff;margin-top:4px">COMEDY CLUB</div>
${inner}
<p style="margin:28px 0 0;font-size:12px;color:#6d8299;line-height:1.5">Biiip Comedy Club — ${escapeHtml(VENUE_FULL_ADDRESS)}<br>${footer}</p>
</td></tr></table></td></tr></table></body></html>`;
}

/** Email de bienvenue avec la carte d'adhérent. */
export async function sendWelcomeEmail(
  member: Member,
  cardUrl: string
): Promise<EmailSendResult> {
  const inner = `
<h1 style="font-size:22px;margin:26px 0 6px">Bienvenue au club !</h1>
<p style="margin:0;color:#93a9c2;font-size:15px;line-height:1.5">Ton adhésion gratuite est validée. Ouvre ta carte, appuie sur <b style="color:#eaf6ff">Enregistrer sur mon téléphone</b> pour la garder dans Photos (ou en fond d’écran).</p>
<div style="margin-top:22px;border:1.5px solid #19b2ea;border-radius:16px;padding:20px">
<div style="font-size:11px;letter-spacing:2px;color:#93a9c2;font-weight:700">CARTE D'ADHÉRENT</div>
<div style="font-size:28px;font-weight:700;margin-top:4px">${escapeHtml(member.member_number ?? "")}</div>
<div style="font-size:13px;color:#93a9c2;margin-top:12px">Membre depuis <b style="color:#eaf6ff">${formatJoinDate(member.joined_at)}</b></div>
</div>
<p style="margin:22px 0 0"><a href="${cardUrl}" style="display:inline-block;background:#19b2ea;color:#04131f;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:12px">Afficher ma carte</a></p>
<p style="margin:14px 0 0;font-size:13px;color:#93a9c2;line-height:1.45">Astuce : sur iPhone, Safari → Partager → Sur l’écran d’accueil pour l’avoir en un tap.</p>`;
  try {
    const result = await sendDocumentEmail(
      member.email,
      "Ta carte d'adhérent Biiip Comedy Club",
      shell(inner)
    );
    if (!result.ok) {
      console.error("[club-emails] bienvenue échec", result.error);
    } else if (result.simulated) {
      console.warn("[club-emails] bienvenue simulé (pas d’envoi réel)");
    }
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur email";
    console.error("[club-emails] bienvenue", err);
    return {
      ok: false,
      simulated: false,
      brevo_configured: Boolean(process.env.BREVO_API_KEY?.trim()),
      error: message,
    };
  }
}

/** Confirmation de réservation avec lien vers le billet. */
export async function sendReservationEmail(
  resa: SeatReservation,
  show: Show,
  ticketUrl: string
): Promise<EmailSendResult> {
  const places = resa.seats_count > 1 ? `${resa.seats_count} places` : "1 place";
  const inner = `
<h1 style="font-size:22px;margin:26px 0 6px">C'est réservé !</h1>
<p style="margin:0;color:#93a9c2;font-size:15px;line-height:1.5">${escapeHtml(resa.full_name)}, on t'attend.</p>
<div style="margin-top:22px;border:1.5px solid #8fe3ff;border-radius:16px;padding:20px">
<div style="font-size:20px;font-weight:800">${escapeHtml(show.title)}</div>
<div style="font-size:15px;margin-top:8px">${escapeHtml(formatLongDate(show.show_date))} · ${escapeHtml(formatTime(show.start_time))}</div>
<div style="font-size:15px;margin-top:4px">${places} · Entrée gratuite</div>
<div style="font-size:13px;color:#93a9c2;margin-top:12px">Code billet <b style="color:#eaf6ff;letter-spacing:1px">${escapeHtml(resa.ticket_code)}</b></div>
</div>
<p style="margin:22px 0 0"><a href="${ticketUrl}" style="display:inline-block;background:#19b2ea;color:#04131f;text-decoration:none;font-weight:700;padding:14px 22px;border-radius:12px">Afficher mon billet</a></p>
<p style="margin:16px 0 0;font-size:13px;color:#93a9c2">Un empêchement ? Réponds à cet email pour libérer ta place : la salle ne fait que 19 places.</p>`;
  try {
    const result = await sendDocumentEmail(
      resa.email,
      `Réservation confirmée — ${show.title}`,
      shell(inner)
    );
    if (!result.ok) {
      console.error("[club-emails] réservation échec", result.error);
    }
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur email";
    console.error("[club-emails] réservation", err);
    return {
      ok: false,
      simulated: false,
      brevo_configured: Boolean(process.env.BREVO_API_KEY?.trim()),
      error: message,
    };
  }
}

function nl2br(s: string): string {
  return escapeHtml(s).replace(/\r?\n/g, "<br>");
}

/** Bande de confettis (caractères colorés, compatible tous clients mail). */
function confettiRow(): string {
  const bits = [
    ["★", "#ffd166"], ["●", "#ff2d8a"], ["▲", "#00d9ff"], ["✦", "#ffd166"],
    ["■", "#a855f7"], ["●", "#3ddc97"], ["★", "#ff2d8a"], ["▲", "#ffd166"],
    ["✦", "#00d9ff"], ["●", "#ffb703"], ["■", "#ff2d8a"], ["★", "#00d9ff"],
    ["▲", "#a855f7"], ["●", "#ffd166"], ["✦", "#ff2d8a"],
  ];
  return bits
    .map(
      ([c, color], i) =>
        `<span style="color:${color};font-size:${i % 3 === 0 ? 16 : 11}px;padding:0 4px;vertical-align:${i % 2 ? "top" : "bottom"}">${c}</span>`
    )
    .join("");
}

/** Logo du club (image publique de l'app). */
function logoOrigin(assetOrigin?: string): string {
  const env = process.env.PUBLIC_APP_URL?.trim();
  return (assetOrigin || env || "https://dashboard-biiip.vercel.app").replace(/\/$/, "");
}

/** Contenu HTML du bon cadeau (email + aperçu dashboard). */
export function giftVoucherEmailHtml(v: GiftVoucher, assetOrigin?: string): string {
  const from = v.offered_by_name.trim();
  const message = v.gift_message.trim();
  const firstName = v.recipient_name.trim().split(/\s+/)[0] || v.recipient_name;
  const validity = v.valid_until_date
    ? `${escapeHtml(formatLongDate(v.valid_until_date))} ${v.valid_until_date.slice(0, 4)}`
    : "";
  const logo = `${logoOrigin(assetOrigin)}/biiip-logo-neon.png`;
  const gold = "#ffd166";
  const pink = "#ff2d8a";
  const cyan = "#19d3ff";
  const night = "#0d0618";

  const step = (emoji: string, title: string, text: string) => `
<tr><td style="padding:8px 0">
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
<td width="46" valign="top" style="font-size:26px;line-height:1">${emoji}</td>
<td valign="top" style="font-size:14px;line-height:1.45;color:#d9cdea"><b style="color:#ffffff">${title}</b><br>${text}</td>
</tr></table></td></tr>`;

  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"></head>
<body style="margin:0;padding:0;background:${night};font-family:Arial,Helvetica,sans-serif;color:#ffffff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${night}" style="background:${night};background-image:radial-gradient(circle at 20% 0%,#4a0e5c 0%,rgba(13,6,24,0) 55%),radial-gradient(circle at 100% 40%,#0b3d5c 0%,rgba(13,6,24,0) 50%)">
<tr><td align="center" style="padding:26px 12px 34px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px">

<tr><td align="center" style="padding-bottom:6px;line-height:1">${confettiRow()}</td></tr>

<tr><td align="center" style="padding:14px 0 4px">
<img src="${logo}" width="110" height="109" alt="Biiip Comedy Club" style="display:block;border:0;width:110px;height:auto">
</td></tr>

<tr><td align="center" style="padding:16px 0 0">
<span style="display:inline-block;background:${gold};background-image:linear-gradient(90deg,#ffb703,${gold},#ffe9a8,${gold},#ffb703);color:#2a1200;font-weight:900;font-size:13px;letter-spacing:4px;padding:8px 18px;border-radius:999px;box-shadow:0 0 18px rgba(255,209,102,.55)">🎉 SURPRISE ! 🎉</span>
</td></tr>

<tr><td align="center" style="padding:18px 10px 0">
<div style="font-size:30px;line-height:1.15;font-weight:900;color:#ffffff;text-shadow:0 0 14px rgba(255,45,138,.75),0 0 30px rgba(255,45,138,.35)">${escapeHtml(firstName)}, on t'offre<br>une soirée de rire&nbsp;!</div>
<div style="margin-top:12px;font-size:15px;color:#d9cdea">${
    from
      ? `De la part de <b style="color:${gold}">${escapeHtml(from)}</b> 💝`
      : "Quelqu'un pense très fort à toi 💝"
  }</div>
</td></tr>

${
  message
    ? `<tr><td style="padding:22px 6px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td style="background:#1c0f2e;border:2px solid ${pink};border-radius:22px 22px 22px 4px;padding:16px 18px;box-shadow:0 0 20px rgba(255,45,138,.3)">
<div style="font-size:30px;line-height:.6;color:${pink};font-family:Georgia,serif">&ldquo;</div>
<div style="font-size:16px;line-height:1.5;color:#ffffff;font-style:italic">${nl2br(message)}</div>
</td></tr></table></td></tr>`
    : ""
}

<tr><td style="padding:26px 0 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${pink}" style="border-radius:22px;background:${pink};background-image:linear-gradient(135deg,${pink} 0%,${gold} 50%,${cyan} 100%);box-shadow:0 0 34px rgba(255,45,138,.45)">
<tr><td style="padding:3px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#140a24" style="background:#140a24;background-image:linear-gradient(180deg,#24103d 0%,#140a24 60%);border-radius:20px">

<tr><td align="center" style="padding:22px 18px 6px">
<div style="font-size:12px;letter-spacing:6px;color:${gold};font-weight:800">✨ BON CADEAU ✨</div>
<div style="font-size:42px;line-height:1;margin-top:12px">🎁</div>
<div style="font-size:24px;line-height:1.25;font-weight:900;margin-top:12px;color:#ffffff">${escapeHtml(v.offer_label)}</div>
<div style="font-size:13px;color:#b7a6cf;margin-top:6px">au Biiip Comedy Club · Toulon</div>
</td></tr>

<tr><td style="padding:16px 0 4px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
<td width="14" height="28" bgcolor="${night}" style="background:${night};border-radius:0 14px 14px 0;font-size:0">&nbsp;</td>
<td style="border-top:2px dashed #5b3f7d;font-size:0">&nbsp;</td>
<td width="14" height="28" bgcolor="${night}" style="background:${night};border-radius:14px 0 0 14px;font-size:0">&nbsp;</td>
</tr></table></td></tr>

<tr><td align="center" style="padding:4px 18px 24px">
<div style="font-size:11px;letter-spacing:3px;color:#b7a6cf;font-weight:700">TON CODE MAGIQUE</div>
<div style="display:inline-block;margin-top:10px;padding:12px 18px;border:2px dashed ${gold};border-radius:14px;background:#0d0618">
<span style="font-size:24px;font-weight:900;letter-spacing:3px;color:${cyan};font-family:'Courier New',Courier,monospace;text-shadow:0 0 10px rgba(25,211,255,.6)">${escapeHtml(v.voucher_code)}</span>
</div>
${validity ? `<div style="font-size:13px;color:#b7a6cf;margin-top:14px">⏳ Valable jusqu'au <b style="color:#ffffff">${validity}</b></div>` : ""}
</td></tr>

</table></td></tr></table>
</td></tr>

<tr><td style="padding:28px 8px 0">
<div style="font-size:13px;letter-spacing:4px;color:${gold};font-weight:800;text-align:center;padding-bottom:8px">COMMENT EN PROFITER</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${step("📩", "Réserve ta soirée", "Réponds simplement à cet email, on te trouve une date.")}
${step("🎟️", "Présente ton code", "Montre ce code à l'entrée, sur ton téléphone c'est parfait.")}
${step("😂", "Ris sans retenue", "Installe-toi dans notre cave voûtée de 19 places et profite !")}
</table>
</td></tr>

<tr><td align="center" style="padding:24px 0 0;line-height:1">${confettiRow()}</td></tr>

<tr><td align="center" style="padding:18px 10px 0;font-size:12px;color:#7d6c96;line-height:1.5">
Biiip Comedy Club — ${escapeHtml(VENUE_FULL_ADDRESS)}<br>
Tu reçois cet email car quelqu'un t'a offert un bon cadeau. Pour faire supprimer tes données, réponds simplement à ce message.
</td></tr>

</table></td></tr></table></body></html>`;
}

/** Envoi du bon cadeau au bénéficiaire. */
export async function sendGiftVoucherEmail(
  v: GiftVoucher,
  assetOrigin?: string
): Promise<EmailSendResult> {
  const from = v.offered_by_name.trim();
  const subject = from
    ? `🎁 Surprise ! Un bon cadeau Biiip Comedy Club de la part de ${from}`
    : "🎁 Surprise ! Ton bon cadeau Biiip Comedy Club";
  try {
    const result = await sendDocumentEmail(
      v.recipient_email,
      subject,
      giftVoucherEmailHtml(v, assetOrigin)
    );
    if (!result.ok) console.error("[club-emails] bon cadeau échec", result.error);
    return result;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Erreur email";
    console.error("[club-emails] bon cadeau", err);
    return {
      ok: false,
      simulated: false,
      brevo_configured: Boolean(process.env.BREVO_API_KEY?.trim()),
      error: message,
    };
  }
}
