import { json, randomToken, type PageContext } from '../../_lib/http';
import { ensureCommerceTables, getCouplePack, normalizeEmail } from '../../_lib/commerce';
import { escapeHtml, sendResendEmail } from '../../_lib/mail';
import { getLocalizedTest } from '../../../src/data/tests/localized';
import { isSiteLang } from '../../../src/i18n/config';

interface BuyerSession {
  id: string;
  lang: string;
  test: string;
}

/** POST /api/couple/invite — body: { token (buyer report token), partnerEmail }. */
export async function onRequestPost({ request, env }: PageContext): Promise<Response> {
  if (!env.DB) return json({ error: 'db_not_configured' }, 500);
  const body = (await request.json().catch(() => null)) as { token?: unknown; partnerEmail?: unknown } | null;
  const buyerToken = typeof body?.token === 'string' ? body.token : '';
  const partnerEmail = normalizeEmail(body?.partnerEmail);
  if (!buyerToken) return json({ error: 'missing_token' }, 400);
  if (!partnerEmail) return json({ error: 'invalid_email' }, 400);

  await ensureCommerceTables(env);
  const pack = await getCouplePack(env, buyerToken);
  if (!pack) return json({ error: 'couple_not_found' }, 404);
  if (pack.status === 'completed') return json({ error: 'already_completed' }, 409);
  if (pack.partner_email && pack.partner_email !== partnerEmail) {
    return json({ error: 'already_invited', partnerEmail: pack.partner_email }, 409);
  }

  const session = await env.DB.prepare('SELECT id, lang, test FROM quiz_sessions WHERE id = ?')
    .bind(buyerToken)
    .first<BuyerSession>();
  const lang = session && isSiteLang(session.lang) ? session.lang : 'en';
  const test = getLocalizedTest(pack.test, lang);
  const testTitle = test?.title || pack.test;
  const inviteToken = pack.invite_token || randomToken();
  const now = new Date().toISOString();
  await env.DB.prepare(
    `UPDATE couple_packs
        SET partner_email = ?, invite_token = ?, status = 'invited', invited_at = COALESCE(invited_at, ?)
      WHERE buyer_token = ? AND status != 'completed'`
  )
    .bind(partnerEmail, inviteToken, now, buyerToken)
    .run();

  const site = (env.SITE_URL || 'https://elwyn.app').trim().replace(/\/+$/, '');
  const quizBase = lang === 'en' ? '/quiz/' : `/${encodeURIComponent(lang)}/quiz/`;
  const inviteUrl = `${site}${quizBase}${encodeURIComponent(pack.test)}/?couple=${encodeURIComponent(inviteToken)}`;
  const reportUrl = `${site}${lang === 'en' ? '/report/' : `/${encodeURIComponent(lang)}/report/`}?token=${encodeURIComponent(buyerToken)}`;

  const esc = escapeHtml;
  const subject = `You're invited to take the ${testTitle} on Elwyn`;
  const text = [
    `Someone bought the Elwyn Couple / Friends Pack and invited you to take the "${testTitle}".`,
    '',
    'Take the test here (your full report unlocks automatically when you finish):',
    inviteUrl,
    '',
    'It takes just a few minutes. No payment is needed on your side.',
    '',
    `The person who invited you: ${reportUrl}`,
    '',
    '— Elwyn',
  ].join('\n');
  const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#f5f7fb;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f5f7fb;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:14px;border:1px solid #e6eaf2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#111827;">
        <tr><td style="padding:28px 32px 8px 32px;">
          <div style="font-size:18px;font-weight:700;color:#2563eb;">Elwyn</div>
          <h1 style="margin:14px 0 12px;font-size:22px;line-height:1.3;">You're invited to take the ${esc(testTitle)}</h1>
          <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#374151;">Someone bought the <strong>Couple / Friends Pack</strong> and wants you to take this test with them.</p>
          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#374151;">Your full report unlocks automatically when you finish. No payment is needed on your side.</p>
          <a href="${esc(inviteUrl)}" style="display:inline-block;background:#6161FF;color:#ffffff;text-decoration:none;font-weight:700;border-radius:999px;padding:13px 22px;font-size:15px;">Start the test →</a>
          <p style="margin:20px 0 0;font-size:12px;line-height:1.6;color:#6b7280;">Or copy this private link into your browser:<br><a href="${esc(inviteUrl)}" style="color:#2563eb;word-break:break-all;">${esc(inviteUrl)}</a></p>
        </td></tr>
        <tr><td style="padding:18px 32px 26px 32px;font-size:12px;color:#6b7280;">This invite can only be used once. Sent by Elwyn on behalf of the person who bought the pack.</td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  const email = await sendResendEmail(env, { to: partnerEmail, subject, html, text });
  return json({
    invited: true,
    partnerEmail,
    inviteUrl,
    emailSent: email.ok,
    ...(email.ok ? {} : { emailError: email.error || 'send_failed' }),
  });
}
