// Saved designs (graphics, carousels, stories, slide decks). One JSON file per design in
// data/designs/. Pages are drawn in the UI; exports land in the brand library.
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { DATA_DIR } from './tools.js';

const DIR = path.join(DATA_DIR, 'designs');
const safe = (id) => { if (!/^[a-z0-9-]{4,40}$/i.test(id)) throw new Error('Bad design id'); return id; };

export async function listDesigns() {
  if (!existsSync(DIR)) return [];
  const out = [];
  for (const f of await readdir(DIR)) {
    if (!f.endsWith('.json')) continue;
    try {
      const d = JSON.parse(await readFile(path.join(DIR, f), 'utf8'));
      out.push({ id: d.id, name: d.name, kind: d.kind, size: d.size, pages: d.pages?.length || 0, updated: d.updated, thumb: d.thumb || null, source: d.source || null, palette: (d.palette || []).slice(0, 5) });
    } catch { /* skip broken files */ }
  }
  return out.sort((a, b) => String(b.updated).localeCompare(String(a.updated)));
}

export async function getDesign(id) {
  const f = path.join(DIR, `${safe(id)}.json`);
  return existsSync(f) ? JSON.parse(await readFile(f, 'utf8')) : null;
}

export async function saveDesign(id, doc) {
  await mkdir(DIR, { recursive: true });
  const file = path.join(DIR, `${safe(id)}.json`);
  // Every 10 minutes of work, the version from before this save is kept, so it can be brought back.
  if (existsSync(file)) await keepAutoVersion(id, file).catch(() => {});
  const out = { ...doc, id, updated: new Date().toISOString() };
  await writeFile(file, JSON.stringify(out));
  return out;
}

export async function deleteDesign(id) {
  await rm(path.join(DIR, `${safe(id)}.json`), { force: true });
  await rm(path.join(VDIR, safe(id)), { recursive: true, force: true });
}

// ---------------------------------------------------------------- version history
// data/designs/versions/<id>/<time>.json: { at, name, auto, design }. Up to 30 kept automatically, 30 saved by name.
const VDIR = path.join(DIR, 'versions');
const AUTO_EVERY = 10 * 60 * 1000;
const KEEP = 30;
const stamp = () => new Date().toISOString().replace(/[:.]/g, '-');

async function versionFiles(id) {
  const dir = path.join(VDIR, safe(id));
  if (!existsSync(dir)) return [];
  return (await readdir(dir)).filter((f) => f.endsWith('.json')).sort().reverse().map((f) => path.join(dir, f));
}

async function writeVersion(id, design, { name = '', auto = false } = {}) {
  const dir = path.join(VDIR, safe(id));
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `${stamp()}${auto ? '-a' : '-n'}.json`), JSON.stringify({ at: new Date().toISOString(), name: String(name || '').slice(0, 80), auto, design }));
  // Trim the oldest of the same kind.
  const same = (await versionFiles(id)).filter((f) => f.endsWith(auto ? '-a.json' : '-n.json'));
  for (const f of same.slice(KEEP)) await rm(f, { force: true });
}

async function keepAutoVersion(id, file) {
  const last = (await versionFiles(id))[0];
  if (last && Date.now() - (await stat(last)).mtimeMs < AUTO_EVERY) return;
  const prev = JSON.parse(await readFile(file, 'utf8'));
  await writeVersion(id, prev, { auto: true });
}

export async function listVersions(id) {
  const out = [];
  for (const f of await versionFiles(id)) {
    try {
      const v = JSON.parse(await readFile(f, 'utf8'));
      out.push({ v: path.basename(f, '.json'), at: v.at, name: v.name || '', auto: Boolean(v.auto), thumb: v.design?.thumb || null, pages: v.design?.pages?.length || 0 });
    } catch { /* skip broken files */ }
  }
  return out;
}

export async function getVersion(id, v) {
  if (!/^[0-9TZ-]+-[an]$/.test(String(v))) throw new Error('Bad version');
  const f = path.join(VDIR, safe(id), `${v}.json`);
  if (!existsSync(f)) throw new Error('That version is gone.');
  return JSON.parse(await readFile(f, 'utf8')).design;
}

/** Save a version by hand: the design as sent, or as last saved. */
export async function saveVersion(id, design, name) {
  const d = design || await getDesign(id);
  if (!d) throw new Error('Design not found');
  await writeVersion(id, { ...d, id }, { name, auto: false });
  return listVersions(id);
}

// ---------------------------------------------------------------- your own templates
// data/design-templates/<id>.json: { id, name, kind, size, thumb, created, design }
const TDIR = path.join(DATA_DIR, 'design-templates');

export async function listTemplates() {
  if (!existsSync(TDIR)) return [];
  const out = [];
  for (const f of await readdir(TDIR)) {
    if (!f.endsWith('.json')) continue;
    try { const t = JSON.parse(await readFile(path.join(TDIR, f), 'utf8')); out.push({ id: t.id, name: t.name, kind: t.kind, size: t.size, thumb: t.thumb || null, created: t.created, pages: t.design?.pages?.length || 0 }); } catch { /* skip */ }
  }
  return out.sort((a, b) => String(b.created).localeCompare(String(a.created)));
}

export async function getTemplate(id) {
  const f = path.join(TDIR, `${safe(id)}.json`);
  if (!existsSync(f)) throw new Error('Template not found');
  return JSON.parse(await readFile(f, 'utf8'));
}

export async function saveTemplate({ name, design, thumb }) {
  if (!design?.pages?.length) throw new Error('Nothing to save');
  await mkdir(TDIR, { recursive: true });
  const id = Math.random().toString(36).slice(2, 10);
  const { id: _i, thumb: _t, updated: _u, source: _s, ...rest } = design;
  const t = { id, name: String(name || design.name || 'My template').slice(0, 80), kind: design.kind, size: design.size, thumb: thumb || design.thumb || null, created: new Date().toISOString(), design: rest };
  await writeFile(path.join(TDIR, `${id}.json`), JSON.stringify(t));
  return t;
}

export async function deleteTemplate(id) {
  await rm(path.join(TDIR, `${safe(id)}.json`), { force: true });
}
