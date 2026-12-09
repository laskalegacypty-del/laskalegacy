// Shared by the admin Jobs screens, the public /track page and the API routes.
// Keep this file free of server-only imports.

export const JOB_STAGES = [
  { key: 'received', label: 'Order received', short: 'Received' },
  { key: 'in_progress', label: 'In production', short: 'In production' },
  { key: 'quality_check', label: 'Quality check', short: 'Quality check' },
  { key: 'ready', label: 'Ready', short: 'Ready' },
  { key: 'shipped', label: 'Shipped', short: 'Shipped' },
  { key: 'delivered', label: 'Delivered', short: 'Delivered' },
];
export const STAGE_KEYS = JOB_STAGES.map((s) => s.key);
export const stageLabel = (key) => JOB_STAGES.find((s) => s.key === key)?.label || key;

// The sentence customers read under the progress bar.
export const STAGE_MESSAGES = {
  received: "We've received your order and it's lined up for production.",
  in_progress: "Your order is in production. We're busy handcrafting your items.",
  quality_check: "Your order is in its final quality check. We're going over every stitch and edge.",
  ready: "Your order is finished and ready. We're packing it up for the courier.",
  shipped: 'Your order is on its way. Use the waybill number below to follow it on the courier\'s site.',
  delivered: 'Your order has been delivered. Thank you, we hope you and your horse love it.',
};

// One-tap comments the admin can post to the progress log (they can always type their own).
export const QUICK_COMMENTS = [
  'Leather cut and prepared',
  'Stitching in progress',
  'Hardware being fitted',
  'Waiting on materials',
  'Finishing and polishing',
  'Packed and ready for the courier',
  'Handed to the courier',
];

export const DEFAULT_COURIER = 'The Courier Guy';

// TODO(verify): confirm this against a real waybill. It is the only place the URL lives.
export const COURIER_GUY_TRACK_URL = 'https://portal.thecourierguy.co.za/track?ref=';
export const courierTrackUrl = (waybill) => COURIER_GUY_TRACK_URL + encodeURIComponent(waybill);

// Customers look an order up by invoice number. "42", "#42", "inv 42", "Invoice #42" and
// the older "ON42" all give 42. Anything else gives null.
export function parseInvoiceNumber(input) {
  const m = String(input ?? '').trim().match(/^(?:on|inv(?:oice)?)?[\s#:.-]*(\d{1,9})$/i);
  return m ? Number(m[1]) : null;
}
export const invoiceLabel = (invoiceNumber) => `Invoice #${invoiceNumber}`;

// Phone numbers compare on their last 9 digits, so 072 585 8288 matches +27 72 585 8288.
export const phoneKey = (p) => {
  const d = String(p ?? '').replace(/\D/g, '');
  return d.length >= 9 ? d.slice(-9) : '';
};
export const emailKey = (e) => String(e ?? '').trim().toLowerCase();

// Same maths as the invoice PDF: quantity x price, less the percentage discount.
export function itemLineTotal(it) {
  const gross = (Number(it.quantity) || 0) * (Number(it.price) || 0);
  const d = Math.min(100, Math.max(0, Number(it.discount) || 0));
  return gross * (1 - d / 100);
}

// The overall stage of a job is the earliest stage any item is still at.
export function overallStage(items) {
  if (!items?.length) return 'received';
  return items.reduce((lowest, it) => (STAGE_KEYS.indexOf(it.status) < STAGE_KEYS.indexOf(lowest) ? it.status : lowest), 'delivered');
}

export const zar = (n) => 'R' + Number(n || 0).toLocaleString('en-ZA', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
