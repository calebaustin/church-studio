import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignStartHorizontal, AlignStartVertical,
  ArrowLeft, ArrowRight, BringToFront, Check, ChevronDown, ChevronLeft, ChevronRight, Circle, Copy, Download, Grid3x3, Image as ImageIcon,
  Magnet, Minus, MonitorUp, Hexagon, Scaling, Smartphone, Laptop, Eraser, ImageOff, Play, RefreshCw, Plus, QrCode, Redo2, SendToBack, Shapes, Square, Trash2, Type, Undo2, Shuffle, X,
  Send, FlipHorizontal2, FlipVertical2, Link2, AlignLeft, AlignCenter, AlignRight, Palette, Scissors,
  Sparkles, Layers2, PenLine, CircleDot, RectangleHorizontal, ChartColumn, ChartLine, Target, Ruler, History, BookmarkPlus,
  AlignHorizontalDistributeCenter, AlignVerticalDistributeCenter, Shrink,
} from 'lucide-react';
import { useApp, useHelperFocus } from '../App.jsx';
import { api } from '../api.js';
import ColorField from '../components/ColorField.jsx';
import FontMenu, { useFamilies } from '../components/FontMenu.jsx';
import BackgroundEraser from '../components/BackgroundEraser.jsx';
import SubjectCutout from '../components/SubjectCutout.jsx';
import IconPicker from '../components/IconPicker.jsx';
import LibraryPicker from '../components/LibraryPicker.jsx';
import Popover, { PopList } from '../components/Popover.jsx';
import { applyBrandAll, applyMap, contrast, norm, shuffleMap } from './shuffle.js';
import { ACCENTS, ARROWS, MORE_BASIC, DEVICE_ASPECT, KINDS, PATTERNS, RESIZE_TARGETS, SHAPES, STROKED, TEXT_STYLES, THICK, shapeIcon, resizeDesign, blankPage, cohesive, loadAssets, onColor, page as newPage, renderPage, shape as newShape, svgColors, text as newText, uid, attendanceChart, givingChart, chart as newChart } from './model.js';
import { alignBoxes, distributeBoxes, snapMove } from './snap.js';
import { ChartFields, Rulers, SaveTemplate, VersionHistory } from './EditorExtras.jsx';
import PhotoEdits from './PhotoEdits.jsx';
import Layers, { label as layerLabel } from './Layers.jsx';
import Toggle from '../components/Toggle.jsx';
import SermonPicker from '../components/SermonPicker.jsx';
import CampaignHeader from '../components/CampaignHeader.jsx';
import { exportDesign } from './exporters.js';
import { BLACK_KEYS, NEXT_KEYS, PREV_KEYS, PresentHere, PresenterConsole, openChannel } from './Presenter.jsx';

const clone = (x) => JSON.parse(JSON.stringify(x));
const isTyping = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

// ---------------------------------------------------------------- page thumbnail
function PageThumb({ doc, pg, width = 132 }) {
  const ref = useRef(null);
  useEffect(() => {
    let live = true;
    const cache = PageThumb.cache;
    const t = setTimeout(async () => {
      await loadAssets(pg, cache);
      if (live && ref.current) renderPage(ref.current, doc, pg, (width * 2) / doc.size.w, cache);
    }, 120);
    return () => { live = false; clearTimeout(t); };
  }, [doc.palette, doc.tint, doc.size, pg, width]);
  return <canvas ref={ref} style={{ width, aspectRatio: `${doc.size.w}/${doc.size.h}` }} />;
}
PageThumb.cache = {};

// ---------------------------------------------------------------- editor
// ---- change a color or font everywhere: every page, every text, shape, outline and background
const sameVal = (a, b) => String(a).replace(/'/g, '').trim().toLowerCase() === String(b).replace(/'/g, '').trim().toLowerCase();
function eachUse(doc, kind, from, fn) {
  const eq = (v) => typeof v === 'string' && sameVal(v, from);
  for (const pg of doc?.pages || []) {
    if (kind === 'font') { for (const it of pg.items) if (it.type === 'text' && eq(it.font)) fn(it, 'font'); continue; }
    for (const it of pg.items) {
      for (const k of ['color', 'fill', 'stroke']) if (eq(it[k])) fn(it, k);
      if (it.type === 'qr' && eq(it.bg)) fn(it, 'bg');
      if (it.type === 'text' && it.fx) for (const v of Object.values(it.fx)) if (v && eq(v.color)) fn(v, 'color');
    }
    if (pg.bg) {
      for (const k of ['color', 'color2', 'from', 'via', 'to']) if (eq(pg.bg[k])) fn(pg.bg, k);
      if (Array.isArray(pg.bg.colors)) pg.bg.colors.forEach((c, i) => { if (eq(c)) fn(pg.bg.colors, i); });
    }
  }
}
function countUses(doc, kind, from) { let n = 0; eachUse(doc, kind, from, () => { n++; }); return n; }
function replaceUses(doc, kind, from, to) { eachUse(doc, kind, from, (o, k) => { o[k] = to; }); }

/** Font pairings that work offline (built into macOS), with the church's brand fonts first. */
const PAIRINGS = (config) => [
  { id: 'brand', label: `Your brand: ${config.brandFonts?.heading || 'Montserrat'} + ${config.brandFonts?.body || 'Montserrat'}`, h: config.brandFonts?.heading || 'Montserrat', b: config.brandFonts?.body || 'Montserrat' },
  { id: 'monograph', label: 'Quiet serif: Bodoni 72 + Avenir Next', h: 'Bodoni 72', b: 'Avenir Next', hw: 400 },
  { id: 'poster', label: 'Supper club: Futura + Hoefler Text', h: 'Futura', b: 'Hoefler Text', hw: 700 },
  { id: 'literary', label: 'Literary: Baskerville + Baskerville', h: 'Baskerville', b: 'Baskerville', hw: 600 },
  { id: 'friendly', label: 'Friendly: Arial Rounded + Avenir Next', h: 'Arial Rounded MT Bold', b: 'Avenir Next', hw: 700 },
  { id: 'slab', label: 'Loud poster: Rockwell + Georgia', h: 'Rockwell', b: 'Georgia', hw: 700 },
  { id: 'editorial', label: 'Editorial: Iowan Old Style + Avenir Next', h: 'Iowan Old Style', b: 'Avenir Next', hw: 600 },
  { id: 'classic', label: 'Classic: Georgia + Avenir Next', h: 'Georgia', b: 'Avenir Next', hw: 700 },
];

