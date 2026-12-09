// Small things every Weekly Quiz screen shares: the API call, and the base styles.
import { BRAND, DISPLAY } from './theme';

export async function api(path, { method = 'GET', body } = {}) {
  try {
    const res = await fetch(`/api/websites/dq/${path}`, {
      method, credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, error: data.error || 'Something went wrong. Please try again.' };
    return { ok: true, data };
  } catch {
    return { ok: false, status: 0, error: 'No connection. Check your signal and try again.' };
  }
}

export const card = { background: BRAND.white, border: `1px solid ${BRAND.greyLight}`, borderRadius: 18, padding: 24 };
export const h2 = { fontFamily: DISPLAY, fontSize: 22, fontWeight: 800, margin: '0 0 6px', color: BRAND.black };
export const btn = (bg = BRAND.black, color = BRAND.white) => ({ padding: '15px 26px', minHeight: 50, borderRadius: 12, border: 'none', background: bg, color, fontSize: 16, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' });
export const input = { width: '100%', boxSizing: 'border-box', padding: '13px 14px', minHeight: 48, borderRadius: 10, border: `1.5px solid ${BRAND.greyLight}`, fontSize: 16, fontFamily: 'inherit', background: BRAND.white, color: BRAND.black };
