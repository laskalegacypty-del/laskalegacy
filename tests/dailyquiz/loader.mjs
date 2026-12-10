import { pathToFileURL, fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..').split(path.sep).join('/');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const stubs = pathToFileURL(path.join(HERE, 'stubs.mjs')).href;
const nextStub = 'data:text/javascript,' + encodeURIComponent(
  `import { createRequire } from 'node:module'; const m = createRequire(${JSON.stringify(ROOT + '/package.json')})('next/server'); export const NextResponse = m.NextResponse; export const NextRequest = m.NextRequest;`);

export async function resolve(spec, ctx, next) {
  if (spec === '@/lib/websites/server' || spec === '@/lib/websites/push') return { url: stubs, shortCircuit: true };
  if (spec === 'next/server') return { url: nextStub, shortCircuit: true };
  let target = null;
  if (spec.startsWith('@/')) target = path.join(ROOT, spec.slice(2));
  else if ((spec.startsWith('./') || spec.startsWith('../')) && ctx.parentURL?.startsWith('file:')) target = path.resolve(path.dirname(fileURLToPath(ctx.parentURL)), spec);
  if (target) {
    for (const cand of [target, target + '.js']) if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return { url: pathToFileURL(cand).href, shortCircuit: true };
  }
  return next(spec, ctx);
}
