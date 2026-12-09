import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.warn('Missing Supabase env vars — check .env.local');
}

export function isSupabaseConfigured() {
  return Boolean(
    supabaseUrl &&
    supabaseAnonKey &&
    !supabaseUrl.includes('example.supabase.co') &&
    supabaseAnonKey !== 'public-anon-key'
  );
}

export const supabase = createClient(
  supabaseUrl || 'https://example.supabase.co',
  supabaseAnonKey || 'public-anon-key'
);

// ─── Storage helpers ───

const EXT_TO_MIME = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  bmp: 'image/bmp',
  svg: 'image/svg+xml',
};

function fileExt(file) {
  const name = file.name || '';
  const i = name.lastIndexOf('.');
  if (i <= 0 || i === name.length - 1) return '';
  return name.slice(i + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** True if the file is an image by MIME or by a known image extension (some mobile browsers omit type). */
export function isImageFile(file) {
  if (file.type && file.type.startsWith('image/')) return true;
  const ext = fileExt(file);
  return !!EXT_TO_MIME[ext];
}

function resolveUploadType(file) {
  if (file.type && file.type.startsWith('image/')) {
    const ext = fileExt(file);
    const safeExt = ext && EXT_TO_MIME[ext] ? ext : mimeToExt(file.type);
    return { contentType: file.type, safeExt };
  }
  const ext = fileExt(file);
  if (ext && EXT_TO_MIME[ext]) {
    return { contentType: EXT_TO_MIME[ext], safeExt: ext };
  }
  return { contentType: 'image/jpeg', safeExt: 'jpg' };
}

function mimeToExt(mime) {
  const map = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/heic': 'heic',
    'image/heif': 'heif',
    'image/avif': 'avif',
    'image/bmp': 'bmp',
    'image/svg+xml': 'svg',
  };
  return map[mime] || 'jpg';
}

export async function uploadImage(bucket, file) {
  const { contentType, safeExt } = resolveUploadType(file);
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 11)}.${safeExt}`;

  const { data, error } = await supabase.storage
    .from(bucket)
    .upload(fileName, file, { cacheControl: '3600', upsert: false, contentType });

  if (error) throw error;

  const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(data.path);
  return urlData.publicUrl;
}

export async function deleteImage(bucket, url) {
  if (!url) return;
  const path = url.split(`/storage/v1/object/public/${bucket}/`)[1];
  if (path) {
    await supabase.storage.from(bucket).remove([path]);
  }
}

// ─── Products ───

export async function loadProducts() {
  const { data, error } = await supabase.from('products').select('*').order('created_at', { ascending: true });
  if (error) { console.error(error); return []; }
  return data;
}

export async function saveProduct(product) {
  if (product.id) {
    const { data, error } = await supabase.from('products').update({
      name: product.name,
      category: product.category,
      subcategory: product.subcategory || '',
      price: product.price,
      description: product.description,
      images: product.images || [],
      image_labels: product.image_labels || product.imageLabels || [],
      sizes: product.sizes || [],
      featured: product.featured,
      updated_at: new Date().toISOString(),
    }).eq('id', product.id).select().single();
    if (error) throw error;
    return data;
  } else {
    const { data, error } = await supabase.from('products').insert({
      name: product.name,
      category: product.category,
      subcategory: product.subcategory || '',
      price: product.price,
      description: product.description,
      images: product.images || [],
      image_labels: product.image_labels || product.imageLabels || [],
      sizes: product.sizes || [],
      featured: product.featured,
    }).select().single();
    if (error) throw error;
    return data;
  }
}

export async function deleteProduct(id) {
  const { error } = await supabase.from('products').delete().eq('id', id);
  if (error) throw error;
}

// ─── Messages ───

export async function loadMessages() {
  const { data, error } = await supabase.from('messages').select('*').order('created_at', { ascending: false });
  if (error) { console.error(error); return []; }
  return data.map(m => ({ ...m, date: m.date ?? m.created_at }));
}

export async function saveMessage(msg) {
  const { data, error } = await supabase.from('messages').insert({
    name: msg.name,
    email: msg.email,
    phone: msg.phone || '',
    message: msg.message,
  }).select().single();
  if (error) throw error;
  return { ...data, date: data.date ?? data.created_at };
}

export async function deleteMessage(id) {
  const { error } = await supabase.from('messages').delete().eq('id', id);
  if (error) throw error;
}

// ─── Gallery ───

export async function loadGallery() {
  const { data, error } = await supabase.from('gallery').select('*').order('sort_order', { ascending: true });
  if (error) { console.error(error); return []; }
  return data;
}

export async function addGalleryItems(items) {
  const { data, error } = await supabase.from('gallery').insert(items).select();
  if (error) throw error;
  return data;
}

export async function updateGalleryItem(id, updates) {
  const { error } = await supabase.from('gallery').update(updates).eq('id', id);
  if (error) throw error;
}

export async function deleteGalleryItem(id) {
  const { error } = await supabase.from('gallery').delete().eq('id', id);
  if (error) throw error;
}

export async function reorderGallery(items) {
  // Update sort_order for each item
  for (let i = 0; i < items.length; i++) {
    await supabase.from('gallery').update({ sort_order: i }).eq('id', items[i].id);
  }
}

// ─── Orders ───

// Orders come back snake_case from Postgres; the UI uses camelCase names.
function normalizeOrder(o) {
  if (!o) return o;
  return {
    ...o,
    invoiceNumber: o.invoiceNumber ?? o.invoice_number,
    courierFee: o.courierFee ?? (o.courier_fee != null ? Number(o.courier_fee) : undefined),
    discount: Number(o.discount) || 0,
    total: Number(o.total) || 0,
    date: o.date ?? o.created_at,
  };
}

export async function loadOrders() {
  const { data, error } = await supabase.from('orders').select('*').order('created_at', { ascending: false });
  if (error) { console.error(error); return []; }
  return data.map(normalizeOrder);
}

export async function createOrder(order) {
  // Get next invoice number
  const { data: invoiceData } = await supabase.rpc('get_next_invoice_number');
  const invoiceNumber = invoiceData || `LL-${Date.now().toString().slice(-4)}`;

  const { data, error } = await supabase.from('orders').insert({
    invoice_number: invoiceNumber,
    status: 'new',
    client: order.client,
    items: order.items,
    courier: order.courier,
    courier_fee: order.courierFee,
    discount: 0,
    total: order.total,
    notes: order.notes || '',
  }).select().single();
  if (error) throw error;
  return normalizeOrder(data);
}

export async function updateOrder(order) {
  const { data, error } = await supabase.from('orders').update({
    invoice_number: order.invoiceNumber ?? order.invoice_number,
    status: order.status,
    items: order.items,
    courier: order.courier,
    courier_fee: order.courierFee ?? order.courier_fee,
    discount: order.discount,
    total: order.total,
    notes: order.notes,
    updated_at: new Date().toISOString(),
  }).eq('id', order.id).select().single();
  if (error) throw error;
  return normalizeOrder(data);
}

export async function deleteOrder(id) {
  const { error } = await supabase.from('orders').delete().eq('id', id);
  if (error) throw error;
}

// ─── Blog ───

// The table uses snake_case columns; the UI works with date / coverImage. Map once, here.
export function mapBlogPost(row) {
  if (!row) return row;
  return {
    ...row,
    date: row.created_at || row.updated_at || null,
    coverImage: row.cover_image || '',
    images: row.images || [],
    videos: row.videos || [],
  };
}

export async function loadBlogPosts(publishedOnly = false) {
  let query = supabase.from('blog_posts').select('*').order('created_at', { ascending: false });
  if (publishedOnly) query = query.eq('published', true);
  const { data, error } = await query;
  if (error) { console.error(error); return []; }
  return data.map(mapBlogPost);
}

export async function saveBlogPost(post) {
  if (post.id) {
    const { data, error } = await supabase.from('blog_posts').update({
      title: post.title,
      excerpt: post.excerpt || '',
      body: post.body || '',
      cover_image: post.coverImage ?? post.cover_image ?? '',
      images: post.images || [],
      videos: post.videos || [],
      published: post.published ?? true,
      updated_at: new Date().toISOString(),
    }).eq('id', post.id).select().single();
    if (error) throw error;
    return mapBlogPost(data);
  } else {
    const { data, error } = await supabase.from('blog_posts').insert({
      title: post.title,
      excerpt: post.excerpt || '',
      body: post.body || '',
      cover_image: post.coverImage ?? post.cover_image ?? '',
      images: post.images || [],
      videos: post.videos || [],
      published: post.published ?? true,
    }).select().single();
    if (error) throw error;
    return mapBlogPost(data);
  }
}

// Fire-and-forget: a failed view count must never break reading a post.
export function trackBlogView(id) {
  supabase.rpc('increment_blog_view', { p_id: id }).then(({ error }) => { if (error) console.warn('View not counted', error.message); });
}

export async function deleteBlogPost(id) {
  const { error } = await supabase.from('blog_posts').delete().eq('id', id);
  if (error) throw error;
}

// ─── Horses for Sale ───

function normalizeHorse(payload) {
  return {
    name: payload.name || '',
    breed: payload.breed || '',
    sex: payload.sex || '',
    age: Number(payload.age) || 0,
    height_hh: Number(payload.height_hh ?? payload.heightHh) || 0,
    color: payload.color || '',
    price: Number(payload.price) || 0,
    price_label: payload.price_label || payload.priceLabel || '',
    location: payload.location || '',
    province: payload.province || '',
    vaccinations: payload.vaccinations || '',
    ahs_up_to_date: !!payload.ahs_up_to_date,
    flu_up_to_date: !!payload.flu_up_to_date,
    hooves_up_to_date: !!payload.hooves_up_to_date,
    teeth_up_to_date: !!payload.teeth_up_to_date,
    deworming_up_to_date: !!payload.deworming_up_to_date,
    passport: !!payload.passport,
    passport_details: payload.passport_details || payload.passportDetails || '',
    registration: payload.registration || '',
    registered: !!payload.registered,
    microchipped: !!payload.microchipped,
    rider_level: payload.rider_level || payload.riderLevel || '',
    disciplines: Array.isArray(payload.disciplines) ? payload.disciplines : [],
    experience: payload.experience || '',
    temperament: payload.temperament || '',
    health_notes: payload.health_notes || payload.healthNotes || '',
    description: payload.description || '',
    images: Array.isArray(payload.images) ? payload.images : [],
    videos: Array.isArray(payload.videos) ? payload.videos : [],
    status: payload.status || 'available',
    featured: !!payload.featured,
    contact_name: payload.contact_name || payload.contactName || '',
    contact_email: payload.contact_email || payload.contactEmail || '',
    contact_phone: payload.contact_phone || payload.contactPhone || '',
    contact_name_2: payload.contact_name_2 || payload.contactName2 || '',
    contact_email_2: payload.contact_email_2 || payload.contactEmail2 || '',
    contact_phone_2: payload.contact_phone_2 || payload.contactPhone2 || '',
  };
}

export async function loadHorses() {
  const { data, error } = await supabase
    .from('horses')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) { console.error(error); return []; }
  return data;
}

export async function saveHorse(horse) {
  const payload = normalizeHorse(horse);
  if (horse.id) {
    const { data, error } = await supabase
      .from('horses')
      .update({ ...payload, updated_at: new Date().toISOString() })
      .eq('id', horse.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const { data, error } = await supabase
    .from('horses')
    .insert(payload)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteHorse(id) {
  const { error } = await supabase.from('horses').delete().eq('id', id);
  if (error) throw error;
}

// ─── Stall Price List ───

export async function loadStallItems() {
  const { data, error } = await supabase.from('stall_items').select('*').order('sort_order', { ascending: true });
  if (error) { console.error(error); return []; }
  return data;
}

export async function saveStallItem(item) {
  if (item.id) {
    const { data, error } = await supabase.from('stall_items').update({
      name: item.name,
      price: item.price,
      category: item.category || 'other',
      image: item.image || '',
      stock: item.stock ?? 0,
      updated_at: new Date().toISOString(),
    }).eq('id', item.id).select().single();
    if (error) throw error;
    return data;
  } else {
    const { data, error } = await supabase.from('stall_items').insert({
      name: item.name,
      price: item.price,
      category: item.category || 'other',
      image: item.image || '',
      stock: item.stock ?? 0,
      sort_order: item.sort_order ?? 0,
    }).select().single();
    if (error) throw error;
    return data;
  }
}

export async function updateStallItemStock(id, stock) {
  const { data, error } = await supabase.from('stall_items').update({
    stock: Math.max(0, stock),
    updated_at: new Date().toISOString(),
  }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function deleteStallItem(id) {
  const { error } = await supabase.from('stall_items').delete().eq('id', id);
  if (error) throw error;
}

export async function getStallItemById(id) {
  const { data, error } = await supabase.from('stall_items').select('*').eq('id', id).single();
  if (error) { console.error(error); return null; }
  return data;
}

// ─── Stall Events ───

export async function loadStallEvents() {
  const { data, error } = await supabase.from('stall_events').select('*').order('started_at', { ascending: false });
  if (error) { console.error(error); return []; }
  return data;
}

export async function getActiveStallEvent() {
  const { data, error } = await supabase.from('stall_events').select('*').eq('status', 'active').maybeSingle();
  if (error) { console.error(error); return null; }
  return data;
}

export async function createStallEvent(name, itemsWithOpening) {
  const { data: event, error } = await supabase.from('stall_events').insert({ name, status: 'active' }).select().single();
  if (error) throw error;

  const eventItemRows = itemsWithOpening.map((it) => ({
    event_id: event.id,
    stall_item_id: it.stall_item_id,
    opening_stock: it.opening_stock,
  }));
  const { error: itemsError } = await supabase.from('stall_event_items').insert(eventItemRows);
  if (itemsError) throw itemsError;

  for (const it of itemsWithOpening) {
    const { error: stockError } = await supabase.from('stall_items').update({
      stock: it.opening_stock,
      updated_at: new Date().toISOString(),
    }).eq('id', it.stall_item_id);
    if (stockError) throw stockError;
  }

  return event;
}

export async function endStallEvent(id) {
  const { data, error } = await supabase.from('stall_events').update({
    status: 'closed',
    ended_at: new Date().toISOString(),
  }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function recordStallSale(eventId, stallItemId, quantity = 1) {
  const { data: refCode, error: refError } = await supabase.rpc('get_next_sale_reference');
  if (refError) throw refError;

  const { data: sale, error } = await supabase.from('stall_sales').insert({
    event_id: eventId,
    stall_item_id: stallItemId,
    quantity,
    reference_code: refCode,
  }).select().single();
  if (error) throw error;

  const { data: item, error: rpcError } = await supabase.rpc('decrement_stall_stock', { p_item_id: stallItemId, p_qty: quantity }).single();
  if (rpcError) throw rpcError;

  return { sale, item };
}

export async function undoStallSale(saleId, stallItemId, quantity) {
  const { error } = await supabase.from('stall_sales').delete().eq('id', saleId);
  if (error) throw error;

  const { data: item, error: rpcError } = await supabase.rpc('increment_stall_stock', { p_item_id: stallItemId, p_qty: quantity }).single();
  if (rpcError) throw rpcError;

  return item;
}

export async function getStallEventSummary(eventId) {
  const [eventRes, itemsRes, salesRes] = await Promise.all([
    supabase.from('stall_events').select('*').eq('id', eventId).single(),
    supabase.from('stall_event_items').select('*, stall_items(*)').eq('event_id', eventId),
    supabase.from('stall_sales').select('*').eq('event_id', eventId).order('sold_at', { ascending: false }),
  ]);
  if (eventRes.error) { console.error(eventRes.error); return null; }
  return {
    event: eventRes.data,
    eventItems: itemsRes.data || [],
    sales: salesRes.data || [],
  };
}

export async function updateStallEventItemActualCount(eventItemId, actualCount) {
  const { data, error } = await supabase.from('stall_event_items').update({
    actual_count: actualCount,
  }).eq('id', eventItemId).select().single();
  if (error) throw error;
  return data;
}

// ─── Sales ───

export async function getActiveSale() {
  const { data, error } = await supabase.from('sales').select('*, sale_items(*, stall_items(*))').eq('status', 'active').maybeSingle();
  if (error) { console.error(error); return null; }
  return data;
}

export async function loadSales() {
  const { data, error } = await supabase.from('sales').select('*, sale_items(*, stall_items(*))').order('started_at', { ascending: false });
  if (error) { console.error(error); return []; }
  return data;
}

export async function createSale(name, discountPercent, stallItemIds) {
  const { data: sale, error } = await supabase.from('sales').insert({ name, discount_percent: discountPercent, status: 'active' }).select().single();
  if (error) throw error;

  const rows = stallItemIds.map((id) => ({ sale_id: sale.id, stall_item_id: id }));
  if (rows.length > 0) {
    const { error: itemsError } = await supabase.from('sale_items').insert(rows);
    if (itemsError) throw itemsError;
  }

  return getActiveSale();
}

export async function updateSale(saleId, name, discountPercent, stallItemIds) {
  const { error } = await supabase.from('sales').update({ name, discount_percent: discountPercent }).eq('id', saleId);
  if (error) throw error;

  const { error: deleteError } = await supabase.from('sale_items').delete().eq('sale_id', saleId);
  if (deleteError) throw deleteError;

  const rows = stallItemIds.map((id) => ({ sale_id: saleId, stall_item_id: id }));
  if (rows.length > 0) {
    const { error: insertError } = await supabase.from('sale_items').insert(rows);
    if (insertError) throw insertError;
  }

  return getActiveSale();
}

export async function endSale(id) {
  const { data, error } = await supabase.from('sales').update({
    status: 'ended',
    ended_at: new Date().toISOString(),
  }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function adjustStallItemStock(id, delta) {
  const fn = delta < 0 ? 'decrement_stall_stock' : 'increment_stall_stock';
  const qty = Math.abs(delta);
  const { data, error } = await supabase.rpc(fn, { p_item_id: id, p_qty: qty }).single();
  if (error) throw error;
  return data;
}

// ─── Manual Invoices ───

// Preview only — does not consume a number. Safe to call just for display.
export async function peekNextManualInvoiceNumber() {
  const { data, error } = await supabase.from('manual_invoice_counter').select('next_number').eq('id', 1).single();
  if (error) { console.error(error); return null; }
  return data.next_number;
}

// Actually consumes the next number — call only when an invoice is being finalized.
export async function getNextManualInvoiceNumber() {
  const { data, error } = await supabase.rpc('get_next_manual_invoice_number');
  if (error) throw error;
  return data;
}

export async function createManualInvoice({ invoiceNumber, invoiceDate, items, total, customerName, customerPhone, customerEmail }) {
  const { data, error } = await supabase.from('manual_invoices').insert({
    invoice_number: invoiceNumber,
    invoice_date: invoiceDate,
    items,
    total,
    customer_name: customerName || '',
    customer_phone: customerPhone || '',
    customer_email: customerEmail || '',
  }).select().single();
  if (error) throw error;
  return data;
}

// Edits an existing invoice in place — keeps its number and date, only
// updates the line items/total/customer details.
export async function updateManualInvoice(id, { items, total, customerName, customerPhone, customerEmail }) {
  const { data, error } = await supabase.from('manual_invoices').update({
    items,
    total,
    customer_name: customerName || '',
    customer_phone: customerPhone || '',
    customer_email: customerEmail || '',
  }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

// Manual "Mark as paid" toggle. A job can only be created from a paid invoice.
export async function setManualInvoicePaid(id, paid) {
  const { data, error } = await supabase.from('manual_invoices').update({
    paid_at: paid ? new Date().toISOString() : null,
  }).eq('id', id).select().single();
  if (error) throw error;
  return data;
}

export async function loadManualInvoices() {
  const { data, error } = await supabase.from('manual_invoices').select('*').order('invoice_number', { ascending: false });
  if (error) { console.error(error); return []; }
  return data;
}

// Public lookup for the shareable digital invoice (/i/<token>). Goes through
// a SECURITY DEFINER function that only matches on the token.
export async function loadManualInvoiceByToken(token) {
  const { data, error } = await supabase.rpc('get_manual_invoice_by_token', { p_token: token });
  if (error) { console.error(error); return null; }
  return (data && data[0]) || null;
}

// ─── WMG Quiz Questions ───

export async function loadQuizQuestions() {
  const { data, error } = await supabase.from('quiz_questions').select('*').order('level', { ascending: true }).order('sort_order', { ascending: true });
  if (error) { console.error(error); return []; }
  return data;
}

export async function saveQuizQuestion(item) {
  if (item.id) {
    const { data, error } = await supabase.from('quiz_questions').update({
      level: item.level,
      topic: item.topic || '',
      question: item.question,
      answer: item.answer,
      stumper: !!item.stumper,
      updated_at: new Date().toISOString(),
    }).eq('id', item.id).select().single();
    if (error) throw error;
    return data;
  } else {
    const { data, error } = await supabase.from('quiz_questions').insert({
      level: item.level,
      topic: item.topic || '',
      question: item.question,
      answer: item.answer,
      stumper: !!item.stumper,
      sort_order: item.sort_order ?? 0,
    }).select().single();
    if (error) throw error;
    return data;
  }
}

export async function deleteQuizQuestion(id) {
  const { error } = await supabase.from('quiz_questions').delete().eq('id', id);
  if (error) throw error;
}

// ─── WMG Quiz Lucky Draw Entries ───

export async function loadQuizEntries() {
  const { data, error } = await supabase.from('quiz_entries').select('*').order('created_at', { ascending: false });
  if (error) { console.error(error); return []; }
  return data;
}

export async function saveQuizEntry(entry) {
  const { data, error } = await supabase.from('quiz_entries').insert({
    name: entry.name,
    phone: entry.phone,
    level: entry.level,
    chances: entry.chances,
    whatsapp_confirmed: !!entry.whatsapp_confirmed,
  }).select().single();
  if (error) throw error;
  return data;
}

export async function deleteQuizEntry(id) {
  const { error } = await supabase.from('quiz_entries').delete().eq('id', id);
  if (error) throw error;
}

export async function clearQuizEntries() {
  const { error } = await supabase.from('quiz_entries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) throw error;
}

// ─── Horse Box Rental Requests ───

export async function saveHorseBoxRental(request) {
  const { data, error } = await supabase.from('horse_box_rentals').insert({
    name: request.name,
    email: request.email,
    phone: request.phone,
    num_horses: request.numHorses,
    horse_details: request.horseDetails || null,
    collection_date: request.collectionDate,
    return_date: request.returnDate,
    destination: request.destination || null,
    towing_vehicle_confirmed: !!request.towingVehicleConfirmed,
    inspection_confirmed: !!request.inspectionConfirmed,
    damage_notes: request.damageNotes || null,
    notes: request.notes || null,
    terms_accepted: true,
    terms_accepted_at: new Date().toISOString(),
    status: 'collected',
  }).select().single();
  if (error) throw error;
  return data;
}

export async function loadHorseBoxRentals() {
  const { data, error } = await supabase.from('horse_box_rentals').select('*').order('created_at', { ascending: false });
  if (error) { console.error(error); return []; }
  return data;
}

// ─── Training Agreements ───

// Insert only — the table has no public read policy (it holds ID numbers and
// signatures), so don't chain .select() here.
export async function saveTrainingAgreement(a) {
  const { error } = await supabase.from('training_agreements').insert({
    contract_version: a.contractVersion,
    owner_name: a.ownerName,
    owner_id_number: a.ownerIdNumber,
    owner_phone: a.ownerPhone,
    owner_email: a.ownerEmail,
    owner_address: a.ownerAddress,
    emergency_contact: a.emergencyContact || null,
    horse_name: a.horseName,
    horse_age: a.horseAge,
    horse_breed: a.horseBreed,
    horse_sex: a.horseSex,
    passport_number: a.passportNumber || null,
    start_date: a.startDate,
    end_date: a.endDate,
    fee_total: a.feeTotal,
    payment_option: a.paymentOption,
    dietary_instructions: a.dietaryInstructions || null,
    vet_details: a.vetDetails || null,
    training_goals: a.trainingGoals || null,
    behaviour_disclosure: a.behaviourDisclosure || null,
    terms_accepted: true,
    risk_accepted: true,
    disclosure_confirmed: true,
    signed_name: a.signedName,
    signature_data: a.signatureData,
    signed_at: new Date().toISOString(),
  });
  if (error) throw error;
}
