import type { NextApiRequest, NextApiResponse } from 'next';
export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });
  const url = process.env.PRINT_LOG_WEBHOOK_URL || '';
  if (!url) return res.status(500).json({ ok: false, error: 'Missing PRINT_LOG_WEBHOOK_URL' });
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req.body || {}) });
    const text = await r.text();
    return res.status(200).json({ ok: true, status: r.status, result: text });
  } catch (e: any) {
    return res.status(502).json({ ok: false, error: e?.message || 'Webhook error' });
  }
}
