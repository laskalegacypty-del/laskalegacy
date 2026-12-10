import { makeDb } from './fakedb.mjs';

export const db = makeDb();
export const pushes = [];
export const SITE_URL = 'https://laskalegacy.co.za';
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const serviceClient = () => db;
export const requireAdmin = (req) => (req.headers.get('x-admin-password') === 'testpw' ? { db } : null);
export const rateLimited = async () => false;
export async function sendPushToAdmins(payload) { pushes.push(payload); return { sent: 1, removed: 0 }; }
