// Browser-side reading of the question spreadsheet (.xlsx or .csv) into rows for the import endpoint.
//
// Two layouts are understood (the first row must be headings):
//   A) Your question bank:  Set | Q# | Difficulty (Easy/Medium/Hard) | Question | Option A..D | Correct Answer (A-D) | Reference
//      Each Set of 10 becomes one weekly quiz, in Q# order.
//   B) Simple list:  Level (1-5) | Question | Correct Answer (the text) | Wrong Answer 1 | Wrong Answer 2 | [Wrong Answer 3] | [Topic] | [Reference]

const HEADER_ALIASES = {
  set: ['set', 'quiz', 'quiz no', 'quiz number', 'quiz #'],
  qnum: ['q#', 'q #', 'q no', 'question no', 'question number', 'q number'],
  level: ['level', 'difficulty', 'lvl'],
  topic: ['topic', 'category'],
  question: ['question', 'q'],
  answer: ['answer', 'correct answer', 'correct', 'right answer', 'correct option'],
  wrong1: ['wrong answer 1', 'wrong 1', 'wrong1', 'wrong answer1', 'incorrect answer 1', 'incorrect 1', 'wrong answer a'],
  wrong2: ['wrong answer 2', 'wrong 2', 'wrong2', 'wrong answer2', 'incorrect answer 2', 'incorrect 2', 'wrong answer b'],
  wrong3: ['wrong answer 3', 'wrong 3', 'wrong3', 'wrong answer3', 'incorrect answer 3', 'incorrect 3', 'wrong answer c'],
  optA: ['option a', 'answer a', 'a'],
  optB: ['option b', 'answer b', 'b'],
  optC: ['option c', 'answer c', 'c'],
  optD: ['option d', 'answer d', 'd'],
  reference: ['reference', 'source', 'rulebook reference', 'ref'],
};

export function parseCsv(textIn) {
  const text = textIn.charCodeAt(0) === 0xFEFF ? textIn.slice(1) : textIn;
  const firstLine = text.split(/\r?\n/)[0] || '';
  const delim = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [], cell = '', inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') inQ = false;
      else cell += c;
    } else if (c === '"') inQ = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export async function readSpreadsheet(file) {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    return (await readSheet(file)).map((r) => r.map((c) => (c == null ? '' : String(c))));
  }
  if (/\.csv$|\.txt$/i.test(file.name)) return parseCsv(await file.text());
  throw new Error('Please choose an Excel (.xlsx) or CSV file. If your file is .xls, open it in Excel and save as .xlsx.');
}

// Easy / Medium / Hard (or 1 to 5) -> the 1 to 5 level used by the question bank.
const WORD_LEVEL = { easy: 1, medium: 3, hard: 5 };
function parseLevel(raw) {
  const t = String(raw).trim().toLowerCase().replace(/^level\s*/, '');
  if (t in WORD_LEVEL) return String(WORD_LEVEL[t]);
  return t;
}

export function mapRows(grid) {
  const header = (grid[0] || []).map((h) => String(h).trim().toLowerCase());
  const col = {};
  for (const [key, names] of Object.entries(HEADER_ALIASES)) col[key] = header.findIndex((h) => names.includes(h));
  const optionLayout = col.optA >= 0 && col.optB >= 0 && col.optC >= 0;
  const missing = ['level', 'question', 'answer'].filter((k) => col[k] < 0);
  if (!optionLayout && col.wrong1 < 0) missing.push('wrong answer 1 (or Option A, B, C columns)');
  if (missing.length) throw new Error(`I could not find these columns in the first row: ${missing.join(', ')}. The first row must be headings. Download the template to see them.`);
  const get = (r, k) => (col[k] >= 0 ? String(r[col[k]] ?? '').trim() : '');

  return grid.slice(1)
    .map((r, i) => {
      const out = { row: i + 2, set: get(r, 'set'), qnum: get(r, 'qnum'), level: parseLevel(get(r, 'level')), topic: get(r, 'topic'), reference: get(r, 'reference'), question: get(r, 'question'), answer: '', wrong1: '', wrong2: '', wrong3: '' };
      if (optionLayout) {
        const options = ['optA', 'optB', 'optC', 'optD'].map((k) => get(r, k));
        const letter = get(r, 'answer').toUpperCase().replace(/[^A-D]/g, '');
        const idx = 'ABCD'.indexOf(letter);
        if (letter.length !== 1 || idx < 0) out.problem = `The Correct Answer should be a single letter A to D, but it says "${get(r, 'answer')}".`;
        else if (!options[idx]) out.problem = `The Correct Answer is ${letter} but Option ${letter} is empty.`;
        else {
          out.answer = options[idx];
          const wrongs = options.filter((_, j) => j !== idx && options[j]);
          [out.wrong1, out.wrong2, out.wrong3] = [wrongs[0] || '', wrongs[1] || '', wrongs[2] || ''];
        }
      } else {
        out.answer = get(r, 'answer');
        out.wrong1 = get(r, 'wrong1'); out.wrong2 = get(r, 'wrong2'); out.wrong3 = get(r, 'wrong3');
      }
      return out;
    })
    .filter((r) => r.question || r.answer || r.wrong1 || r.problem);
}

export const TEMPLATE = 'Set,Q#,Difficulty,Question,Option A,Option B,Option C,Option D,Correct Answer,Reference\r\n1,1,Easy,What do you call a baby horse?,A foal,A calf,A cub,A kid,A,General equine knowledge\r\n1,2,Medium,What is the maximum time allowed to complete a course before a No Time?,60 seconds,90 seconds,120 seconds,150 seconds,C,Rulebook 5.6\r\n';