export default function DesignEditor({ id, onClose }) {
  const { toast, config, showNext, go, aiWorking } = useApp();
  const families = useFamilies();
  const [doc, setDoc] = useState(null);
  const [pi, setPi] = useState(0);
  const [sel, setSel] = useState(null);
  const [editing, setEditing] = useState(null);
  const [guides, setGuides] = useState([]);
  const [snap, setSnap] = useState(true);
  const [grid, setGrid] = useState(false);
  // Shift-click picks more than one item to line up, space evenly, move or delete together.
  const [picked, setPicked] = useState([]);
  const [rulers, setRulersState] = useState(() => localStorage.getItem('cs-rulers') === '1');
  const setRulers = (on) => { setRulersState(on); localStorage.setItem('cs-rulers', on ? '1' : '0'); };
  const [historyOpen, setHistoryOpen] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [picker, setPicker] = useState(null);
  const [erasing, setErasing] = useState(null); // library path of the picture being cleared
  const [cutting, setCutting] = useState(null); // library path of the picture to cut subjects out of
  const [iconsOpen, setIconsOpen] = useState(false); // the icon and shape search
  const [popping, setPopping] = useState(null); // the photo to make a subject pop from (a shadow or outline behind them)
  const [saved, setSaved] = useState(true);
  // "Change X to Y everywhere?": offered after a color or font change settles, when the old value is used elsewhere.
  // The shape panel: Basic, Accents and Arrows, side by side. Swipe between them or pick a tab.
  const [shapeTab, setShapeTabState] = useState(0);
  const shapeTrack = useRef(null);
  // A tap glides the highlight straight to its tab; the scroll that follows doesn't drag it through the tabs in
  // between. A swipe moves the highlight once the pages settle.
  const tabScroll = useRef({ until: 0, timer: 0 });
  const setShapeTab = (i) => {
    setShapeTabState(i);
    const el = shapeTrack.current; if (!el) return;
    tabScroll.current.until = Date.now() + 700;
    el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' });
  };
  const onShapeScroll = (e) => {
    const el = e.currentTarget; const t = tabScroll.current;
    clearTimeout(t.timer);
    t.timer = setTimeout(() => {
      if (Date.now() < t.until) return;
      const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
      setShapeTabState((cur) => (cur === i ? cur : i));
    }, 90);
  };
  const [swap, setSwap] = useState(null);
  // Shuffle from brand colors: the latest mapping (original color -> new) for one page, offered for every page.
  const [shuf, setShuf] = useState(null);
  const [extend, setExtend] = useState(null); // { id, dir: 'next' | 'prev', fresh: true when it needs a new page, at } // { kind: 'color' | 'font', from, to, count, at }
  const pendingSwap = useRef(null);
  const swapTimer = useRef(null);
  const swapDocRef = useRef(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [presenting, setPresenting] = useState(null);
  const [presentOpen, setPresentOpen] = useState(false);
  const [resizeOpen, setResizeOpen] = useState(false);
  const [sizes, setSizes] = useState([]);
  const [displays, setDisplays] = useState([]);
  const [show, setShow] = useState(null); // live on a second screen: { index, black, doc, display }
  const [consoleOpen, setConsoleOpen] = useState(true);
  const chan = useRef(null);
  const [lines, setLines] = useState(null);
  const [stage, setStage] = useState({ w: 800, h: 600 });
  const past = useRef([]); const future = useRef([]);
  const canvas = useRef(null); const stageRef = useRef(null);
  const cache = useRef({}); const boxes = useRef({});
  const drag = useRef(null);
  const clip = useRef(null);
  const [, force] = useState(0);

  useEffect(() => {
    api.get(`/api/designs/${id}`).then((r) => {
      const d = r.design;
      // Fresh from a template: select its photo spot so adding a photo is the one thing left to do.
      if (d.firstPhoto) {
        delete d.firstPhoto;
        const spot = d.pages[0]?.items.find((x) => x.type === 'shape' && x.frame && !x.photo);
        if (spot) { setSel(spot.id); toast({ text: 'Add your photo to finish. Press Replace with a photo on the right.' }); }
        setSaved(false);
      }
      setDoc(d);
    }).catch((e) => { toast({ kind: 'error', text: e.message }); onClose(); });
  }, [id]);

  // History
  const update = useCallback((fn, { record = true } = {}) => {
    setDoc((d) => {
      if (record) { past.current.push(d); if (past.current.length > 80) past.current.shift(); future.current = []; }
      const next = fn(clone(d));
      syncLinks(d, next);
      return next;
    });
    setSaved(false);
  }, []);
  const undo = () => { const prev = past.current.pop(); if (!prev) return; future.current.push(doc); setDoc(prev); setSaved(false); };
  const redo = () => { const next = future.current.pop(); if (!next) return; past.current.push(doc); setDoc(next); setSaved(false); };

  // Autosave with a small cover image for the home screen.
  useEffect(() => {
    if (!doc || saved) return undefined;
    const t = setTimeout(async () => {
      let thumb = null;
      try {
        const c = document.createElement('canvas');
        await loadAssets(doc.pages[0], cache.current);
        renderPage(c, doc, doc.pages[0], 360 / doc.size.w, cache.current);
        thumb = c.toDataURL('image/jpeg', 0.82);
      } catch { /* no cover */ }
      await api.put(`/api/designs/${doc.id}`, { ...doc, thumb });
      setSaved(true);
    }, 700);
    return () => clearTimeout(t);
  }, [doc, saved]);

  // Stage size → canvas display size.
  useLayoutEffect(() => {
    if (!stageRef.current) return undefined;
    const ro = new ResizeObserver(([e]) => setStage({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(stageRef.current);
    return () => ro.disconnect();
  }, [doc == null]);

  const pg = doc?.pages[Math.min(pi, (doc?.pages.length || 1) - 1)];
  const fit = doc ? Math.min((stage.w - 56) / doc.size.w, (stage.h - 56) / doc.size.h) : 1;
  const dispW = doc ? Math.max(120, doc.size.w * fit) : 0; const dispH = doc ? Math.max(120, doc.size.h * fit) : 0;

  // Draw the current page.
  useEffect(() => {
    if (!doc || !pg) return undefined;
    let live = true;
    (async () => {
      await loadAssets(pg, cache.current);
      await document.fonts.ready;
      if (!live || !canvas.current) return;
      boxes.current = renderPage(canvas.current, doc, pg, (dispW / doc.size.w) * (window.devicePixelRatio || 1), cache.current, { skip: editing });
      force((n) => n + 1);
    })();
    return () => { live = false; };
  }, [doc, pg, dispW, editing]);

  // Lines from recent sermons, for quick text.
  useEffect(() => {
    api.get('/api/projects').then(async ({ projects }) => {
      const ready = projects.filter((p) => p.status === 'transcribed').slice(0, 3);
      const out = [];
      for (const p of ready) {
        const o = await api.get(`/api/outline/${p.id}`).then((r) => r.outline).catch(() => null);
        if (o) out.push({ sermon: p.title, lines: [...o.quotes, ...o.points.map((x) => x.heading), ...o.refs] });
      }
      setLines(out);
    }).catch(() => setLines([]));
  }, []);

  const item = pg?.items.find((x) => x.id === sel) || null;
  useEffect(() => { if (!sel) setPicked([]); }, [sel]);
  const group = picked.length > 1 ? picked.filter((gid) => pg?.items.some((x) => x.id === gid)) : [];
  /** Move several items by the same amount. */
  const moveItems = (ids, dx, dy, opts) => update((d) => { for (const it of d.pages[pi].items) if (ids.includes(it.id)) { it.x = +(it.x + dx).toFixed(4); it.y = +(it.y + dy).toFixed(4); } return d; }, opts);
  const applyMoves = (ids, moves) => update((d) => { ids.forEach((gid, i) => { const it = d.pages[pi].items.find((x) => x.id === gid); if (it) { it.x = +(it.x + moves[i].dx).toFixed(4); it.y = +(it.y + moves[i].dy).toFixed(4); } }); return d; });
  const groupBoxes = () => group.map((gid) => boxes.current[gid]).filter(Boolean);
  const alignGroup = (where) => { const bx = groupBoxes(); if (bx.length === group.length) applyMoves(group, alignBoxes(bx, where)); };
  const distributeGroup = (axis) => { const bx = groupBoxes(); if (bx.length === group.length && bx.length > 2) applyMoves(group, distributeBoxes(bx, axis)); };
  swapDocRef.current = doc;
  /** Note a color or font change. A drag of the color picker is one change: from where it started to where it ends. */
  function noteChange(kind, from, to) {
    if (!from || !to || sameVal(from, to)) return;
    const p = pendingSwap.current;
    if (p && p.kind === kind && sameVal(p.to, from)) p.to = to; else pendingSwap.current = { kind, from, to };
    clearTimeout(swapTimer.current);
    swapTimer.current = setTimeout(() => {
      const q = pendingSwap.current; pendingSwap.current = null;
      if (!q || sameVal(q.from, q.to)) return;
      const count = countUses(swapDocRef.current, q.kind, q.from);
      if (count > 0) setSwap({ ...q, count, at: Date.now() });
    }, 700);
  }
  const shuffleColors = () => {
    const brand = config.brandColors || [];
    if (brand.length < 2) { toast({ text: 'Add at least two brand colors in Brand library to shuffle from.', action: { label: 'Brand library', run: () => go({ name: 'assets' }) } }); return; }
    const idx = Math.min(pi, doc.pages.length - 1);
    // Shuffling again on the same page keeps one mapping from the colors it started with.
    const origin = {};
    if (shuf && shuf.pi === idx) for (const [o, n] of Object.entries(shuf.map)) origin[n] = o;
    const map = shuffleMap(doc.pages[idx], brand, origin);
    // A mesh background is drawn from the design colors, so those shuffle too (for every mesh page at once).
    const meshy = doc.pages[idx].bg?.type === 'mesh';
    const changes = Object.entries(map).some(([o, n]) => o !== n);
    if (!changes && !meshy) { toast({ text: 'This page has no colors to shuffle yet.' }); return; }
    update((d) => {
      applyMap(d.pages[idx], map, origin);
      if (meshy) {
        const pal = [...new Set(brand)].map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
        d.palette = Array.from({ length: Math.max(5, d.palette?.length || 5) }, (_, i) => pal[i % pal.length]);
      }
      return d;
    });
    setSwap(null);
    setShuf({ map, pi: idx, at: Date.now() });
  };
  // One click: brand colors on every background, shape, text and QR code, and the brand fonts on all text.
  const applyBrand = () => {
    const brand = config.brandColors || []; const f = config.brandFonts || {};
    if (!brand.length && !f.heading) { toast({ text: 'Add your colors and fonts in Brand library first.', action: { label: 'Brand library', run: () => go({ name: 'assets' }) } }); return; }
    update((d) => {
      if (brand.length) {
        applyBrandAll(d.pages, brand);
        d.palette = [...brand].slice(0, 5); while (d.palette.length < 5) d.palette.push(brand[d.palette.length % brand.length]);
      }
      if (f.heading || f.body) for (const pg2 of d.pages) for (const it of pg2.items) {
        if (it.type !== 'text') continue;
        it.font = it.size >= d.size.w * 0.05 ? (f.heading || f.body) : (f.body || f.heading);
      }
      return d;
    });
    setSwap(null); setShuf(null);
    toast({ text: 'Your brand colors and fonts are on every page. Undo puts them back.' });
  };
  const shuffleAll = () => {
    const sh = shuf; if (!sh) return;
    update((d) => { d.pages.forEach((p2, i) => { if (i !== sh.pi) applyMap(p2, sh.map); }); return d; });
    setShuf(null);
    toast({ text: `New colors on all ${doc.pages.length} pages. Undo puts them back.` });
  };
  const changeEverywhere = (sw) => {
    update((d) => { replaceUses(d, sw.kind, sw.from, sw.to); return d; });
    setSwap(null);
    toast({ text: `Changed in ${sw.count} more place${sw.count === 1 ? '' : 's'}. Undo puts them back.` });
  };
  // One pick restyles the whole design: big text gets the heading font, smaller text the body font.
  const applyPairing = (pr) => {
    update((d) => {
      for (const pg2 of d.pages) for (const it of pg2.items) {
        if (it.type !== 'text') continue;
        const heading = it.size >= d.size.w * 0.05;
        it.font = heading ? pr.h : pr.b;
        if (heading && pr.hw) it.weight = pr.hw;
      }
      return d;
    });
    toast({ text: `Fonts set to ${pr.label}. Undo puts them back.` });
  };
  const opacityField = item ? <label className="field">Opacity · {Math.round((item.opacity ?? 1) * 100)}%<input type="range" min="0.05" max="1" step="0.05" value={item.opacity ?? 1} onChange={(e) => setItem({ opacity: Number(e.target.value) }, { record: false })} /></label> : null;
  const setItem = (p, opts) => {
    if (item) {
      for (const k of ['color', 'fill', 'stroke']) if (k in p && typeof item[k] === 'string' && typeof p[k] === 'string') noteChange('color', item[k], p[k]);
      if ('font' in p && item.font) noteChange('font', item.font, p.font);
    }
    update((d) => { const it = d.pages[pi].items.find((x) => x.id === sel); Object.assign(it, p); return d; }, opts);
  };
  // The helper chat sees this design and what's selected. A picked headline replaces the selected text;
  // a picked photo fills the selected photo spot or picture, or is added to the page.
  useHelperFocus(id ? { kind: 'design', id, selected: item ? { label: layerLabel(item), text: item.type === 'text' ? item.text : undefined, rel: item.type === 'image' ? item.rel : item.photo || undefined } : undefined } : null, (field, value) => {
    if (field === 'text') {
      if (item?.type !== 'text') return 'Click the text you want to replace, then press Use.';
      setItem({ text: value });
      return true;
    }
    if (field === 'image') {
      if (item?.type === 'image') setItem({ rel: value });
      else if (item?.type === 'shape' && (item.frame || item.photo)) setItem({ photo: value });
      else addItem({ id: uid(), type: 'image', rel: value, x: 0.5, y: 0.5, w: 0.5, opacity: 1 });
      return true;
    }
    return false;
  });
  const setPage = (p, opts) => {
    if (p.bg && pg?.bg) for (const k of ['color', 'color2', 'from', 'to']) if (typeof pg.bg[k] === 'string' && typeof p.bg[k] === 'string') noteChange('color', pg.bg[k], p.bg[k]);
    update((d) => { Object.assign(d.pages[pi], p); return d; }, opts);
  };
  const addItem = (it) => { update((d) => { d.pages[pi].items.push(it); return d; }); setSel(it.id); };
  const removeItem = () => { if (!sel) return; const gone = group.length ? group : [sel]; update((d) => { d.pages[pi].items = d.pages[pi].items.filter((x) => !gone.includes(x.id)); return d; }); setSel(null); };
  const duplicateItem = () => { if (!item) return; const c = { ...clone(item), id: uid(), x: Math.min(0.95, item.x + 0.03), y: Math.min(0.95, item.y + 0.03) }; addItem(c); };
  const reorder = (dir) => update((d) => {
    const list = d.pages[pi].items; const k = list.findIndex((x) => x.id === sel); if (k < 0) return d;
    const [it] = list.splice(k, 1); list.splice(dir === 'front' ? list.length : dir === 'back' ? 0 : Math.max(0, Math.min(list.length, k + dir)), 0, it); return d;
  });
  const alignTo = (where) => {
    const b = boxes.current[sel]; if (!b || !item) return;
    const w = b.x1 - b.x0; const h = b.y1 - b.y0;
    const p = { left: { x: w / 2 }, hcenter: { x: 0.5 }, right: { x: 1 - w / 2 }, top: { y: h / 2 }, vcenter: { y: 0.5 }, bottom: { y: 1 - h / 2 } }[where];
    setItem(p);
  };

  // Pages
  const addPage = () => { update((d) => { d.pages.splice(pi + 1, 0, blankPage(d.kind)); return d; }); setPi(pi + 1); setSel(null); };
  const dupPage = (k = pi) => { update((d) => { const c = clone(d.pages[k]); c.id = uid(); c.items.forEach((x) => { x.id = uid(); delete x.link; }); d.pages.splice(k + 1, 0, c); return d; }); setPi(k + 1); };
  const delPage = (k = pi) => { if (doc.pages.length < 2) return; update((d) => { d.pages.splice(k, 1); return d; }); setPi(Math.max(0, Math.min(k, doc.pages.length - 2))); setSel(null); };
  const movePage = (k, dir) => { const t = k + dir; if (t < 0 || t >= doc.pages.length) return; update((d) => { const [x] = d.pages.splice(k, 1); d.pages.splice(t, 0, x); return d; }); setPi(t); };

  // Pointer: select, drag with snapping, resize.
  const frac = (e) => { const r = canvas.current.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const hit = (p) => { for (const it of [...pg.items].reverse()) { const b = boxes.current[it.id]; if (b && p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1) return it; } return null; };
  const onDown = (e) => {
    if (e.button !== 0) return;
    const p = frac(e); const it = hit(p);
    setEditing(null);
    if (!it) { setSel(null); return; }
    if (e.shiftKey) {
      const cur = group.length ? group : sel ? [sel] : [];
      const next = cur.includes(it.id) ? cur.filter((x) => x !== it.id) : [...cur, it.id];
      setPicked(next.length > 1 ? next : []);
      setSel(next.length ? (next.includes(it.id) ? it.id : next[next.length - 1]) : null);
      return;
    }
    if (group.includes(it.id)) {
      setSel(it.id);
      const bx = groupBoxes();
      drag.current = { pending: doc, mode: 'group', ids: group, start: p, origs: group.map((gid) => { const x = pg.items.find((i) => i.id === gid); return { x: x.x, y: x.y }; }),
        box: { x0: Math.min(...bx.map((q) => q.x0)), x1: Math.max(...bx.map((q) => q.x1)), y0: Math.min(...bx.map((q) => q.y0)), y1: Math.max(...bx.map((q) => q.y1)) } };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    setPicked([]);
    setSel(it.id);
    drag.current = { pending: doc, mode: 'move', id: it.id, start: p, orig: { ...it }, box: { ...boxes.current[it.id] } };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const startResize = (e, mode) => {
    e.stopPropagation();
    past.current.push(doc); future.current = [];
    drag.current = { mode, id: item.id, start: frac(e), orig: { ...item }, box: { ...boxes.current[item.id] } };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e) => {
    const d = drag.current; if (!d) return;
    if (d.pending) { past.current.push(d.pending); future.current = []; d.pending = null; }
    const p = frac(e);
    const { orig, box } = d;
    const th = 7 / dispW; const thy = 7 / dispH;
    if (d.mode === 'move' || d.mode === 'group') {
      let dx = p.x - d.start.x; let dy = p.y - d.start.y;
      if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0; }
      const moved = { x0: box.x0 + dx, x1: box.x1 + dx, y0: box.y0 + dy, y1: box.y1 + dy };
      const mine = d.mode === 'group' ? d.ids : [d.id];
      const others = pg.items.filter((x) => !mine.includes(x.id)).map((x) => boxes.current[x.id]).filter(Boolean);
      const lines = rulers ? doc.guides : null;
      const s = snap || grid || lines ? snapMove(moved, others, { thresholdX: th, thresholdY: thy, grid: grid ? 1 / 12 : 0, aspect: doc.size.w / doc.size.h, items: snap, lines }) : { dx: 0, dy: 0, guides: [] };
      if (e.altKey) { s.dx = 0; s.dy = 0; s.guides = []; }
      setGuides(s.guides);
      if (d.mode === 'group') {
        update((dd) => { d.ids.forEach((gid, i) => { const it = dd.pages[pi].items.find((x) => x.id === gid); if (it) { it.x = +(d.origs[i].x + dx + s.dx).toFixed(4); it.y = +(d.origs[i].y + dy + s.dy).toFixed(4); } }); return dd; }, { record: false });
      } else update((dd) => { const it = dd.pages[pi].items.find((x) => x.id === d.id); it.x = +(orig.x + dx + s.dx).toFixed(4); it.y = +(orig.y + dy + s.dy).toFixed(4); return dd; }, { record: false });
      return;
    }
    const x0 = box.x0; const y0 = box.y0;
    update((dd) => {
      const it = dd.pages[pi].items.find((x) => x.id === d.id);
      if (d.mode === 'e') {
        const w = Math.max(0.03, p.x - x0); it.w = +w.toFixed(4); it.x = +(x0 + w / 2).toFixed(4);
      } else if (d.mode === 'w') {
        const x1 = box.x1; const w = Math.max(0.03, x1 - p.x); it.w = +w.toFixed(4); it.x = +(x1 - w / 2).toFixed(4);
      } else if (d.mode === 's' && (it.type === 'shape' || it.type === 'chart')) {
        const h = Math.max(0.003, p.y - y0); it.h = +h.toFixed(4); it.y = +(y0 + h / 2).toFixed(4);
      } else if (d.mode === 's' && it.type === 'text' && it.fitH > 0) {
        const h = Math.max(0.02, p.y - y0); it.fitH = +h.toFixed(4); it.y = +(y0 + h / 2).toFixed(4);
      } else if (d.mode === 'se') {
        if (it.type === 'shape' && DEVICE_ASPECT[it.shape]) {
          const w = Math.max(0.05, p.x - x0); const h = (w * doc.size.w) / doc.size.h / DEVICE_ASPECT[it.shape];
          it.w = +w.toFixed(4); it.h = +h.toFixed(4); it.x = +(x0 + w / 2).toFixed(4); it.y = +(y0 + h / 2).toFixed(4);
        } else if (it.type === 'shape' || it.type === 'chart') {
          const w = Math.max(0.01, p.x - x0); const h = Math.max(0.003, p.y - y0);
          it.w = +w.toFixed(4); it.h = +h.toFixed(4); it.x = +(x0 + w / 2).toFixed(4); it.y = +(y0 + h / 2).toFixed(4);
        } else if (it.type === 'text' && it.fitH > 0) {
          // A fitted text's box is sized freely; the text shrinks to fit it, up to the size that's set.
          const w = Math.max(0.03, p.x - x0); const h = Math.max(0.02, p.y - y0);
          it.w = +w.toFixed(4); it.fitH = +h.toFixed(4); it.x = +(x0 + w / 2).toFixed(4); it.y = +(y0 + h / 2).toFixed(4);
        } else {
          const f = Math.max(0.1, (p.x - x0) / (box.x1 - x0));
          it.w = +(orig.w * f).toFixed(4); it.x = +(x0 + it.w / 2).toFixed(4);
          const h = (box.y1 - box.y0) * f; it.y = +(y0 + h / 2).toFixed(4);
          if (it.type === 'text') it.size = Math.max(8, Math.round(orig.size * f));
        }
      }
      return dd;
    }, { record: false });
  };
  const onUp = () => { const d = drag.current; drag.current = null; setGuides([]); if (d && !d.pending) offerExtend(d.id); };
  // A shape or picture hanging off the page's edge can carry on onto the next page, linked so it lines up.
  function offerExtend(itemId) {
    const it = pg?.items.find((x) => x.id === itemId); const box = boxes.current[itemId];
    if (!it || !box || (it.type !== 'shape' && it.type !== 'image') || it.erase) return;
    const linkedOn = (k) => it.link && doc.pages[k]?.items.some((x) => x.link === it.link);
    if (box.x1 > 1.01 && !linkedOn(pi + 1)) setExtend({ id: itemId, dir: 'next', fresh: pi === doc.pages.length - 1, at: Date.now() });
    else if (box.x0 < -0.01 && pi > 0 && !linkedOn(pi - 1)) setExtend({ id: itemId, dir: 'prev', fresh: false, at: Date.now() });
  }
  const extendItem = (ex) => {
    update((d) => {
      const src = d.pages[pi].items.find((x) => x.id === ex.id); if (!src) return d;
      src.link = src.link || uid();
      let t = ex.dir === 'next' ? pi + 1 : pi - 1;
      if (t >= d.pages.length) { const np = blankPage(d.kind); np.bg = clone(d.pages[pi].bg); d.pages.push(np); t = d.pages.length - 1; }
      d.pages[t].items.push({ ...clone(src), id: uid(), x: +(src.x + (ex.dir === 'next' ? -1 : 1)).toFixed(4) });
      return d;
    });
    setExtend(null);
    toast({ text: 'Linked across both pages. Move or change either one and they stay lined up. Right-click its layer to unlink.' });
  };
  const unlinkItem = (itemId) => update((d) => {
    const it = d.pages[pi].items.find((x) => x.id === itemId); if (!it?.link) return d;
    const group = it.link; delete it.link;
    const rest = d.pages.flatMap((p2) => p2.items.filter((x) => x.link === group));
    if (rest.length === 1) delete rest[0].link; // a link of one is no link
    return d;
  });

  // Keyboard
  useEffect(() => {
    const key = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      // Bold and italic for the selected text box, also while typing in it (a text box has one style throughout).
      if (mod && !e.shiftKey && !e.altKey && ['b', 'i'].includes(e.key.toLowerCase()) && item?.type === 'text' && presenting == null) {
        e.preventDefault();
        if (e.key.toLowerCase() === 'b') setItem({ weight: (item.weight || 600) >= 700 ? 500 : 700 });
        else setItem({ italic: !item.italic });
        return;
      }
      if (presenting != null || (show && consoleOpen) || isTyping(document.activeElement) || editing) return;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateItem(); return; }
      if (mod && e.key.toLowerCase() === 'c' && item) { clip.current = clone(item); return; }
      if (mod && e.key.toLowerCase() === 'v' && clip.current) { e.preventDefault(); addItem({ ...clone(clip.current), id: uid(), x: clip.current.x + 0.02, y: clip.current.y + 0.02 }); return; }
      if (!item) return;
      if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); removeItem(); }
      if (e.key === 'Escape') setSel(null);
      if (e.key === 'Enter' && item.type === 'text') { e.preventDefault(); setEditing(item.id); }
      const step = (e.shiftKey ? 10 : 1);
      const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (mv) { e.preventDefault(); if (group.length) moveItems(group, mv[0] / doc.size.w, mv[1] / doc.size.h); else setItem({ x: +(item.x + mv[0] / doc.size.w).toFixed(4), y: +(item.y + mv[1] / doc.size.h).toFixed(4) }); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // ---- second-screen show
  const showRef = useRef(show); showRef.current = show;
  const docRef = useRef(doc); docRef.current = doc;
  const sendState = (st) => chan.current?.post({ type: 'state', doc: st.doc, index: st.index, black: st.black });
  const goLive = (index, opts = {}) => setShow((st) => {
    if (!st) return st;
    const d = docRef.current;
    const next = { ...st, index: Math.max(0, Math.min(d.pages.length - 1, index)), black: opts.black ?? false, doc: d };
    sendState(next);
    return next;
  });
  const endShow = () => {
    chan.current?.post({ type: 'end' });
    window.desktop?.presentClose?.();
    chan.current?.close(); chan.current = null;
    setShow(null);
  };
  const startShow = async (display) => {
    setPresentOpen(false);
    chan.current?.close();
    chan.current = openChannel((m) => {
      const st = showRef.current;
      if (!st) return;
      if (m.type === 'hello') sendState(st);
      if (m.type === 'bye') endShow();
      if (m.type === 'key') {
        if (NEXT_KEYS.includes(m.key)) goLive(st.index + 1);
        else if (PREV_KEYS.includes(m.key)) goLive(st.index - 1);
        else if (BLACK_KEYS.includes(m.key)) goLive(st.index, { black: !st.black });
      }
    });
    const st = { index: pi, black: false, doc, display: display?.label || null };
    setShow(st);
    setConsoleOpen(true);
    if (window.desktop?.presentOpen) {
      const r = await window.desktop.presentOpen({ displayId: display?.id ?? null });
      if (!r?.ok) { toast({ kind: 'error', text: r?.error || 'Could not open the audience screen.' }); endShow(); }
    } else {
      window.open('/#present-out', 'church-studio-present', 'width=960,height=540');
    }
  };
  const openPresentMenu = async () => {
    setPresentOpen(!presentOpen);
    if (window.desktop?.displays) setDisplays(await window.desktop.displays().catch(() => []));
  };
  useEffect(() => () => { if (chan.current) { chan.current.post({ type: 'end' }); window.desktop?.presentClose?.(); chan.current.close(); } }, []);
  // Clicker and keys while live. In the console every key works; while editing, only Page Up and Page Down.
  useEffect(() => {
    if (!show) return undefined;
    const key = (e) => {
      const st = showRef.current;
      if (!consoleOpen) {
        if (e.key === 'PageDown') { e.preventDefault(); goLive(st.index + 1); }
        if (e.key === 'PageUp') { e.preventDefault(); goLive(st.index - 1); }
        return;
      }
      if (isTyping(document.activeElement)) return;
      if (NEXT_KEYS.includes(e.key)) { e.preventDefault(); goLive(st.index + 1); }
      else if (PREV_KEYS.includes(e.key)) { e.preventDefault(); goLive(st.index - 1); }
      else if (BLACK_KEYS.includes(e.key)) goLive(st.index, { black: !st.black });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [show != null, consoleOpen]);
  const livePending = show && doc && JSON.stringify([doc.pages[show.index], doc.palette, doc.tint]) !== JSON.stringify([show.doc.pages[show.index], show.doc.palette, show.doc.tint]);

  // A small cover picture of the first page.
  const coverImage = async () => {
    try { const c = document.createElement('canvas'); await loadAssets(doc.pages[0], cache.current); renderPage(c, doc, doc.pages[0], 360 / doc.size.w, cache.current); return c.toDataURL('image/jpeg', 0.82); } catch { return null; }
  };
  // Bring back an earlier version. How it is now is kept as a version first, and Undo also puts it back.
  const restoreVersion = async (v) => {
    try {
      const { design } = await api.get(`/api/designs/${doc.id}/versions/${encodeURIComponent(v)}`);
      await api.post(`/api/designs/${doc.id}/versions`, { design: { ...doc, thumb: await coverImage() }, name: 'Before restoring' });
      update(() => ({ ...design, id: doc.id, name: doc.name }));
      setSel(null); setPi(0); setHistoryOpen(false);
      toast({ text: 'Earlier version restored. Undo puts it back.' });
    } catch (e) { toast({ kind: 'error', text: e.message }); }
  };
  const runExport = async (format) => {
    setExportOpen(false);
    setBusy('Exporting…');
    try {
      const r = await exportDesign(doc, format, { pageIndex: pi, onProgress: (i, n) => setBusy(n > 1 ? `Exporting page ${i + 1} of ${n}…` : 'Exporting…') });
      showNext({ kind: 'design', title: doc.name, rel: r.rel, thumb: null });
      toast({ celebrate: true, text: r.count ? `Saved ${r.count} pages to Graphics in your brand library.` : 'Saved to Graphics in your brand library.', action: { label: 'Show', run: () => api.post('/api/library/reveal', { rel: r.rel }) } });
    } catch (e) { toast({ kind: 'error', text: e.message }); }
    setBusy(null);
  };

  if (!doc) return <div className="page"><div className="skeleton" style={{ height: '70vh' }} /></div>;
  const colors = cohesive(doc.palette, doc.tint?.color || '#FF9A62', doc.tint?.amount || 0);
  // Every color picker offers the design's colors and the church's brand colors.
  const swatches = [...new Set([...colors, ...(config.brandColors || [])].map((c) => String(c).toUpperCase()))];
  const brand = config.brandFonts || { heading: 'Montserrat', body: 'Montserrat' };
  const b = sel ? boxes.current[sel] : null;
  const multi = KINDS[doc.kind]?.multi || doc.pages.length > 1;
  const fill = colors[0];

  return (
    <div className="dz">
      {/* top bar */}
      <div className="dz-top glass">
        <button className="btn ghost sm" onClick={onClose}><ArrowLeft size={15} />Designs</button>
        <input className="dz-name" value={doc.name} onChange={(e) => update((d) => { d.name = e.target.value; return d; }, { record: false })} aria-label="Design name" />
        <span className="chip">{KINDS[doc.kind]?.label || 'Design'} · {doc.size.w}×{doc.size.h}</span>
        <span className="muted small">{saved ? <><Check size={12} /> Saved</> : 'Saving…'}</span>
        <div className="grow" />
        <div className="rt-group">
          <button className="rt-btn" title="Undo (⌘Z)" aria-label="Undo" disabled={!past.current.length} onClick={undo}><Undo2 size={16} /></button>
          <button className="rt-btn" title="Redo (⇧⌘Z)" aria-label="Redo" disabled={!future.current.length} onClick={redo}><Redo2 size={16} /></button>
          <span className="rt-sep" />
          <button className={`rt-btn ${snap ? 'on' : ''}`} title="Snap to page center, edges and other items (hold Option to skip)" aria-label="Smart guides" aria-pressed={snap} onClick={() => setSnap(!snap)}><Magnet size={16} /></button>
          <button className={`rt-btn ${grid ? 'on' : ''}`} title="Show and snap to a grid" aria-label="Grid" aria-pressed={grid} onClick={() => setGrid(!grid)}><Grid3x3 size={16} /></button>
          <button className={`rt-btn ${rulers ? 'on' : ''}`} title="Rulers and guides. Drag from a ruler to add a guide." aria-label="Rulers" aria-pressed={rulers} onClick={() => setRulers(!rulers)}><Ruler size={16} /></button>
          <span className="rt-sep" />
          <span style={{ position: 'relative' }}>
            <button className="rt-btn" data-pop-trigger title="Version history" aria-label="Version history" onClick={() => setHistoryOpen(!historyOpen)}><History size={16} /></button>
            <Popover open={historyOpen} onClose={() => setHistoryOpen(false)} align="right" width={340}>
              {historyOpen && <VersionHistory doc={doc} onRestore={restoreVersion} />}
            </Popover>
          </span>
          <span style={{ position: 'relative' }}>
            <button className="rt-btn" data-pop-trigger title="Save as a template" aria-label="Save as a template" onClick={() => setTplOpen(!tplOpen)}><BookmarkPlus size={16} /></button>
            <Popover open={tplOpen} onClose={() => setTplOpen(false)} align="right" width={280}>
              {tplOpen && <SaveTemplate doc={doc} thumb={coverImage} onDone={(n) => { setTplOpen(false); toast({ text: `Saved “${n}” to My templates.` }); }} />}
            </Popover>
          </span>
        </div>
        <div style={{ position: 'relative' }}>
          <button className="btn sm" data-pop-trigger onClick={() => setResizeOpen(!resizeOpen)}><Scaling size={14} />Resize</button>
          <Popover open={resizeOpen} onClose={() => setResizeOpen(false)} align="right" width={270}>
            <div className="stack" style={{ gap: 6, padding: 6 }}>
              <strong className="small">Make copies in other sizes</strong>
              {RESIZE_TARGETS.filter((t) => !(t[2] === doc.size.w && t[3] === doc.size.h)).map((t) => (
                <label key={t[0]} className="row small" style={{ gap: 8 }}>
                  <input type="checkbox" checked={sizes.includes(t[0])} onChange={(e) => setSizes(e.target.checked ? [...sizes, t[0]] : sizes.filter((x) => x !== t[0]))} />
                  <span className="grow">{t[1]}</span><span className="muted num">{t[2]}×{t[3]}</span>
                </label>
              ))}
              <button className="btn primary sm" disabled={!sizes.length} onClick={async () => {
                const made = [];
                for (const key of sizes) {
                  const copy = resizeDesign(doc, RESIZE_TARGETS.find((t) => t[0] === key));
                  await api.put(`/api/designs/${copy.id}`, copy);
                  made.push(copy);
                }
                setResizeOpen(false); setSizes([]);
                toast({ celebrate: true, text: `Made ${made.length} new size${made.length > 1 ? 's' : ''}. Find them with your designs.`, action: { label: 'Back to designs', run: onClose } });
              }}>Make {sizes.length || ''} cop{sizes.length === 1 ? 'y' : 'ies'}</button>
              <span className="hint">The layout carries over. Check each one and nudge anything that needs it.</span>
            </div>
          </Popover>
        </div>
        {show ? (
          <div className="row" style={{ gap: 6 }}>
            <span className="pc-live sm"><span className="status-dot" aria-hidden="true" />Live · {show.index + 1}</span>
            {livePending && <button className="btn sm" onClick={() => goLive(show.index, { black: show.black })}><RefreshCw size={13} />Update screen</button>}
            <button className="btn sm" onClick={() => setConsoleOpen(true)}><MonitorUp size={14} />Console</button>
          </div>
        ) : (
          <div style={{ position: 'relative' }}>
            <button className="btn sm" data-pop-trigger onClick={openPresentMenu}><Play size={14} />Present<ChevronDown size={13} /></button>
            <Popover open={presentOpen} onClose={() => setPresentOpen(false)} align="right" width={280}>
              <PopList onPick={(v) => { if (v === 'here') { setPresentOpen(false); setPresenting(pi); } else startShow(v === 'window' ? null : displays.find((x) => String(x.id) === v)); }} items={[
                { label: 'On this screen', value: 'here', hint: 'Full screen. Esc to stop.' },
                ...displays.filter((x) => !x.primary).map((x) => ({ label: `To ${x.label}`, value: String(x.id), hint: 'Audience sees the slides. You get notes and the next slide.' })),
                ...(displays.filter((x) => !x.primary).length ? [] : [{ label: 'To a second screen', value: 'window', hint: window.desktop?.isDesktop ? 'No second screen found. Opens a window you can drag to a projector.' : 'Opens a window you can drag to a projector.' }]),
              ]} />
            </Popover>
          </div>
        )}
        {doc.kind !== 'presentation' && doc.kind !== 'notes' && (
          <button className="btn sm" title="Plan a post with this design" onClick={async () => {
            let thumb = null;
            try { const c = document.createElement('canvas'); await loadAssets(doc.pages[0], cache.current); renderPage(c, doc, doc.pages[0], 360 / doc.size.w, cache.current); thumb = c.toDataURL('image/jpeg', 0.82); } catch { /* no cover */ }
            await api.put(`/api/designs/${doc.id}`, { ...doc, thumb });
            go({ name: 'social', compose: { design: { id: doc.id, name: doc.name, thumb, size: doc.size } } });
          }}><Send size={14} />Plan a post</button>
        )}
        <div style={{ position: 'relative' }}>
          <button className="btn primary sm" data-pop-trigger disabled={Boolean(busy)} onClick={() => setExportOpen(!exportOpen)}><Download size={14} />{busy || 'Export'}<ChevronDown size={14} /></button>
          <Popover open={exportOpen} onClose={() => setExportOpen(false)} align="right" width={250}>
            <PopList onPick={runExport} items={[
              { label: doc.pages.length > 1 ? 'PNG, this page' : 'PNG image', value: 'png-one', hint: 'Best for posting' },
              ...(doc.pages.length > 1 ? [{ label: `PNG, all ${doc.pages.length} pages`, value: 'png-all', hint: 'A folder of images, in order' }] : []),
              { label: 'PDF', value: 'pdf', hint: 'For sharing and printing at home' },
              { label: 'Print shop PDF', value: 'pdf-print', hint: `300 dpi with bleed and crop marks · ${(doc.size.w / 150).toFixed(1)} x ${(doc.size.h / 150).toFixed(1)} in` },
              { label: 'PowerPoint (.pptx)', value: 'pptx', hint: 'Opens in PowerPoint, Keynote and ProPresenter' },
            ]} />
          </Popover>
        </div>
      </div>

      <div className="dz-body">
        {/* add panel */}
        <aside className="dz-side glass stack">
          <span className="eyebrow">Add</span>
          <button className="dz-add-text h" style={{ fontFamily: `'${brand.heading}'` }} onClick={() => addItem(newText({ text: 'Add a heading', font: brand.heading, size: Math.round(doc.size.w * 0.07), weight: 800, color: onColor(fill), y: 0.4 }))}>Add a heading</button>
          <button className="dz-add-text s" style={{ fontFamily: `'${brand.heading}'` }} onClick={() => addItem(newText({ text: 'Add a subheading', font: brand.heading, size: Math.round(doc.size.w * 0.04), weight: 700, color: onColor(fill), y: 0.55 }))}>Add a subheading</button>
          <button className="dz-add-text b" style={{ fontFamily: `'${brand.body}'` }} onClick={() => addItem(newText({ text: 'Add a little body text', font: brand.body, size: Math.round(doc.size.w * 0.028), weight: 500, lh: 1.35, color: onColor(fill), y: 0.65 }))}>Add a little body text</button>
          {lines?.length > 0 && (
            <LinePicker lines={lines} onPick={(t) => addItem(newText({ text: /:\d/.test(t) && t.length < 30 ? t : `“${t.replace(/^“|”$/g, '')}”`, font: brand.heading, size: Math.round(doc.size.w * 0.05), weight: 700, w: 0.8, lh: 1.2, color: onColor(fill) }))} />
          )}
          <hr className="hairline" />
          <ShapeTabs onTab={setShapeTab} tab={shapeTab} />
          <div className="dz-shape-track" ref={shapeTrack} onScroll={onShapeScroll}>
          <div className="dz-shapes">
            <button aria-label="Square" title="Square" onClick={() => addItem(newShape({ w: 0.3, h: 0.3 * (doc.size.w / doc.size.h), fill: colors[1] }))}><Square size={22} /></button>
            <button aria-label="Rounded box" title="Rounded box" onClick={() => addItem(newShape({ w: 0.5, h: 0.12, radius: 40, fill: '#FFFFFF', opacity: 0.85 }))}><span className="dz-rounded" /></button>
            <button aria-label="Circle" title="Circle" onClick={() => addItem(newShape({ shape: 'ellipse', w: 0.25, h: 0.25 * (doc.size.w / doc.size.h), fill: colors[4] || colors[1] }))}><Circle size={22} /></button>
            <button aria-label="Hexagon" title="Hexagon" onClick={() => addItem(newShape({ shape: 'hexagon', w: 0.3, h: 0.26 * (doc.size.w / doc.size.h), fill: colors[0] }))}><Hexagon size={22} /></button>
            <button aria-label="Arch" title="Arch" onClick={() => addItem(newShape({ shape: 'arch', w: 0.3, h: 0.42 * (doc.size.w / doc.size.h), fill: colors[4] || colors[1] }))}><span className="dz-arch" /></button>
            <button aria-label="Blob" title="Blob" onClick={() => addItem(newShape({ shape: 'blob', w: 0.34, h: 0.3 * (doc.size.w / doc.size.h), fill: colors[1] }))}><span className="dz-blob" /></button>
            <button aria-label="Badge" title="Badge" onClick={() => addItem(newShape({ shape: 'scallop', w: 0.2, h: 0.2 * (doc.size.w / doc.size.h), fill: colors[1] }))}><span className="dz-ico">✿</span></button>
            <button aria-label="Starburst" title="Starburst" onClick={() => addItem(newShape({ shape: 'burst', w: 0.16, h: 0.16 * (doc.size.w / doc.size.h), fill: colors[1] }))}><span className="dz-ico">✺</span></button>
            <button aria-label="Window card" title="Window card" onClick={() => addItem(newShape({ shape: 'window', w: 0.56, h: 0.3 * (doc.size.w / doc.size.h), fill: '#FFFFFF' }))}><span className="dz-ico">▭</span></button>
            <button aria-label="Line" title="Line" onClick={() => addItem(newShape({ w: 0.5, h: 3 / doc.size.h, fill: onColor(fill) }))}><Minus size={22} /></button>
            {MORE_BASIC.map((k) => (
              <button key={k} aria-label={SHAPES.find(([id]) => id === k)[1]} title={SHAPES.find(([id]) => id === k)[1]} onClick={() => addItem(newShape(addShapeProps(k, doc, colors, fill)))}>
                <span className="dz-shape-ico" style={{ '--ico': `url(${shapeIcon(k)})` }} />
              </button>
            ))}
          </div>
          {[ACCENTS, ARROWS].map((set, n) => (
            <div key={n} className="dz-shapes">
              {set.map(([k, label]) => (
                <button key={k} aria-label={label} title={label} onClick={() => addItem(newShape(addShapeProps(k, doc, colors, fill)))}>
                  <span className="dz-shape-ico" style={{ '--ico': `url(${shapeIcon(k)})` }} />
                </button>
              ))}
            </div>
          ))}
          </div>
          <span className="eyebrow">Frames</span>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => addItem(newShape({ frame: true, w: 0.44, h: 0.32 * (doc.size.w / doc.size.h), radius: 24, fill: colors[2] || '#555' }))}><ImageIcon size={13} />Photo frame</button>
            <button className="btn sm" onClick={() => addItem(newShape({ shape: 'wave', frame: true, w: 0.5, h: 0.4 * (doc.size.w / doc.size.h), fill: colors[0] }))}><ImageIcon size={13} />Wavy frame</button>
            <button className="btn sm" onClick={() => addItem(newShape({ shape: 'iphone', frame: true, w: 0.22, h: (0.22 * doc.size.w) / doc.size.h / DEVICE_ASPECT.iphone, fill: colors[0] }))}><Smartphone size={13} />iPhone</button>
            <button className="btn sm" onClick={() => addItem(newShape({ shape: 'macbook', frame: true, w: 0.56, h: (0.56 * doc.size.w) / doc.size.h / DEVICE_ASPECT.macbook, fill: colors[0] }))}><Laptop size={13} />MacBook</button>
          </div>
          <hr className="hairline" />
          <span className="eyebrow">Images</span>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => setPicker('photo')}><ImageIcon size={13} />Photo</button>
            <button className="btn sm" onClick={() => setPicker('logo')}><Shapes size={13} />Logo</button>
            <button className="btn sm" title="Search over 25,000 icons and shapes" onClick={() => setIconsOpen(true)}><Sparkles size={13} />Icons</button>
            <button className="btn sm" onClick={() => addItem({ id: uid(), type: 'qr', url: 'https://', x: 0.5, y: 0.7, w: 0.22, color: onColor(fill) })}><QrCode size={13} />QR code</button>
          </div>
          <span className="eyebrow">Charts</span>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="btn sm" onClick={() => addItem(attendanceChart({ color: colors[1], color2: onColor(fill), textColor: onColor(fill), font: brand.body, h: 0.4 * Math.min(1, doc.size.w / doc.size.h) }))}><ChartColumn size={13} />Attendance</button>
            <button className="btn sm" onClick={() => addItem(givingChart({ color: colors[1], color2: onColor(fill), textColor: onColor(fill), font: brand.body, h: 0.16 * Math.min(1, doc.size.w / doc.size.h) }))}><Target size={13} />Giving goal</button>
            <button className="btn sm" onClick={() => addItem(newChart({ chart: 'line', data: [['Jan', 40], ['Feb', 52], ['Mar', 49], ['Apr', 63], ['May', 70]].map(([label, value]) => ({ label, value })), color: colors[1], color2: onColor(fill), textColor: onColor(fill), font: brand.body, h: 0.4 * Math.min(1, doc.size.w / doc.size.h) }))}><ChartLine size={13} />Trend line</button>
          </div>
        </aside>

        {/* canvas */}
        <div className="dz-center" onPointerDown={(e) => { if (e.target === e.currentTarget && !editing) setSel(null); }}>
          {shuf && !swap && doc.pages.length > 1 && (
            <div className="dz-swap" role="status" key={shuf.at}>
              <span className="dz-swap-what">{Object.entries(shuf.map).slice(0, 4).map(([o, n]) => <i key={o} style={{ background: n }} />)}</span>
              <span className="small">Apply to all pages?</span>
              <button className="btn sm primary" onClick={shuffleAll}>Apply to all</button>
              <button className="dz-swap-x" aria-label="No thanks" title="No thanks" onClick={() => setShuf(null)}><X size={14} /></button>
              <i className="dz-swap-timer" onAnimationEnd={() => setShuf(null)} />
            </div>
          )}
          {swap && (
            <div className="dz-swap" role="status" key={swap.at}>
              <span className="dz-swap-what">
                {swap.kind === 'color'
                  ? <><i style={{ background: swap.from }} /><ArrowRight size={13} /><i style={{ background: swap.to }} /></>
                  : <><span style={{ fontFamily: `'${String(swap.from).replace(/'/g, '')}'` }}>{String(swap.from).replace(/'/g, '')}</span><ArrowRight size={13} /><span style={{ fontFamily: `'${String(swap.to).replace(/'/g, '')}'` }}>{String(swap.to).replace(/'/g, '')}</span></>}
              </span>
              <span className="small">Change it everywhere? <span className="muted">{swap.count} more place{swap.count === 1 ? '' : 's'}</span></span>
              <button className="btn sm primary" onClick={() => changeEverywhere(swap)}>Change all</button>
              <button className="dz-swap-x" aria-label="No thanks" title="No thanks" onClick={() => setSwap(null)}><X size={14} /></button>
              <i className="dz-swap-timer" onAnimationEnd={() => setSwap(null)} />
            </div>
          )}
          {extend && !swap && (
            <div className="dz-swap" role="status" key={extend.at}>
              <span className="dz-swap-what"><Link2 size={15} /></span>
              <span className="small">{extend.fresh ? 'Extend onto a new page?' : extend.dir === 'next' ? 'Extend to the next page?' : 'Extend to the page before?'}</span>
              <button className="btn sm primary" onClick={() => extendItem(extend)}>Extend</button>
              <button className="dz-swap-x" aria-label="No thanks" title="No thanks" onClick={() => setExtend(null)}><X size={14} /></button>
              <i className="dz-swap-timer" style={{ animationDuration: '7s' }} onAnimationEnd={() => setExtend(null)} />
            </div>
          )}
          {doc.source?.campaignId && <CampaignHeader campaignId={doc.source.campaignId} compact />}
          <div ref={stageRef} className={`dz-stage ${aiWorking === 'design' ? 'ai-wave' : ''}`} onPointerDown={(e) => { if (e.target === e.currentTarget && !editing) setSel(null); }}>
            <div className="dz-canvas" style={{ width: dispW, height: dispH }}>
              <canvas ref={canvas} style={{ width: dispW, height: dispH }} aria-label="Page" />
              <div className="dz-overlay" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
                onDoubleClick={(e) => { const it = hit(frac(e)); if (it?.type === 'text') { setSel(it.id); setEditing(it.id); } }}>
                {grid && <div className="dz-grid" style={{ backgroundSize: `${dispW / 12}px ${dispW / 12}px` }} />}
                {guides.map((g, k) => (g.gap
                  ? <i key={k} className={`dz-gap ${g.gap}`} style={g.gap === 'x' ? { left: g.from * dispW, width: (g.to - g.from) * dispW, top: g.at * dispH } : { top: g.from * dispH, height: (g.to - g.from) * dispH, left: g.at * dispW }} />
                  : <i key={k} className={`dz-guide ${g.axis} ${g.center ? 'center' : ''}`} style={g.axis === 'x' ? { left: g.at * dispW } : { top: g.at * dispH }} />))}
                {group.map((gid) => { const q = boxes.current[gid]; return q ? <div key={gid} className="dz-sel group" style={{ left: q.x0 * dispW, top: q.y0 * dispH, width: (q.x1 - q.x0) * dispW, height: (q.y1 - q.y0) * dispH }} /> : null; })}
                {b && !editing && !group.length && (
                  <div className="dz-sel" style={{ left: b.x0 * dispW, top: b.y0 * dispH, width: (b.x1 - b.x0) * dispW, height: (b.y1 - b.y0) * dispH }}>
                    {item?.type !== 'image' && item?.type !== 'qr' && !DEVICE_ASPECT[item?.shape] && <i className="h w" onPointerDown={(e) => startResize(e, 'w')} />}
                    {item?.type !== 'image' && item?.type !== 'qr' && !DEVICE_ASPECT[item?.shape] && <i className="h e" onPointerDown={(e) => startResize(e, 'e')} />}
                    {((item?.type === 'shape' && !DEVICE_ASPECT[item?.shape]) || item?.type === 'chart' || (item?.type === 'text' && item.fitH > 0)) && <i className="h s" onPointerDown={(e) => startResize(e, 's')} />}
                    <i className="h se" onPointerDown={(e) => startResize(e, 'se')} />
                  </div>
                )}
                {editing && item?.type === 'text' && b && (
                  <textarea
                    className="dz-inline"
                    autoFocus
                    value={item.text}
                    onChange={(e) => setItem({ text: e.target.value }, { record: false })}
                    onBlur={() => setEditing(null)}
                    onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setEditing(null); } e.stopPropagation(); }}
                    onPointerDown={(e) => e.stopPropagation()}
                    style={{
                      left: b.x0 * dispW, top: b.y0 * dispH, width: (b.x1 - b.x0) * dispW, minHeight: (b.y1 - b.y0) * dispH,
                      font: `${item.italic ? 'italic ' : ''}${item.weight} ${(b.size || item.size) * (dispW / doc.size.w)}px '${item.font}'`,
                      lineHeight: item.lh || 1.15, color: item.color, textAlign: item.align, letterSpacing: `${(item.letter || 0) * (dispW / doc.size.w)}px`,
                      textTransform: item.upper ? 'uppercase' : 'none', opacity: item.opacity ?? 1,
                    }}
                  />
                )}
              </div>
              {rulers && <Rulers doc={doc} dispW={dispW} dispH={dispH} onChange={(gl) => update((d) => { d.guides = gl; return d; })} />}
            </div>
          </div>
          {/* pages */}
          <div className="dz-pages">
            {doc.pages.map((p, k) => (
              <div key={p.id} className={`dz-page ${k === pi ? 'on' : ''}`}>
                <button className="dz-page-thumb" onClick={() => { setPi(k); setSel(null); setEditing(null); }} aria-label={`Page ${k + 1}`}>
                  <PageThumb doc={doc} pg={p} width={doc.size.w >= doc.size.h ? 132 : 74} />
                </button>
                <span className="dz-page-n num">{k + 1}</span>
                {k === pi && (
                  <div className="dz-page-tools">
                    <button aria-label="Move left" title="Move left" disabled={k === 0} onClick={() => movePage(k, -1)}><ChevronLeft size={13} /></button>
                    <button aria-label="Duplicate page" title="Duplicate page" onClick={() => dupPage(k)}><Copy size={13} /></button>
                    <button aria-label="Delete page" title="Delete page" disabled={doc.pages.length < 2} onClick={() => delPage(k)}><Trash2 size={13} /></button>
                    <button aria-label="Move right" title="Move right" disabled={k === doc.pages.length - 1} onClick={() => movePage(k, 1)}><ChevronRight size={13} /></button>
                  </div>
                )}
              </div>
            ))}
            <button className="dz-page-add" onClick={addPage} aria-label="Add a page" title="Add a page"><Plus size={20} /></button>
          </div>
        </div>

        {/* inspector */}
        <aside className="dz-side glass stack dz-inspector">
          {group.length > 1 ? (
            <>
              <div className="row between"><span className="eyebrow">{group.length} items</span>
                <button className="rt-btn" aria-label="Done" title="Done (Esc)" onClick={() => setSel(null)}><X size={15} /></button></div>
              <span className="hint">Shift-click an item to add it or take it out. Drag any of them to move them all.</span>
              <span className="field-label">Line them up</span>
              <div className="dz-align">
                <button title="Align left edges" aria-label="Align left edges" onClick={() => alignGroup('left')}><AlignStartVertical size={16} /></button>
                <button title="Align centers across" aria-label="Align centers across" onClick={() => alignGroup('hcenter')}><AlignCenterVertical size={16} /></button>
                <button title="Align right edges" aria-label="Align right edges" onClick={() => alignGroup('right')}><AlignEndVertical size={16} /></button>
                <button title="Align top edges" aria-label="Align top edges" onClick={() => alignGroup('top')}><AlignStartHorizontal size={16} /></button>
                <button title="Align middles" aria-label="Align middles" onClick={() => alignGroup('vcenter')}><AlignCenterHorizontal size={16} /></button>
                <button title="Align bottom edges" aria-label="Align bottom edges" onClick={() => alignGroup('bottom')}><AlignEndHorizontal size={16} /></button>
              </div>
              <span className="field-label">Space evenly</span>
              <div className="row wrap" style={{ gap: 6 }}>
                <button className="btn sm" disabled={group.length < 3} title={group.length < 3 ? 'Pick three or more items' : 'Same gap between each, left to right'} onClick={() => distributeGroup('x')}><AlignHorizontalDistributeCenter size={13} />Across</button>
                <button className="btn sm" disabled={group.length < 3} title={group.length < 3 ? 'Pick three or more items' : 'Same gap between each, top to bottom'} onClick={() => distributeGroup('y')}><AlignVerticalDistributeCenter size={13} />Up and down</button>
              </div>
              <div className="row wrap" style={{ gap: 6 }}>
                <button className="btn sm ghost danger" onClick={removeItem}><Trash2 size={13} />Delete {group.length}</button>
              </div>
              <hr className="hairline" />
              <Layers items={pg.items} sel={sel} onSelect={(lid) => { setPicked([]); setSel(lid); }} onUnlink={(lid) => { unlinkItem(lid); toast({ text: 'Unlinked. This piece now moves on its own.' }); }} onMove={(from, to) => update((d) => { const list = d.pages[pi].items; const [x] = list.splice(from, 1); list.splice(to, 0, x); return d; })} onDelete={(lid) => { update((d) => { d.pages[pi].items = d.pages[pi].items.filter((x) => x.id !== lid); return d; }); setPicked((pk) => pk.filter((x) => x !== lid)); }} />
            </>
          ) : item ? (
            <>
              <div className="row between"><span className="eyebrow">{{ text: 'Text', shape: 'Shape', image: 'Image', qr: 'QR code', chart: 'Chart' }[item.type]}</span>
                <button className="rt-btn" aria-label="Done" title="Done (Esc)" onClick={() => setSel(null)}><X size={15} /></button></div>
              {item.type === 'text' && (
                <>
                  <textarea className="input" rows={3} value={item.text} onChange={(e) => setItem({ text: e.target.value }, { record: false })} onFocus={() => { past.current.push(doc); }} spellCheck />
                  <FontMenu value={String(item.font || '').replace(/'/g, '')} options={families} onChange={(v) => setItem({ font: v })} align="right" />
                  <div className="row" style={{ gap: 8 }}>
                    <div className="seg sm grow">{[[500, 'Regular'], [700, 'Bold'], [800, 'Heavy']].map(([w, l]) => <button key={w} className={item.weight === w ? 'on' : ''} onClick={() => setItem({ weight: w })}>{l}</button>)}</div>
                    <ColorField value={item.color} onChange={(c) => setItem({ color: c }, { record: false })} swatches={swatches} align="right" />
                  </div>
                  <div className="token-grid">
                    <label className="field">Size · {item.size}<input type="range" min="12" max={Math.round(doc.size.w * 0.2)} value={item.size} onChange={(e) => setItem({ size: Number(e.target.value) }, { record: false })} /></label>
                    {opacityField}
                  </div>
                  <div className="row" style={{ gap: 8 }}>
                    <div className="seg sm">{[['left', AlignLeft], ['center', AlignCenter], ['right', AlignRight]].map(([a, Ic]) => <button key={a} className={item.align === a ? 'on' : ''} aria-label={`Align ${a}`} title={`Align ${a}`} onClick={() => setItem({ align: a })}><Ic size={15} /></button>)}</div>
                    <button className={`pill-choice ${item.upper ? 'on' : ''}`} title="All caps" aria-label="All caps" onClick={() => setItem({ upper: !item.upper })}>AA</button>
                    <button className={`pill-choice ${item.italic ? 'on' : ''}`} style={{ fontStyle: 'italic' }} title="Italic" aria-label="Italic" onClick={() => setItem({ italic: !item.italic })}>I</button>
                  </div>
                  <div className="token-grid">
                    <label className="field">Spacing · {item.letter || 0}<input type="range" min="-4" max="20" value={item.letter || 0} onChange={(e) => setItem({ letter: Number(e.target.value) }, { record: false })} /></label>
                    <label className="field">Line height · {(item.lh || 1.15).toFixed(2)}<input type="range" min="0.8" max="2" step="0.05" value={item.lh || 1.15} onChange={(e) => setItem({ lh: Number(e.target.value) }, { record: false })} /></label>
                  </div>
                  <Toggle checked={item.fitH > 0} disabled={Boolean(item.fx?.circles)} icon={Shrink} label="Shrink to fit its box" small
                    title={item.fx?.circles ? 'Not for circled letters' : 'The text gets smaller when it runs out of room, never bigger than its size'}
                    onChange={(e) => setItem(e.target.checked ? { fitH: +Math.min(1, b ? b.y1 - b.y0 : 0.2).toFixed(4) } : { fitH: undefined })} />
                  {item.fitH > 0 && <span className="hint">{b?.size && b.size < item.size ? `Shown at ${Math.round(b.size)} to fit. ` : ''}Drag the box's bottom edge to change how much room it has.</span>}
                  <TextStyle item={item} colors={swatches} onChange={(fx, opts) => setItem({ fx }, opts)} />
                </>
              )}
              {item.type === 'shape' && (
                <>
                  {!DEVICE_ASPECT[item.shape] && !item.erase && (
                    <label className="field">Shape
                      <select className="input" value={item.shape || 'rect'} onChange={(e) => setItem({ shape: e.target.value })}>
                        <optgroup label="Basic">{SHAPES.filter(([k]) => !DEVICE_ASPECT[k]).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>
                        <optgroup label="Accents">{ACCENTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>
                        <optgroup label="Arrows">{ARROWS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</optgroup>
                      </select>
                    </label>
                  )}
                  {!DEVICE_ASPECT[item.shape] && (
                    <div className="token-grid">
                      <label className="field">Turn · {item.rot || 0}°<input type="range" min="-180" max="180" step="5" value={item.rot || 0} onChange={(e) => setItem({ rot: Number(e.target.value) }, { record: false })} /></label>
                      {opacityField}
                    </div>
                  )}
                  {DEVICE_ASPECT[item.shape] && opacityField}
                  {!DEVICE_ASPECT[item.shape] && (
                    <div className="row wrap" style={{ gap: 6, alignItems: 'end' }}>
                      {!STROKED.has(item.shape) && ((item.shape || 'rect') !== 'rect' || item.erase) && <span className="small" style={{ fontWeight: 600, marginRight: 4, alignSelf: 'center' }}>Flip</span>}
                      <button className={`btn icon sm${item.flipX ? ' primary' : ''}`} aria-pressed={Boolean(item.flipX)} aria-label="Flip across" title="Flip across" onClick={() => setItem({ flipX: !item.flipX })}><FlipHorizontal2 size={15} /></button>
                      <button className={`btn icon sm${item.flipY ? ' primary' : ''}`} aria-pressed={Boolean(item.flipY)} aria-label="Flip up and down" title="Flip up and down" onClick={() => setItem({ flipY: !item.flipY })}><FlipVertical2 size={15} /></button>
                      {STROKED.has(item.shape) && (() => { const fine = item.shape === 'gridlines'; const v = item.thick ?? THICK[item.shape] ?? 0.1; return <label className="field grow">Thickness · {Math.round(v * (fine ? 1000 : 100))}<input type="range" min={fine ? 0.001 : 0.01} max={fine ? 0.03 : 0.4} step={fine ? 0.001 : 0.01} value={v} onChange={(e) => setItem({ thick: Number(e.target.value) }, { record: false })} /></label>; })()}
                      {item.shape === 'gridlines' && <label className="field grow">Columns · {item.cols || 10}<input type="range" min="2" max="40" value={item.cols || 10} onChange={(e) => setItem({ cols: Number(e.target.value) }, { record: false })} /></label>}
                      {(item.shape === 'rays' || item.shape === 'asterisk') && <label className="field grow">Lines · {item.count || (item.shape === 'rays' ? 14 : 4)}<input type="range" min={item.shape === 'rays' ? 4 : 2} max={item.shape === 'rays' ? 48 : 12} value={item.count || (item.shape === 'rays' ? 14 : 4)} onChange={(e) => setItem({ count: Number(e.target.value) }, { record: false })} /></label>}
                      {(item.shape || 'rect') === 'rect' && !item.erase && <label className="field grow">Corners · {item.radius || 0}<input type="range" min="0" max="200" value={item.radius || 0} onChange={(e) => setItem({ radius: Number(e.target.value) }, { record: false })} /></label>}
                    </div>
                  )}
                  {!item.erase && !STROKED.has(item.shape) && (
                    <div className="keycard stack" style={{ gap: 8 }}>
                      <strong className="small">{DEVICE_ASPECT[item.shape] ? 'Screen' : 'Photo'}</strong>
                      {item.photo ? (
                        <div className="row wrap" style={{ gap: 6 }}>
                          <button className="btn sm" onClick={() => setPicker('frame')}><ImageIcon size={13} />Change photo</button>
                          <button className="btn sm ghost" onClick={() => setItem({ photo: null, frame: true })}><ImageOff size={13} />Remove photo</button>
                        </div>
                      ) : (
                        <div className="row wrap" style={{ gap: 6 }}>
                          <button className="btn sm primary" onClick={() => setPicker('frame')}><ImageIcon size={13} />{item.frame ? 'Replace with a photo' : 'Fill with a photo'}</button>
                          {item.frame && <button className="btn sm" onClick={() => setItem({ frame: false })}>Make it solid</button>}
                        </div>
                      )}
                      {item.frame && !item.photo && <span className="hint">The pattern only shows while you edit. Exports show the color.</span>}
                    </div>
                  )}
                  {item.photo && !item.erase && <PhotoEdits value={item.adjust} colors={swatches} onChange={(adjust) => setItem({ adjust }, { record: false })} />}
                  {((!item.photo && !item.erase) || !DEVICE_ASPECT[item.shape]) && (
                    <div className="row between" style={{ gap: 10 }}>
                      {!item.photo && !item.erase ? <ColorField label={DEVICE_ASPECT[item.shape] ? 'Screen color' : STROKED.has(item.shape) ? 'Color' : 'Fill'} value={item.fill} onChange={(c) => setItem({ fill: c }, { record: false })} swatches={swatches} /> : <span />}
                      {!DEVICE_ASPECT[item.shape] && (
                        <Toggle checked={Boolean(item.erase)} onChange={(e) => setItem({ erase: e.target.checked })} icon={Eraser} label="Eraser" small title="Use as an eraser" />
                      )}
                    </div>
                  )}
                  {item.erase && (
                    <div className="stack" style={{ gap: 6 }}>
                      <span className="small" style={{ fontWeight: 600 }}>Erases</span>
                      <div className="seg sm">
                        <button className={!item.depth ? 'on' : ''} onClick={() => setItem({ depth: 0 })}>Everything under it</button>
                        <button className={item.depth > 0 ? 'on' : ''} onClick={() => setItem({ depth: item.depth || 1 })}>Some layers</button>
                      </div>
                      {item.depth > 0 && (() => {
                        const below = pg.items.findIndex((x) => x.id === item.id);
                        return <label className="field small">Layers under it · {Math.min(item.depth, Math.max(1, below))}<input type="range" min="1" max={Math.max(1, below)} value={Math.min(item.depth, Math.max(1, below))} onChange={(e) => setItem({ depth: Number(e.target.value) }, { record: false })} /></label>;
                      })()}
                      <span className="hint">{item.depth > 0 ? 'Cuts only the layers right under it. The background and anything lower stay.' : 'Cuts a see-through hole in everything behind it, background included.'} See the layers list to check what’s under it.</span>
                    </div>
                  )}
                </>
              )}
              {item.type === 'image' && (
                <div className="token-grid">
                  <label className="field">Corners · {item.radius || 0}<input type="range" min="0" max="200" value={item.radius || 0} onChange={(e) => setItem({ radius: Number(e.target.value) }, { record: false })} /></label>
                  {opacityField}
                </div>
              )}
              {item.type === 'image' && !/\.svg$/i.test(item.rel) && <button className="btn sm" onClick={() => setErasing(item.rel)}><Eraser size={13} />Erase background</button>}
              {item.type === 'image' && !/\.svg$/i.test(item.rel) && <button className="btn sm" title="Keep just the people or things you pick" onClick={() => setCutting(item.rel)}><Scissors size={13} />Cut out subjects</button>}
              {item.type === 'image' && !/\.svg$/i.test(item.rel) && !item.fx && <button className="btn sm" title="Put a colored shadow or an outline behind a person, right on this photo" onClick={() => setPopping(item)}><Sparkles size={13} />Make a subject pop</button>}
              {item.type === 'image' && item.fx && <SubjectFx fx={item.fx} colors={swatches} onChange={(fx) => setItem({ fx }, { record: false })} />}
              {item.type === 'image' && !/\.svg$/i.test(item.rel) && <PhotoEdits value={item.adjust} colors={swatches} onChange={(adjust) => setItem({ adjust }, { record: false })} />}
              {item.type === 'image' && /\.svg$/i.test(item.rel) && <SvgColors item={item} cache={cache.current} swatches={swatches} onChange={(recolor) => setItem({ recolor }, { record: false })} />}
              {item.type === 'chart' && <ChartFields item={item} swatches={swatches} families={families} onChange={setItem} opacityField={opacityField} />}
              {item.type === 'qr' && <QrFields key={item.id} item={item} colors={swatches} site={config.churchInfo?.website} onChange={setItem} opacityField={opacityField} />}
              <hr className="hairline" />
              <span className="eyebrow">Arrange</span>
              <div className="dz-align">
                <button title="Align left" aria-label="Align left" onClick={() => alignTo('left')}><AlignStartVertical size={16} /></button>
                <button title="Center across" aria-label="Center across" onClick={() => alignTo('hcenter')}><AlignCenterVertical size={16} /></button>
                <button title="Align right" aria-label="Align right" onClick={() => alignTo('right')}><AlignEndVertical size={16} /></button>
                <button title="Align top" aria-label="Align top" onClick={() => alignTo('top')}><AlignStartHorizontal size={16} /></button>
                <button title="Center up and down" aria-label="Center up and down" onClick={() => alignTo('vcenter')}><AlignCenterHorizontal size={16} /></button>
                <button title="Align bottom" aria-label="Align bottom" onClick={() => alignTo('bottom')}><AlignEndHorizontal size={16} /></button>
              </div>
              <span className="hint">Shift-click more items to line them up or space them evenly.</span>
              <div className="row wrap" style={{ gap: 6 }}>
                <button className="btn sm" onClick={() => reorder('front')}><BringToFront size={13} />To front</button>
                <button className="btn sm" onClick={() => reorder('back')}><SendToBack size={13} />To back</button>
                <button className="btn sm" onClick={duplicateItem}><Copy size={13} />Duplicate</button>
                <button className="btn sm ghost danger" onClick={removeItem}><Trash2 size={13} />Delete</button>
              </div>
              <hr className="hairline" />
              <Layers items={pg.items} sel={sel} onSelect={setSel} onUnlink={(lid) => { unlinkItem(lid); toast({ text: 'Unlinked. This piece now moves on its own.' }); }} onMove={(from, to) => update((d) => { const list = d.pages[pi].items; const [x] = list.splice(from, 1); list.splice(to, 0, x); return d; })} onDelete={(id) => { update((d) => { d.pages[pi].items = d.pages[pi].items.filter((x) => x.id !== id); return d; }); if (id === sel) setSel(null); }} />
            </>
          ) : (
            <>
              <SermonPicker compact value={doc.source?.projectId || null} onChange={(v) => update((d) => { d.source = { ...(d.source || {}), projectId: v }; return d; })} />
              <hr className="hairline" />
              <span className="eyebrow">Page {pi + 1}</span>
              <div className="seg sm seg-full">
                {[['mesh', 'Gradient'], ['solid', 'Solid'], ['gradient', 'Blend'], ['pattern', 'Pattern'], ['image', 'Photo']].map(([k, l]) => (
                  <button key={k} className={(pg.bg?.type || 'mesh') === k ? 'on' : ''} onClick={() => (k === 'image' ? setPicker('bg') : setPage({ bg: { ...pg.bg, type: k, color: pg.bg?.color || (k === 'pattern' ? colors[3] : colors[0]), pattern: pg.bg?.pattern || 'checker' } }))}>{l}</button>
                ))}
              </div>
              {pg.bg?.type === 'pattern' && (
                <div className="stack" style={{ gap: 8 }}>
                  <div className="row wrap" style={{ gap: 6 }}>{PATTERNS.map(([k, l]) => <button key={k} className={`pill-choice ${pg.bg.pattern === k ? 'on' : ''}`} onClick={() => setPage({ bg: { ...pg.bg, pattern: k } })}>{l}</button>)}</div>
                  <div className="row wrap" style={{ gap: 12 }}>
                    <ColorField label="Base" value={pg.bg.color || colors[3]} onChange={(c) => setPage({ bg: { ...pg.bg, color: c } }, { record: false })} swatches={swatches} />
                    <ColorField label="Pattern" value={pg.bg.color2 || colors[0]} onChange={(c) => setPage({ bg: { ...pg.bg, color2: c } }, { record: false })} swatches={swatches} align="right" />
                  </div>
                  <label className="field">Size · {Math.round((pg.bg.scale || 0.08) * 100)}<input type="range" min="0.02" max="0.25" step="0.01" value={pg.bg.scale || 0.08} onChange={(e) => setPage({ bg: { ...pg.bg, scale: Number(e.target.value) } }, { record: false })} /></label>
                </div>
              )}
              {pg.bg?.type === 'image' && <PhotoEdits value={pg.bg.adjust} colors={swatches} onChange={(adjust) => setPage({ bg: { ...pg.bg, adjust } }, { record: false })} />}
              {['mesh', 'gradient', 'pattern', undefined].includes(pg.bg?.type) && (
                <div className="token-grid">
                  <label className="field">Grain · {Math.round((pg.bg?.grain || 0) * 100)}%<input type="range" min="0" max="0.5" step="0.02" value={pg.bg?.grain || 0} onChange={(e) => setPage({ bg: { ...pg.bg, grain: Number(e.target.value) } }, { record: false })} /></label>
                  <label className="field">Darken · {Math.round((pg.bg?.darken || 0) * 100)}%<input type="range" min="0" max="0.8" step="0.05" value={pg.bg?.darken || 0} onChange={(e) => setPage({ bg: { ...pg.bg, darken: Number(e.target.value) } }, { record: false })} /></label>
                </div>
              )}
              {pg.bg?.type === 'solid' && (
                <div className="row" style={{ gap: 12, alignItems: 'end' }}>
                  <ColorField label="Background" value={pg.bg.color || colors[0]} onChange={(c) => setPage({ bg: { ...pg.bg, color: c } }, { record: false })} swatches={swatches} />
                  <div className="grow"><label className="field">Darken · {Math.round((pg.bg?.darken || 0) * 100)}%<input type="range" min="0" max="0.8" step="0.05" value={pg.bg?.darken || 0} onChange={(e) => setPage({ bg: { ...pg.bg, darken: Number(e.target.value) } }, { record: false })} /></label></div>
                </div>
              )}
              {pg.bg?.type === 'gradient' && (
                <div className="row wrap" style={{ gap: 12 }}>
                  <ColorField label="From" value={pg.bg.from || colors[0]} onChange={(c) => setPage({ bg: { ...pg.bg, from: c } }, { record: false })} swatches={swatches} />
                  {pg.bg.via && <ColorField label="Middle" value={pg.bg.via} onChange={(c) => setPage({ bg: { ...pg.bg, via: c } }, { record: false })} swatches={swatches} />}
                  <ColorField label="To" value={pg.bg.to || colors[2]} onChange={(c) => setPage({ bg: { ...pg.bg, to: c } }, { record: false })} swatches={swatches} align="right" />
                  <Toggle checked={Boolean(pg.bg.via)} onChange={(e) => setPage({ bg: { ...pg.bg, via: e.target.checked ? colors[1] : null } })} icon={Palette} label="Middle color" small />
                  <label className="field" style={{ width: '100%' }}>Angle · {pg.bg.angle ?? 135}°<input type="range" min="0" max="360" value={pg.bg.angle ?? 135} onChange={(e) => setPage({ bg: { ...pg.bg, angle: Number(e.target.value) } }, { record: false })} /></label>
                </div>
              )}
              {(pg.bg?.type || 'mesh') === 'mesh' && <button className="btn sm" onClick={() => setPage({ bg: { ...pg.bg, seed: Math.floor(Math.random() * 9999) } })}><Shuffle size={13} />Shuffle gradient</button>}
              {pg.bg?.type === 'image' && <label className="field">Darken · {Math.round((pg.bg?.darken || 0) * 100)}%<input type="range" min="0" max="0.8" step="0.05" value={pg.bg?.darken || 0} onChange={(e) => setPage({ bg: { ...pg.bg, darken: Number(e.target.value) } }, { record: false })} /></label>}
              <hr className="hairline" />
              <label className="field small">
                <span className="eyebrow" style={{ margin: 0 }}>Font pairing</span>
                <select className="input" value="" onChange={(e) => { const pr = PAIRINGS(config).find((x) => x.id === e.target.value); if (pr) applyPairing(pr); }}>
                  <option value="">Choose a pairing…</option>
                  {PAIRINGS(config).map((pr) => <option key={pr.id} value={pr.id}>{pr.label}</option>)}
                </select>
              </label>
              <div className="row between" style={{ gap: 8 }}>
                <span className="eyebrow">Design colors</span>
                <span className="row" style={{ gap: 2 }}>
                <button className="btn ghost sm" title="Swap this page's colors for your brand colors. Colors that match stay matched." onClick={shuffleColors}><Shuffle size={13} />Shuffle</button>
                <button className="btn ghost sm" title="Put your brand colors and fonts on every page: backgrounds, shapes, text and QR codes" onClick={applyBrand}><Palette size={13} />Apply my brand</button>
                </span>
              </div>
              <div className="row wrap" style={{ gap: 8 }}>
                {doc.palette.map((c, i) => <ColorField key={i} value={c} onChange={(v) => { noteChange('color', c, v); update((d) => { d.palette[i] = v; return d; }, { record: false }); }} />)}
              </div>
              <div className="row" style={{ gap: 10 }}>
                <ColorField value={doc.tint?.color || '#FF9A62'} onChange={(c) => update((d) => { d.tint = { ...(d.tint || {}), color: c }; return d; }, { record: false })} />
                <label className="field grow" title="Nudges your five design colors toward this one so they feel like a set">Tint the palette · {Math.round((doc.tint?.amount || 0) * 100)}%
                  <input type="range" min="0" max="0.8" step="0.05" value={doc.tint?.amount || 0} onChange={(e) => update((d) => { d.tint = { ...(d.tint || { color: '#FF9A62' }), amount: Number(e.target.value) }; return d; }, { record: false })} />
                </label>
              </div>
              {doc.kind === 'presentation' && (
                <>
                  <hr className="hairline" />
                  <label className="field">Speaker notes<textarea className="input" rows={4} value={pg.notes || ''} placeholder="Notes for this slide. You see them while presenting, and they go into PowerPoint." onChange={(e) => setPage({ notes: e.target.value }, { record: false })} /></label>
                </>
              )}
              <hr className="hairline" />
              <Layers items={pg.items} sel={sel} onSelect={setSel} onUnlink={(lid) => { unlinkItem(lid); toast({ text: 'Unlinked. This piece now moves on its own.' }); }} onMove={(from, to) => update((d) => { const list = d.pages[pi].items; const [x] = list.splice(from, 1); list.splice(to, 0, x); return d; })} onDelete={(id) => update((d) => { d.pages[pi].items = d.pages[pi].items.filter((x) => x.id !== id); return d; })} />
            </>
          )}
        </aside>
      </div>

      {iconsOpen && <IconPicker colors={swatches} onClose={() => setIconsOpen(false)} onPick={(r) => {
        setIconsOpen(false);
        addItem({ id: uid(), type: 'image', rel: r.rel, x: 0.5, y: 0.5, w: 0.24, opacity: 1 });
        toast({ text: `Added “${r.name}”. Change its colors on the right.` });
      }} />}
      {popping && <SubjectCutout rel={popping.rel} pop onClose={() => setPopping(null)} onSaved={(out) => {
        // The subject, cut out and laid exactly over the photo, with a shadow behind it. The photo stays under it.
        const photo = popping; setPopping(null);
        const it = { id: uid(), type: 'image', rel: out.rel, x: photo.x, y: photo.y, w: photo.w, opacity: 1, fx: { shadow: { style: 'solid', color: colors[1] || '#D9A441', x: 0.04, y: 0.015, opacity: 1, blur: 0.4 } } };
        update((d) => { const list = d.pages[pi].items; const at = list.findIndex((x) => x.id === photo.id); list.splice(at < 0 ? list.length : at + 1, 0, it); return d; });
        setSel(it.id);
        toast({ text: 'Your subject now has a shadow. Change it, or add an outline, on the right.' });
      }} />}
      {cutting && <SubjectCutout rel={cutting} onClose={() => setCutting(null)} onSaved={(out) => { setCutting(null); setItem({ rel: out.rel }); toast({ text: 'Cut out. The copy is in your brand library, next to the original.' }); }} />}
      {erasing && <BackgroundEraser rel={erasing} onClose={() => setErasing(null)} onSaved={(out) => { setErasing(null); setItem({ rel: out.rel }); toast({ text: 'Background erased. The copy is in your brand library.' }); }} />}
      {picker && (
        <LibraryPicker folder={picker === 'logo' ? 'Logos' : 'All'} title={picker === 'logo' ? 'Pick a logo' : picker === 'bg' ? 'Pick a background photo' : picker === 'frame' ? 'Pick a photo for this shape' : 'Pick a photo'} onClose={() => setPicker(null)}
          onPick={(i) => {
            if (picker === 'bg') setPage({ bg: { ...pg.bg, type: 'image', image: i.rel, darken: pg.bg?.darken || 0.3 } });
            else if (picker === 'frame') setItem({ photo: i.rel });
            else addItem({ id: uid(), type: 'image', rel: i.rel, x: 0.5, y: picker === 'logo' ? 0.88 : 0.5, w: picker === 'logo' ? 0.18 : 0.5, opacity: 1 });
            setPicker(null);
          }} />
      )}
      {presenting != null && <PresentHere doc={doc} start={presenting} onClose={() => setPresenting(null)} />}
      {show && consoleOpen && (
        <PresenterConsole doc={doc} live={show} pending={livePending} displayName={show.display}
          onGo={(k) => goLive(k)} onBlack={() => goLive(show.index, { black: !show.black })} onPush={() => goLive(show.index, { black: show.black })}
          onEdit={() => { setPi(show.index); setSel(null); setConsoleOpen(false); }} onStop={endShow} />
      )}
    </div>
  );
}

function LinePicker({ lines, onPick }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ position: 'relative' }}>
      <button className="btn sm" data-pop-trigger onClick={() => setOpen(!open)}><Type size={13} />Line from a sermon<ChevronDown size={13} /></button>
      <Popover open={open} onClose={() => setOpen(false)} width={360}>
        <div className="pop-list">
          {lines.map((g) => (
            <div key={g.sermon} className="stack" style={{ gap: 1 }}>
              <span className="cp-group-name" style={{ padding: '8px 10px 2px' }}>{g.sermon}</span>
              {g.lines.map((l, k) => <button key={k} className="pop-item" onClick={() => { onPick(l); setOpen(false); }}>{l}</button>)}
            </div>
          ))}
        </div>
      </Popover>
    </div>
  );
}

/** Change the colors inside an SVG: each color it uses gets its own swatch. */
function SvgColors({ item, cache, swatches, onChange }) {
  const [list, setList] = useState(null);
  useEffect(() => { svgColors(item.rel, cache).then(setList).catch(() => setList([])); }, [item.rel]);
  if (!list?.length) return null;
  const map = item.recolor || {};
  return (
    <div className="stack" style={{ gap: 8 }}>
      <div className="row between"><strong className="small">Colors in this SVG</strong>{Object.keys(map).length > 0 && <button className="btn ghost sm" onClick={() => onChange({})}>Reset</button>}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        {list.map((c, k) => <ColorField key={c} label={`Color ${k + 1}`} value={map[c] || c} swatches={swatches} onChange={(v) => onChange({ ...map, [c]: v })} />)}
      </div>
    </div>
  );
}

/** Where a new accent or arrow lands, and how big. Wide ones stretch across; the rest keep their proportions. */
function addShapeProps(k, doc, colors, fill) {
  const r = doc.size.w / doc.size.h;
  const SIZE = {
    ribbon: [1, 0.36], hill: [1, 0.26], squiggle: [0.36, 0.07], zigzag: [0.32, 0.07], wavelines: [0.3, 0.12], scribble: [0.4, 0.07],
    arrow: [0.26, 0.14], arrowLine: [0.34, 0.06], arrowWavy: [0.34, 0.1], arrowDouble: [0.34, 0.06], chevrons: [0.2, 0.09], tri3: [0.18, 0.08], swipe: [0.26, 0.05],
    arrowCurve: [0.2, 0.16], arrowLoop: [0.26, 0.18], arrowBend: [0.2, 0.16],
    arrowUTurn: [0.22, 0.16], arrowCircle: [0.18, 0.18], arrowZigzag: [0.3, 0.1], arrowDashed: [0.34, 0.06], arrowSplit: [0.26, 0.14], arrowTag: [0.26, 0.12],
    triEq: [0.3, 0.26], gridlines: [0.6, 0.3], rays: [0.4, 0.4], asterisk: [0.08, 0.08],
  };
  const [w, h] = SIZE[k] || [0.3, 0.3];
  const tall = SIZE[k] ? h * r : h * r;
  const line = STROKED.has(k) || ['arrow', 'chevrons', 'tri3', 'dots', 'sparkle', 'arrowTag'].includes(k);
  return { shape: k, w, h: tall, y: k === 'hill' ? 1 - tall / 2 : 0.5, fill: line ? onColor(fill) : colors[1] };
}

function ShapeTabs({ tab, onTab }) {
  return (
    <div className="row between" style={{ gap: 8 }}>
      <span className="eyebrow">Shapes</span>
      <div className="seg sm dz-shape-tabs" role="tablist">
        {['Basic', 'Accents', 'Arrows'].map((t, i) => <button key={t} role="tab" aria-selected={tab === i} className={tab === i ? 'on' : ''} onClick={() => onTab(i)}>{t}</button>)}
      </div>
    </div>
  );
}

/**
 * Keep linked pieces in step. Pieces share a link when one shape or picture runs across pages. When one changes,
 * the others take on the change; their position across moves by the same amount, so they stay joined at the seam.
 */
function syncLinks(prev, next) {
  const before = new Map();
  for (const p of prev.pages) for (const it of p.items) if (it.link) before.set(it.id, it);
  if (!before.size && !next.pages.some((p) => p.items.some((it) => it.link))) return;
  const done = new Set();
  for (const p of next.pages) for (const it of p.items) {
    if (!it.link || done.has(it.link)) continue;
    const was = before.get(it.id);
    if (!was || JSON.stringify(was) === JSON.stringify(it)) continue;
    done.add(it.link);
    const dx = it.x - was.x;
    for (const q of next.pages) for (const other of q.items) {
      if (other === it || other.link !== it.link) continue;
      const keepX = other.x; const keepId = other.id;
      for (const k of Object.keys(other)) if (!(k in it)) delete other[k];
      Object.assign(other, it, { id: keepId, x: +(keepX + dx).toFixed(4) });
    }
  }
}

/** A QR code: its link (made into a fresh code with Update), its colors and a check that phones can read it. */
function QrFields({ item, colors, site, onChange, opacityField }) {
  const [draft, setDraft] = useState(item.url === 'https://' ? '' : item.url);
  const clean = (v) => { const t = v.trim(); if (!t) return ''; return /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`; };
  const next = clean(draft);
  const stale = next && next !== item.url;
  const make = (v = draft) => { const u = clean(v); if (u) { setDraft(u); onChange({ url: u }); } };
  const base = site ? String(site).replace(/^https?:\/\//, '').replace(/\/$/, '') : '';
  const fg = norm(item.color) || '#000000'; const bg = norm(item.bg);
  const weak = bg ? contrast(fg, bg) < 3 : false;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <label className="field">Link
        <span className="row" style={{ gap: 6 }}>
          <input className="input grow" value={draft} placeholder="yourchurch.org/give" onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); make(); } e.stopPropagation(); }} />
          <button className={`btn sm ${stale ? 'primary' : ''}`} disabled={!next} title="Make a new code for this link" onClick={() => make()}><RefreshCw size={13} />{stale ? 'Update code' : 'Remake'}</button>
        </span>
      </label>
      {base && (
        <div className="row wrap" style={{ gap: 6 }}>
          {[['Website', base], ['Give', `${base}/give`], ['Connect', `${base}/connect`]].map(([l, u]) => <button key={l} className="pill-choice" onClick={() => make(u)}>{l}</button>)}
        </div>
      )}
      {!next && <span className="hint">Type a link, then press Update code.</span>}
      <div className="row wrap" style={{ gap: 12, alignItems: 'end' }}>
        <ColorField label="Code" value={item.color || '#000000'} onChange={(c) => onChange({ color: c }, { record: false })} swatches={colors} />
        {bg && <ColorField label="Background" value={item.bg} onChange={(c) => onChange({ bg: c }, { record: false })} swatches={colors} />}
        {bg && <button className="btn icon sm" title="Swap the two colors" aria-label="Swap the two colors" onClick={() => onChange({ color: item.bg, bg: item.color || '#000000' })}><Shuffle size={14} /></button>}
      </div>
      <Toggle checked={Boolean(bg)} onChange={(e) => onChange({ bg: e.target.checked ? (luminanceOf(fg) > 0.5 ? '#141414' : '#FFFFFF') : null })} icon={Square} label="Background behind the code" small />
      {weak && <span className="hint" style={{ color: 'var(--warn)' }}>These colors are close, so some phones may not read the code. Try more contrast.</span>}
      {opacityField}
    </div>
  );
}
const luminanceOf = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };

/** A text's style: start from a look, then change its shadow, outline, circled letters or the shape behind it. */
function TextStyle({ item, colors, onChange }) {
  const fx = item.fx || {};
  const on = TEXT_STYLES.find(([, , v]) => JSON.stringify(Object.keys(v).sort()) === JSON.stringify(Object.keys(fx).filter((key) => fx[key]).sort()))?.[0];
  const pick = (v) => onChange(Object.keys(v).length ? structuredClone(v) : null);
  const set = (key, p) => onChange({ ...fx, [key]: p === null ? null : { ...(fx[key] || {}), ...p } }, { record: false });
  const sh = fx.shadow; const ol = fx.outline; const ci = fx.circles; const bg = fx.bg;
  const fieldPct = (label, v, min, max, step, fn) => <label className="field small">{label} · {Math.round(v * 100)}<input type="range" min={min} max={max} step={step} value={v} onChange={(e) => fn(Number(e.target.value))} /></label>;
  return (
    <div className="keycard stack" style={{ gap: 10 }}>
      <strong className="small">Text style</strong>
      <div className="text-styles" role="group" aria-label="Text style">
        {TEXT_STYLES.map(([k, l, v]) => (
          <button key={k} type="button" className={`text-style-chip ${on === k ? 'on' : ''}`} onClick={() => pick(v)} title={l}>
            <span className={`text-style-sample ts-${k}`} aria-hidden="true">Aa</span><span className="small">{l}</span>
          </button>
        ))}
      </div>
      <Toggle checked={Boolean(sh)} onChange={(e) => set('shadow', e.target.checked ? { color: '#000000', x: 0.06, y: 0.06, blur: 0, opacity: 0.45 } : null)} icon={Layers2} label="Shadow" small />
      {sh && (
        <>
          <ColorField value={sh.color || '#000000'} swatches={colors} onChange={(c) => set('shadow', { color: c })} />
          <div className="token-grid">
            {fieldPct('Across', sh.x ?? 0.06, -0.3, 0.3, 0.01, (x) => set('shadow', { x }))}
            {fieldPct('Down', sh.y ?? 0.06, -0.3, 0.3, 0.01, (y) => set('shadow', { y }))}
            {fieldPct('Softness', sh.blur ?? 0, 0, 1, 0.02, (blur) => set('shadow', { blur }))}
            {fieldPct('Opacity', sh.opacity ?? 0.45, 0.05, 1, 0.05, (opacity) => set('shadow', { opacity }))}
          </div>
        </>
      )}
      <Toggle checked={Boolean(ol)} onChange={(e) => set('outline', e.target.checked ? { color: '#000000', width: 6 } : null)} icon={PenLine} label="Outline" small />
      {ol && (
        <div className="row wrap" style={{ gap: 10, alignItems: 'end' }}>
          <ColorField value={ol.color || item.color} swatches={colors} onChange={(c) => set('outline', { color: c })} />
          <label className="field small grow">Thickness · {ol.width ?? 6}px<input type="range" min="1" max="40" value={ol.width ?? 6} onChange={(e) => set('outline', { width: Number(e.target.value) })} /></label>
          <Toggle checked={Boolean(ol.hollow)} onChange={(e) => set('outline', { hollow: e.target.checked })} icon={Circle} label="Hollow letters" small />
        </div>
      )}
      <Toggle checked={Boolean(ci)} onChange={(e) => set('circles', e.target.checked ? { width: 0.07, gap: 0.08 } : null)} icon={CircleDot} label="Letters in circles" small />
      {ci && (
        <>
          <div className="row wrap" style={{ gap: 10, alignItems: 'center' }}>
            <div className="seg sm" role="group" aria-label="Circle style">{[[false, 'Rings'], [true, 'Dots']].map(([f, l]) => <button key={l} className={Boolean(ci.fill) === f ? 'on' : ''} onClick={() => set('circles', { fill: f, width: f ? 0 : 0.07 })}>{l}</button>)}</div>
            <ColorField value={ci.color || item.color} swatches={colors} onChange={(c) => set('circles', { color: c })} />
          </div>
          <div className="token-grid">
            {!ci.fill && fieldPct('Ring', ci.width ?? 0.07, 0.02, 0.2, 0.01, (width) => set('circles', { width }))}
            {fieldPct('Space', ci.gap ?? 0.08, 0, 0.5, 0.01, (gap) => set('circles', { gap }))}
          </div>
        </>
      )}
      <Toggle checked={Boolean(bg)} onChange={(e) => set('bg', e.target.checked ? { shape: 'pill', pad: 0.5, each: false } : null)} icon={RectangleHorizontal} label="Shape behind" small />
      {bg && (
        <>
          <div className="row wrap" style={{ gap: 10, alignItems: 'center' }}>
            <div className="seg sm" role="group" aria-label="Shape">{[['pill', 'Pill'], ['rounded', 'Rounded'], ['box', 'Square']].map(([k, l]) => <button key={k} className={(bg.shape || 'pill') === k ? 'on' : ''} onClick={() => set('bg', { shape: k })}>{l}</button>)}</div>
            <ColorField value={bg.color || onColor(item.color || '#FFFFFF')} swatches={colors} onChange={(c) => set('bg', { color: c })} />
          </div>
          <div className="seg sm" role="group" aria-label="Shape covers">{[[false, 'Whole text'], [true, 'Each line']].map(([v, l]) => <button key={l} className={Boolean(bg.each) === v ? 'on' : ''} onClick={() => set('bg', { each: v })}>{l}</button>)}</div>
          <div className="token-grid">
            {fieldPct('Padding', bg.pad ?? 0.4, 0.05, 1.5, 0.05, (pad) => set('bg', { pad }))}
            {fieldPct('Opacity', bg.opacity ?? 1, 0.1, 1, 0.05, (opacity) => set('bg', { opacity }))}
          </div>
        </>
      )}
    </div>
  );
}

/** A cut-out subject's shadow and outline, to make a person pop from a photo. */
function SubjectFx({ fx, colors, onChange }) {
  const sh = fx.shadow; const ol = fx.outline;
  const setSh = (p) => onChange({ ...fx, shadow: { style: 'solid', color: colors[1] || '#D9A441', x: 0.04, y: 0.015, opacity: 1, blur: 0.4, ...(sh || {}), ...p } });
  const setOl = (p) => onChange({ ...fx, outline: { color: '#FFFFFF', width: 12, ...(ol || {}), ...p } });
  return (
    <div className="keycard stack" style={{ gap: 10 }}>
      <Toggle checked={Boolean(sh)} onChange={(e) => (e.target.checked ? setSh({}) : onChange({ ...fx, shadow: null }))} icon={Layers2} label="Subject shadow" small />
      {sh && (
        <>
          <div className="row wrap" style={{ gap: 10 }}>
            <div className="seg" role="group" aria-label="Shadow style">{[['solid', 'Solid'], ['blur', 'Soft']].map(([k, l]) => <button key={k} className={(sh.style || 'solid') === k ? 'on' : ''} onClick={() => setSh({ style: k, ...(k === 'blur' && sh.style !== 'blur' ? { color: '#000000', opacity: 0.55 } : {}) })}>{l}</button>)}</div>
            <ColorField value={sh.color || '#000000'} swatches={colors} onChange={(c) => setSh({ color: c })} />
          </div>
          <div className="token-grid">
            <label className="field small">Across · {Math.round((sh.x ?? 0.04) * 100)}<input type="range" min="-0.2" max="0.2" step="0.005" value={sh.x ?? 0.04} onChange={(e) => setSh({ x: Number(e.target.value) })} /></label>
            <label className="field small">Down · {Math.round((sh.y ?? 0.015) * 100)}<input type="range" min="-0.2" max="0.2" step="0.005" value={sh.y ?? 0.015} onChange={(e) => setSh({ y: Number(e.target.value) })} /></label>
            {sh.style === 'blur' && <label className="field small">Softness · {Math.round((sh.blur ?? 0.4) * 100)}%<input type="range" min="0.05" max="1" step="0.05" value={sh.blur ?? 0.4} onChange={(e) => setSh({ blur: Number(e.target.value) })} /></label>}
            <label className="field small">Opacity · {Math.round((sh.opacity ?? 1) * 100)}%<input type="range" min="0.1" max="1" step="0.05" value={sh.opacity ?? 1} onChange={(e) => setSh({ opacity: Number(e.target.value) })} /></label>
          </div>
        </>
      )}
      <hr className="hairline" />
      <Toggle checked={Boolean(ol)} onChange={(e) => (e.target.checked ? setOl({}) : onChange({ ...fx, outline: null }))} icon={PenLine} label="Subject outline" small />
      {ol && (
        <div className="row wrap" style={{ gap: 10, alignItems: 'end' }}>
          <ColorField value={ol.color || '#FFFFFF'} swatches={colors} onChange={(c) => setOl({ color: c })} />
          <label className="field small grow">Thickness · {ol.width ?? 12}px<input type="range" min="2" max="60" step="1" value={ol.width ?? 12} onChange={(e) => setOl({ width: Number(e.target.value) })} /></label>
        </div>
      )}
      <span className="hint">The photo stays underneath, so you can move or remove the shadow anytime.</span>
    </div>
  );
}
