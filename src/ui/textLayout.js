// Caption, hook and card text placed exactly as scripts/render_clip.py draws them (Captions._layout/_render,
// Captions._render_hook and card_text_image), so the preview matches the export. Everything is in preview
// pixels: k is the preview's scale (the shorter side / 1080), like the renderer's self.k.
// Pillow draws each line from the top of its ascender and puts all extra line spacing below the line. The
// preview does the same: each word sits in a box exactly ascent + descent tall, at the y the renderer uses.

let mctx = null;
const ctx2d = () => (mctx ||= document.createElement('canvas').getContext('2d'));

export const fontString = (font, size, weight) => `${font?.italic ? 'italic ' : ''}${weight || font?.weight || 800} ${size}px ${font?.css || 'system-ui'}`;

/** Width of text and the font's ascent and descent, measured in the browser with the same font. */
export function metrics(fontStr) {
  const c = ctx2d();
  c.font = fontStr;
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  const m = c.measureText('Hg');
  const size = parseFloat(/(\d+(\.\d+)?)px/.exec(fontStr)?.[1] || '16');
  const asc = m.fontBoundingBoxAscent ?? size * 0.92;
  const desc = m.fontBoundingBoxDescent ?? size * 0.24;
  return { asc, desc, w: (s) => { c.font = fontStr; return c.measureText(s).width; } };
}

/**
 * One caption state: a group of words with the active one. Returns the box (x, y, w, h), the words placed
 * inside it, and what to draw: { box, words: [{ x, y, w, text, state }], lineH, pad, outline, shadow, ... }.
 */
export function layoutCaption(theme, toks, wi, font, W, H) {
  const k = Math.min(W, H) / 1080;
  const size = (Number(theme.size) || 78) * k;
  const fs = fontString(font, size);
  const m = metrics(fs);
  const pill = theme.highlight === 'pill'; const box = theme.highlight === 'box';
  const text = (s) => (theme.uppercase ? String(s).toUpperCase() : String(s));
  const maxw = W * (theme.maxWidth ?? 0.86);
  const space = m.w(' ') + (pill ? 22 * k : 0);
  const lines = []; let cur = []; let curw = 0;
  toks.forEach((t0, i) => {
    const t = text(t0); const w = m.w(t);
    if (cur.length && curw + space + w > maxw) { lines.push(cur); cur = []; curw = 0; }
    cur.push({ i, t, w }); curw += (cur.length > 1 ? space : 0) + w;
  });
  if (cur.length) lines.push(cur);
  const lineH = (m.asc + m.desc) * (theme.lineHeight ?? 1.12);
  const outline = (theme.outline ?? 6) * k;
  const pad = outline + 24 * k + (pill ? 16 * k : 0);
  const widths = lines.map((ln) => ln.reduce((a, x) => a + x.w, 0) + space * (ln.length - 1));
  const imgW = Math.max(0, ...widths) + 2 * pad;
  const imgH = lineH * lines.length + 2 * pad;
  const align = theme.align;
  const words = [];
  let y = pad;
  lines.forEach((ln, li) => {
    let x = align === 'left' ? pad : align === 'right' ? imgW - pad - widths[li] : (imgW - widths[li]) / 2;
    for (const { i, t, w } of ln) { words.push({ x, y, w, text: t, state: i === wi ? 'active' : i < wi ? 'past' : 'future' }); x += w + space; }
    y += lineH;
  });
  const mw = theme.maxWidth ?? 0.86;
  const x0 = align === 'left' ? W * (1 - mw) / 2 - pad : align === 'right' ? W * (1 + mw) / 2 + pad - imgW : W / 2 - imgW / 2;
  const cy = H * (theme.position ?? 0.68);
  const anchor = theme.anchor || 'middle';
  const y0 = anchor === 'bottom' ? cy - imgH + pad : anchor === 'top' ? cy - pad : cy - imgH / 2;
  return { k, fs, asc: m.asc, desc: m.desc, lineH, pad, outline, box: { x: x0, y: y0, w: imgW, h: imgH }, words, pill, boxed: box, shadow: theme.shadow ?? 0.35 };
}

