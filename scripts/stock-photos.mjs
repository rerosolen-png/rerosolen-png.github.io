#!/usr/bin/env node
/**
 * Busca fotos ilustrativas no Unsplash (API oficial) e baixa as escolhidas.
 *
 * A chave de acesso NUNCA fica no repositório: passe por variável de ambiente.
 *   UNSPLASH_KEY=xxx node scripts/stock-photos.mjs cands <targets.json> [porAlvo]
 *   UNSPLASH_KEY=xxx node scripts/stock-photos.mjs fetch <picks.json>
 *   node scripts/stock-photos.mjs sheet <picks.json>      (folha das fotos já baixadas)
 *
 * targets.json: { "tecidos/<slug>": ["consulta em inglês", "alternativa", ...] }
 * picks.json:   { "tecidos/<slug>": 3 }  ou  { "tecidos/<slug>": "tecidos/outro:2" }
 *
 * - `cands` grava candidatas e folhas de contato em .stock-cache/ (fora do git).
 * - `fetch` registra o download na API (regra do Unsplash), salva a foto em
 *   src/assets/<alvo>.jpg (máx. 1600 px) e o crédito em src/data/image-credits.json.
 *   Depois rode `npm run images:link` para levar os créditos às páginas.
 * - A conta de demonstração permite 50 requisições por hora: o script espera
 *   sozinho quando a cota acaba e pode ser interrompido e retomado.
 */
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const cacheDir = path.join(root, '.stock-cache');
const assetsDir = path.join(root, 'src/assets');
const creditsFile = path.join(root, 'src/data/image-credits.json');
const KEY = process.env.UNSPLASH_KEY;
const UTM = 'utm_source=rosolen_textil&utm_medium=referral';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const safe = (name) => name.replace(/[/\\]/g, '__');
const readJson = (f, fallback) =>
  fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : fallback;
const photoId = (url) => (url?.match(/-([A-Za-z0-9_-]{11})(?:\?|$)/) ?? [])[1];

/** Chamada à API com espera automática quando a cota horária acaba. */
async function api(url) {
  if (!KEY) {
    console.error('Defina UNSPLASH_KEY.');
    process.exit(1);
  }
  for (;;) {
    const res = await fetch(url, {
      headers: { Authorization: `Client-ID ${KEY}`, 'Accept-Version': 'v1' },
    });
    if (res.status === 403 || res.status === 429) {
      console.log('  cota esgotada; aguardando 5 min…');
      await sleep(5 * 60000);
      continue;
    }
    if (!res.ok) throw new Error(`Unsplash ${res.status} em ${url}`);
    const remaining = res.headers.get('x-ratelimit-remaining');
    if (remaining !== null && Number(remaining) <= 2) console.log(`  cota restante: ${remaining}`);
    await sleep(1200);
    return res.json();
  }
}

