// Shared by the admin Jobs screen, the public /track page and the API routes.
// Keep this file free of server-only imports.

export const JOB_STAGES = [
  { key: 'received', label: 'Order received' },
  { key: 'in_progress', label: 'In progress' },
  { key: 'quality_check', label: 'Quality check' },
  { key: 'ready', label: 'Ready' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'delivered', label: 'Delivered' },
];
export const STAGE_KEYS = JOB_STAGES.map((s) => s.key);
export const stageLabel = (key) => JOB_STAGES.find((s) => s.key === key)?.label || key;

export const DEFAULT_COURIER = 'The Courier Guy';

// TODO(verify): confirm this against a real waybill. It is the only place the URL lives.
export const COURIER_GUY_TRACK_URL = 'https://portal.thecourierguy.co.za/track?ref=';
export const courierTrackUrl = (waybill) => COURIER_GUY_TRACK_URL + encodeURIComponent(waybill);

// "ON42", "on 42", "42", "#42" -> 42. Anything else -> null.
export function parseOrderNumber(input) {
  const m = String(input ?? '').trim().match(/^(?:on)?[\s#-]*(\d{1,9})$/i);
  return m ? Number(m[1]) : null;
}
export const orderLabel = (invoiceNumber) => `ON${invoiceNumber}`;

// Phone numbers compare on their last 9 digits, so 072 585 8288 matches +27 72 585 8288.
export const phoneKey = (p) => {
  const d = String(p ?? '').replace(/\D/g, '');
  return d.length >= 9 ? d.slice(-9) : '';
};
export const emailKey = (e) => String(e ?? '').trim().toLowerCase();

// The overall stage of a job is the earliest stage any item is still at.
export function overallStage(items) {
  if (!items?.length) return 'received';
  return items.reduce((lowest, it) => (STAGE_KEYS.indexOf(it.status) < STAGE_KEYS.indexOf(lowest) ? it.status : lowest), 'delivered');
}
