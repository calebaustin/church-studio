import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { layoutCaption, layoutCardText, layoutHook } from '../textLayout.js';
import { captionEvents, activeCaption } from '../captions.js';

const rgba = (hex = '#ffffff', a = 1) => {
  const h = hex.replace('#', '');
  return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, ${a})`;
};

/** Font record for a theme's font id (curated or system). */
export function findFont(themes, id) {
  return themes.fonts.find((f) => f.id === id) || themes.systemFonts?.find((f) => f.id === id) || themes.fonts[0];
}

/**
 * Drag helper for the handles in the preview. kind: what is being changed. Reads the frame from the overlay's
 * parent. The first move records an undo step; the rest of the drag is quiet.
 */
function startDrag(e, onPlace, kind, theme) {
  if (!onPlace) return;
  e.preventDefault(); e.stopPropagation();
  const frame = e.currentTarget.closest('.cap-layer').getBoundingClientRect();
  const box = e.currentTarget.closest('[data-place]').getBoundingClientRect();
  const x0 = e.clientX; const y0 = e.clientY;
  const start = { ...theme };
  let first = true;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const move = (ev) => {
    const dx = ev.clientX - x0; const dy = ev.clientY - y0;
    let p = null;
    if (kind === 'hook-move') p = { hookY: +clamp((start.hookY ?? 0.13) + dy / frame.height, 0.05, 0.92).toFixed(3) };
    if (kind === 'cap-move') p = { position: +clamp((start.position ?? 0.68) + dy / frame.height, 0.08, 0.95).toFixed(3) };
    // Side handles: the box stays centered, so the width grows on both sides.
    if (kind.endsWith('-width-l')) { const k = kind.startsWith('hook') ? 'hookWidth' : 'maxWidth'; p = { [k]: +clamp((box.width - 2 * dx) / frame.width, k === 'hookWidth' ? 0.3 : 0.35, k === 'hookWidth' ? 0.96 : 0.98).toFixed(3) }; }
    if (kind === 'hook-width') p = { hookWidth: +clamp((box.width + 2 * dx) / frame.width, 0.3, 0.96).toFixed(3) };
    if (kind === 'cap-width') p = { maxWidth: +clamp((box.width + 2 * dx) / frame.width, 0.35, 0.98).toFixed(3) };
    // Corner handles: scale the type with the box.
    if (kind === 'hook-size') p = { hookSize: Math.round(clamp((start.hookSize ?? 58) * (1 + (dx + dy) / Math.max(80, box.width)), 26, 140)) };
    if (kind === 'cap-size') p = { size: Math.round(clamp((start.size ?? 78) * (1 + (dx + dy) / Math.max(80, box.width)), 30, 150)) };
    if (p) { onPlace(p, { quiet: !first }); first = false; }
  };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}
const Handles = ({ onPlace, theme, prefix }) => (
  <>
    <i className="place-h side l" title="Drag to change the width" onPointerDown={(e) => startDrag(e, onPlace, `${prefix}-width-l`, theme)} />
    <i className="place-h side r" title="Drag to change the width" onPointerDown={(e) => startDrag(e, onPlace, `${prefix}-width`, theme)} />
    <i className="place-h corner" title="Drag to change the size" onPointerDown={(e) => startDrag(e, onPlace, `${prefix}-size`, theme)} />
  </>
);

/** Re-measure when web fonts finish loading, so the layout uses the real font. */
function useFontsReady() {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = document.fonts; if (!f) return undefined;
    const bump = () => setN((n) => n + 1);
    f.ready.then(bump); f.addEventListener?.('loadingdone', bump);
    return () => f.removeEventListener?.('loadingdone', bump);
  }, []);
}
/** The layer's size in the preview (the frame the export's 1080 x 1920 maps onto). */
function useLayerSize(ref, frameWidth, frameHeight) {
  const [size, setSize] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read); ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  const w = size?.w || frameWidth || 0;
  return { W: w, H: size?.h || frameHeight || w * (16 / 9) };
}

/** The on-screen hook, drawn exactly as the export draws it. In the editor: drag to move, side to resize, corner to scale. */
function Hook({ theme, font, text, onPlace, W, H }) {
  const L = layoutHook(theme, text, font, W, H);
  const k = L.k;
  const wrapW = W * (theme.hookWidth || 0.8);
  const shape = L.shape;
  return (
    <div data-place="hook" className={`hook-wrap ${onPlace ? 'hook-drag placing' : ''}`}
      style={{ left: (W - wrapW) / 2, width: wrapW, top: L.box.y, height: L.box.h }}
      onPointerDown={(e) => startDrag(e, onPlace, 'hook-move', theme)} title={onPlace ? 'Drag to move the hook' : undefined}>
      <div className="exact-box" style={{ left: L.box.x - (W - wrapW) / 2, top: 0, width: L.box.w, height: L.box.h, borderRadius: shape === 'none' ? 0 : L.radius,
        background: shape === 'none' ? 'transparent' : rgba(theme.hookBg || '#FFFFFF', theme.hookBgOpacity ?? 0.94) }}>
        {L.lines.map((l, i) => (
          <span key={i} className="exact-word" style={{ left: l.x, top: l.y, font: L.fs, lineHeight: `${L.asc + L.desc}px`, height: L.asc + L.desc, color: theme.hookColor || '#11141C',
            ...(shape === 'none' ? { WebkitTextStroke: `${8 * k}px rgba(0,0,0,${200 / 255})`, paintOrder: 'stroke fill' } : {}) }}>{l.text}</span>
        ))}
      </div>
      {onPlace && <Handles onPlace={onPlace} theme={theme} prefix="hook" />}
    </div>
  );
}

/** One caption state, drawn exactly as the export draws it (same wrap, padding, line spacing and anchor). */
function Caption({ theme, font, toks, wi, W, H, editing, onPlace, placeholder }) {
  const L = layoutCaption(theme, toks, wi, font, W, H);
  const k = L.k;
  const mw = theme.maxWidth ?? 0.86;
  const wrapL = W * (1 - mw) / 2; const wrapW = W * mw;
  const color = rgba(theme.color, theme.colorOpacity ?? 1);
  const active = rgba(theme.active, theme.activeOpacity ?? 1);
  const future = rgba(theme.future || theme.color, theme.futureOpacity ?? theme.colorOpacity ?? 1);
  const boxColor = rgba(theme.boxColor || '#FFFFFF', theme.boxOpacity ?? 0.92);
  const stroke = !L.boxed && !L.pill && L.outline > 0 ? { WebkitTextStroke: `${L.outline * 2}px ${rgba(theme.outlineColor || '#000000', theme.outlineOpacity ?? 1)}`, paintOrder: 'stroke fill' } : {};
  // The export blurs a copy of the words (10 px at 1080) and drops it 6 px; a CSS drop shadow blur is twice that radius.
  const shadow = !L.boxed && !L.pill && L.shadow > 0 ? `drop-shadow(0 ${6 * k}px ${10 * k}px rgba(0,0,0,${L.shadow}))` : undefined;
  return (
    <div data-place="captions" className={`cap-wrap ${editing ? 'placing' : ''}`} style={{ left: wrapL, width: wrapW, top: L.box.y, height: L.box.h }}
      onPointerDown={editing ? (e) => startDrag(e, onPlace, 'cap-move', theme) : undefined} title={editing ? 'Drag to move the captions' : undefined}>
      <div className="exact-box" style={{ left: L.box.x - wrapL, top: 0, width: L.box.w, height: L.box.h, filter: shadow, opacity: placeholder ? 0.6 : 1 }}>
        {L.boxed && <i className="exact-shape" style={{ left: L.pad * 0.4, top: L.pad * 0.4, width: L.box.w - L.pad * 0.8, height: L.box.h - L.pad * 0.8, borderRadius: 18 * k, background: boxColor }} />}
        {L.words.map((w, i) => (
          <span key={`b${i}`}>
            {L.pill && w.state === 'active' && <i className="exact-shape" style={{ left: w.x - 14 * k, top: w.y + L.lineH * 0.04, width: w.w + 28 * k, height: L.lineH * 0.92, borderRadius: 12 * k, background: boxColor }} />}
            {L.boxed && w.state === 'active' && <i className="exact-shape" style={{ left: w.x - 8 * k, top: w.y + 2, width: w.w + 16 * k, height: L.lineH - 4, borderRadius: 10 * k, background: rgba(theme.active || '#000000', 40 / 255) }} />}
            <span className="exact-word" style={{ left: w.x, top: w.y, font: L.fs, lineHeight: `${L.asc + L.desc}px`, height: L.asc + L.desc, ...stroke,
              color: w.state === 'active' ? active : w.state === 'past' ? color : future }}>{w.text}</span>
          </span>
        ))}
      </div>
      {editing && <Handles onPlace={onPlace} theme={theme} prefix="cap" />}
    </div>
  );
}

/** A card's own words (like a verse), drawn exactly as the export draws them. */
export function CardTextOverlay({ theme, font, text, frameWidth, frameHeight }) {
  const ref = useRef(null);
  useFontsReady();
  const { W, H } = useLayerSize(ref, frameWidth, frameHeight);
  const L = W ? layoutCardText(theme, text, font, W, H) : null;
  const k = L?.k || 1;
  return (
    <div className="cap-layer" ref={ref}>
      {L && (
        <div className="exact-box" style={{ left: L.box.x, top: L.box.y, width: L.box.w, height: L.box.h }}>
          {L.lines.map((l, i) => (
            <span key={i}>
              <span className="exact-word" style={{ left: l.x + 2 * k, top: l.y + 3 * k, font: L.fs, lineHeight: `${L.asc + L.desc}px`, height: L.asc + L.desc, color: 'rgba(var(--shade-rgb), .35)' }}>{l.text}</span>
              <span className="exact-word" style={{ left: l.x, top: l.y, font: L.fs, lineHeight: `${L.asc + L.desc}px`, height: L.asc + L.desc, color: theme.color || '#FFFFFF' }}>{l.text}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CaptionOverlay({ theme, font, hookFont, words, t, frameWidth, frameHeight, hook, showHook, editing = null, onPlace }) {
  const ref = useRef(null);
  useFontsReady();
  const { W, H } = useLayerSize(ref, frameWidth, frameHeight);
  const events = useMemo(() => captionEvents(words, Number(theme.words || 3), Number(theme.maxChars || 22), Boolean(theme.sentences)), [words, theme.words, theme.maxChars, theme.sentences]);
  const ev = activeCaption(events, t);
  return (
    <div className="cap-layer" ref={ref}>
      {W > 0 && hook && showHook && <Hook theme={theme} font={hookFont || font} text={hook} onPlace={editing === 'hook' ? onPlace : null} W={W} H={H} />}
      {W > 0 && (ev || editing === 'captions') && (
        <Caption theme={theme} font={font} W={W} H={H} editing={editing === 'captions'} onPlace={onPlace}
          toks={ev ? ev.group.map((w) => w.w) : ['Captions', 'show', 'here']} wi={ev ? ev.wi : -1} placeholder={!ev} />
      )}
    </div>
  );
}
