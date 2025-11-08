import type { NextApiRequest, NextApiResponse } from 'next';
import { getServerEnv } from '../../lib/config';

async function forwardJSON(target: string, init: RequestInit, timeoutMs: number) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(target, { ...init, signal: ac.signal });
    const text = await res.text();
    let data: any = {};
    try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
    return { status: res.status, data };
  } finally { clearTimeout(t); }
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  const { PRINT_API_URL, PRINT_API_TOKEN, PRINT_PROXY_TIMEOUT_MS, missing } = getServerEnv();
  if (missing.length) return res.status(500).json({ ok: false, error: 'Server not configured', missing });

  const action = (req.query.action || '').toString();
  const base = PRINT_API_URL.replace(/\/$/, '');
  const headers = { 'Content-Type': 'application/json', 'X-PRINT-TOKEN': PRINT_API_TOKEN };

  try {
    if (req.method === 'GET' && action === 'health') {
      const r = await forwardJSON(`${base}/api/health`, { method: 'GET', headers }, PRINT_PROXY_TIMEOUT_MS);
      return res.status(r.status).json(r.data);
    }
    if (req.method === 'GET' && action === 'catalog') {
      const r = await forwardJSON(`${base}/api/catalog`, { method: 'GET', headers }, PRINT_PROXY_TIMEOUT_MS);
      return res.status(r.status).json(r.data);
    }
    if (req.method === 'POST' && action === 'print') {
      const r = await forwardJSON(`${base}/api/print`, { method: 'POST', headers, body: JSON.stringify(req.body || {}) }, PRINT_PROXY_TIMEOUT_MS);
      return res.status(r.status).json(r.data);
    }
    if (req.method === 'POST' && action === 'print-topic') {
      const r = await forwardJSON(`${base}/api/print-topic`, { method: 'POST', headers, body: JSON.stringify(req.body || {}) }, PRINT_PROXY_TIMEOUT_MS);
      return res.status(r.status).json(r.data);
    }
    return res.status(404).json({ ok: false, error: 'Unknown action' });
  } catch (err: any) {
    const status = err?.status || 502;
    const detail = err?.message || 'Upstream error';
    return res.status(status).json({ ok: false, error: 'Print service unreachable', detail });
  }
}