async function download(url, file) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download ${res.status} ${url}`);
  fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}

async function contactSheet(cells, out, cols) {
  const W = 220,
    H = 165,
    LAB = 22;
  const rows = Math.ceil(cells.length / cols);
  const comps = [];
  for (let i = 0; i < cells.length; i++) {
    const { file, label } = cells[i];
    if (!file || !fs.existsSync(file)) continue;
    let th;
    try {
      th = await sharp(file).resize(W, H, { fit: 'cover' }).jpeg().toBuffer();
    } catch {
      continue;
    }
    const x = (i % cols) * W,
      y = Math.floor(i / cols) * (H + LAB);
    const lab = Buffer.from(
      `<svg width="${W}" height="${LAB}"><rect width="100%" height="100%" fill="#fff"/><text x="3" y="15" font-family="Arial" font-size="11" fill="#000">${label.replace(/&/g, '&amp;')}</text></svg>`
    );
    comps.push({ input: th, left: x, top: y }, { input: lab, left: x, top: y + H });
  }
  await sharp({
    create: { width: cols * W, height: rows * (H + LAB), channels: 3, background: '#fff' },
  })
    .composite(comps)
    .jpeg({ quality: 80 })
    .toFile(out);
  console.log(out);
}

async function cands(targetsFile, per = 6) {
  const targets = JSON.parse(fs.readFileSync(targetsFile, 'utf8'));
  const candsFile = path.join(cacheDir, 'cands.json');
  const queriesFile = path.join(cacheDir, 'queries.json');
  fs.mkdirSync(path.join(cacheDir, 'thumbs'), { recursive: true });
  fs.mkdirSync(path.join(cacheDir, 'sheets'), { recursive: true });
  const result = readJson(candsFile, {});
  const cache = readJson(queriesFile, {});
  // Não repetir fotos já usadas no site nem já oferecidas a outro alvo.
  const used = new Set(Object.values(readJson(creditsFile, {})).map((c) => photoId(c.url)));
  for (const list of Object.values(result)) list.forEach((c) => used.add(c.id));
  const names = Object.keys(targets);

  async function query(q) {
    if (cache[q]) return cache[q];
    const params = new URLSearchParams({
      query: q,
      per_page: '30',
      orientation: 'landscape',
      content_filter: 'high',
    });
    const j = await api(`https://api.unsplash.com/search/photos?${params}`);
    cache[q] = (j.results ?? []).map((p) => ({
      id: p.id,
      w: p.width,
      alt: p.description || p.alt_description || '',
      author: p.user?.name,
      authorUrl: p.user?.links?.html ? `${p.user.links.html}?${UTM}` : undefined,
      url: `${p.links.html}?${UTM}`,
      thumb: p.urls.small,
      full: `${p.urls.raw}&w=1600&q=85&fm=jpg&fit=max`,
      downloadLocation: p.links.download_location,
      query: q,
    }));
    fs.writeFileSync(queriesFile, JSON.stringify(cache, null, 1));
    console.log(`  consulta "${q}": ${cache[q].length}`);
    return cache[q];
  }

  for (const name of names) {
    if (result[name]?.length >= per) continue;
    const picked = [];
    for (const q of targets[name]) {
      if (picked.length >= per) break;
      for (const p of await query(q)) {
        if (picked.length >= per) break;
        if (used.has(p.id) || picked.some((x) => x.id === p.id) || p.w < 1280) continue;
        picked.push(p);
      }
    }
    picked.forEach((p) => used.add(p.id));
    result[name] = picked;
    fs.writeFileSync(candsFile, JSON.stringify(result, null, 1));
    console.log(name, picked.length);
  }

  for (const name of names) {
    for (let i = 0; i < (result[name] ?? []).length; i++) {
      const f = path.join(cacheDir, 'thumbs', `${safe(name)}--${i + 1}.jpg`);
      if (!fs.existsSync(f)) await download(result[name][i].thumb, f).catch(() => {});
    }
  }
  const ROWS = 5;
  for (let s = 0; s * ROWS < names.length; s++) {
    const cells = [];
    for (const name of names.slice(s * ROWS, (s + 1) * ROWS)) {
      for (let i = 0; i < per; i++) {
        cells.push({
          file: result[name]?.[i] && path.join(cacheDir, 'thumbs', `${safe(name)}--${i + 1}.jpg`),
          label: `${i === 0 ? name.replace(/^tecidos\//, '') + ' ' : ''}#${i + 1}`,
        });
      }
    }
    await contactSheet(cells, path.join(cacheDir, 'sheets', `cands-${s + 1}.jpg`), per);
  }
}

async function fetchPicks(picksFile) {
  const result = readJson(path.join(cacheDir, 'cands.json'), {});
  const picks = JSON.parse(fs.readFileSync(picksFile, 'utf8'));
  const credits = readJson(creditsFile, {});
  for (const [name, pick] of Object.entries(picks)) {
    const [from, idx] = typeof pick === 'string' ? pick.split(':') : [name, pick];
    const c = result[from]?.[Number(idx) - 1];
    if (!c) {
      console.log('sem candidata', name, pick);
      continue;
    }
    const dest = path.join(assetsDir, `${name}.jpg`);
    if (credits[name]?.url === c.url && fs.existsSync(dest)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    await api(c.downloadLocation); // regra da API: registrar o download
    const tmp = `${dest}.download`;
    await download(c.full, tmp);
    await sharp(tmp)
      .rotate()
      .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true, progressive: true })
      .toFile(dest);
    fs.unlinkSync(tmp);
    credits[name] = {
      title: c.alt || c.id,
      author: c.author,
      authorUrl: c.authorUrl,
      source: 'Unsplash',
      sourceUrl: `https://unsplash.com/?${UTM}`,
      license: 'Unsplash License',
      licenseUrl: 'https://unsplash.com/license',
      url: c.url,
    };
    fs.writeFileSync(creditsFile, `${JSON.stringify(credits, null, 2)}\n`);
    console.log('[ok]', name, '<-', c.author, c.id);
  }
}

async function sheet(picksFile) {
  const names = Object.keys(JSON.parse(fs.readFileSync(picksFile, 'utf8')));
  fs.mkdirSync(path.join(cacheDir, 'sheets'), { recursive: true });
  for (let s = 0; s * 36 < names.length; s++) {
    const cells = names
      .slice(s * 36, (s + 1) * 36)
      .map((n) => ({ file: path.join(assetsDir, `${n}.jpg`), label: n.replace(/^tecidos\//, '') }));
    await contactSheet(cells, path.join(cacheDir, 'sheets', `final-${s + 1}.jpg`), 6);
  }
}

const [, , mode, file, extra] = process.argv;
if (mode === 'cands' && file) await cands(file, Number(extra || 6));
else if (mode === 'fetch' && file) await fetchPicks(file);
else if (mode === 'sheet' && file) await sheet(file);
else console.error('uso: stock-photos.mjs <cands|fetch|sheet> <arquivo.json>');