/** The hook: wrapped to its width, padded 28, in a pill, box or no shape, centered at hookY. */
export function layoutHook(theme, text0, font, W, H, hookY) {
  const k = Math.min(W, H) / 1080;
  const size = (Number(theme.hookSize) || 58) * k;
  const fs = fontString(font, size, font?.weight || 700);
  const m = metrics(fs);
  const text = theme.hookUppercase ? String(text0).toUpperCase() : String(text0);
  const pad = 28 * k;
  const maxw = W * (theme.hookWidth || 0.8) - 2 * pad;
  const lines = []; let cur = '';
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const t = `${cur} ${w}`.trim();
    if (cur && m.w(t) > maxw) { lines.push(cur); cur = w; } else cur = t;
  }
  lines.push(cur);
  const lh = (m.asc + m.desc) * 1.1;
  const w = Math.max(...lines.map((l) => m.w(l))) + 2 * pad;
  const h = lh * lines.length + 2 * pad;
  const shape = theme.hookShape || 'pill';
  const radius = shape === 'box' ? 8 * k : shape === 'pill' && lines.length === 1 ? h / 2 : 26 * k;
  const y = hookY ?? theme.hookY ?? 0.13;
  return { k, fs, asc: m.asc, desc: m.desc, shape, radius, box: { x: (W - w) / 2, y: H * y - h / 2, w, h },
    lines: lines.map((l, i) => ({ text: l, x: (w - m.w(l)) / 2, y: pad + i * lh })) };
}

/** A card's own text (like a verse): as large as fits 80% of the height, aligned and placed like captions. */
export function layoutCardText(theme, text, font, W, H, scale = 1.5) {
  const k = Math.min(W, H) / 1080;
  const paras = String(text).split('\n').map((s) => s.trim()).filter(Boolean);
  let size = Math.floor((Number(theme.size) || 78) * scale * k);
  let m; let lines; let lh;
  for (let n = 0; n < 14; n++) {
    m = metrics(fontString(font, Math.max(12, size)));
    const maxw = W * (theme.maxWidth ?? 0.84);
    lines = [];
    for (const p of paras) {
      let cur = '';
      for (const word of p.split(/\s+/)) { const t = `${cur} ${word}`.trim(); if (cur && m.w(t) > maxw) { lines.push(cur); cur = word; } else cur = t; }
      if (cur) lines.push(cur);
    }
    lh = (m.asc + m.desc) * 1.18;
    if (lh * lines.length <= H * 0.8 || size <= 24 * k) break;
    size = Math.floor(size * 0.88);
  }
  const pad = 30 * k;
  const w = lines.length ? Math.max(...lines.map((l) => m.w(l))) + 2 * pad : 2;
  const h = lh * lines.length + 2 * pad;
  const align = theme.align || 'center';
  const mw = theme.maxWidth ?? 0.84;
  const x0 = align === 'left' ? W * (1 - mw) / 2 - pad : align === 'right' ? W * (1 + mw) / 2 + pad - w : (W - w) / 2;
  const cy = H * (theme.position ?? 0.5);
  const anchor = theme.anchor || 'middle';
  const y0 = anchor === 'bottom' ? cy - h + pad : anchor === 'top' ? cy - pad : cy - h / 2;
  return { k, fs: fontString(font, Math.max(12, size)), asc: m.asc, desc: m.desc,
    box: { x: Math.max(0, x0), y: Math.max(0, Math.min(H - h, y0)), w, h },
    lines: lines.map((l, i) => { const lw = m.w(l); return { text: l, x: align === 'left' ? pad : align === 'right' ? w - pad - lw : (w - lw) / 2, y: pad + i * lh }; }) };
}
