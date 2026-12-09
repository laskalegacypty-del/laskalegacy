// Shared by the server and the browser. Weekly Quiz rules and date maths. No imports, no secrets.

export const QUIZ_SIZE = 10;
export const PER_LEVEL = 2;           // 5 levels x 2 questions = 10, easiest first
export const QUESTION_SECONDS = 15;
export const GRACE_MS = 2500;         // network slack added to the 15 seconds on the server
export const SITE = 'https://www.laskalegacy.co.za';
export const QUIZ_URL = `${SITE}/dailyquiz`;

// South Africa is UTC+2 all year (no daylight saving), so a week is always Monday 00:00 to Sunday 23:59 SAST.
const SAST_MS = 2 * 60 * 60 * 1000;

const pad = (n) => String(n).padStart(2, '0');
const ymdOf = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };

export function addDays(ymd, n) {
  const d = parseYmd(ymd);
  d.setUTCDate(d.getUTCDate() + n);
  return ymdOf(d);
}

// 'YYYY-MM-DD' of the Monday of the week that `ms` falls in, in South African time.
export function weekStartOf(ms = Date.now()) {
  const d = new Date(ms + SAST_MS);
  const back = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - back);
  return ymdOf(d);
}

export const isMonday = (ymd) => parseYmd(ymd).getUTCDay() === 1;
export const isYmd = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseYmd(s).getTime()) && ymdOf(parseYmd(s)) === s;

// Which month a week counts towards: the month its Monday falls in. 'YYYY-MM'
export const monthOfWeek = (ymd) => ymd.slice(0, 7);
export const currentMonth = (ms = Date.now()) => ymdOf(new Date(ms + SAST_MS)).slice(0, 7);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const shortDate = (ymd) => { const d = parseYmd(ymd); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
export const monthName = (ym) => { const [y, m] = ym.split('-').map(Number); return `${MONTHS_LONG[m - 1]} ${y}`; };
// "Mon 5 Jan – Sun 11 Jan"
export const weekLabel = (ymd) => `Mon ${shortDate(ymd)} – Sun ${shortDate(addDays(ymd, 6))}`;

// Difficulty 1 (easy) to 10 (hard) for the n-th question (0-based).
export const difficultyOf = (index) => index + 1;
export const levelOf = (index) => Math.floor(index / PER_LEVEL) + 1;

// What a score earns you.
export const TITLES = [
  { min: 10, title: 'WMG Champion' },
  { min: 8, title: 'Pole Bending Pro' },
  { min: 6, title: 'Seasoned Competitor' },
  { min: 4, title: 'Show Ring Regular' },
  { min: 2, title: 'Pony Clubber' },
  { min: 0, title: 'Foal' },
];
export const titleFor = (score) => TITLES.find((t) => score >= t.min).title;

export const USERNAME_RE = /^[A-Za-z0-9_.-]{3,20}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
