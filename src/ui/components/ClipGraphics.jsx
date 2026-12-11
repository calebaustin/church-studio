// On-screen graphics for a clip: simple shapes over part of the video for a while, like a band that covers the
// slides under the speaker. Each sits below or above the captions; the panel lists them as a layer stack.
// The editor panel (in Graphics) and the live preview. The export draws them the same way (Graphics in render_clip.py).
import { Plus, Trash2, Copy, ChevronDown, ArrowUp, ArrowDown, Captions, SquareDashed } from 'lucide-react';
import { useState } from 'react';
import Toggle from './Toggle.jsx';
import ColorField from './ColorField.jsx';
import { BackgroundFields, TransitionFields, bgStyle, colorsOf, motionVars, trIn, trOut } from './ClipCards.jsx';
import { fmt } from '../api.js';

const SHAPES = [['box', 'Box'], ['pill', 'Pill'], ['circle', 'Circle']];
const FILLS = [['solid', 'Solid'], ['frosted', 'Frosted'], ['gradient', 'Gradient'], ['pattern', 'Pattern'], ['mesh', 'Mesh'], ['motion', 'Moving']];
const TRANSITIONS = [['fade', 'Fade'], ['blur', 'Blur'], ['slide', 'Slide'], ['grow', 'Grow'], ['wipe', 'Wipe']];
// Quick places, as parts of the frame.
const PLACES = [
  ['Top band', { x: 0, y: 0, w: 1, h: 0.3 }],
  ['Lower third', { x: 0, y: 0.67, w: 1, h: 0.33 }],
  ['Bottom half', { x: 0, y: 0.5, w: 1, h: 0.5 }],
  ['Middle box', { x: 0.08, y: 0.36, w: 0.84, h: 0.28 }],
];
const CAP = '__captions';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r3 = (v) => +v.toFixed(3);

/** Which graphic's settings are open: the one picked, else the newest. '' means all folded. */
export const openGraphic = (list, openId) => (openId === null ? (list || []).at(-1)?.id : openId);

/** Bottom to top: the graphics below the captions, the captions, then the ones above. */
const stackOf = (list) => [...list.filter((g) => !g.above).map((g) => g.id), CAP, ...list.filter((g) => g.above).map((g) => g.id)];

/** Drag a shape in the preview to move it, or its corner to resize it. Snaps to the frame's edges. */
function dragShape(e, g, kind, onPlace) {
  e.preventDefault(); e.stopPropagation();
  e.currentTarget.setPointerCapture?.(e.pointerId);
  const frame = e.currentTarget.closest('.vframe').getBoundingClientRect();
  const x0 = e.clientX; const y0 = e.clientY;
  const snap = (v, size) => (Math.abs(v) < 0.012 ? 0 : Math.abs(v + size - 1) < 0.012 ? 1 - size : v);
  let first = true;
  const move = (ev) => {
    const dx = (ev.clientX - x0) / frame.width; const dy = (ev.clientY - y0) / frame.height;
    const p = kind === 'move'
      ? { x: r3(snap(clamp(g.x + dx, -g.w + 0.03, 0.97), g.w)), y: r3(snap(clamp(g.y + dy, -g.h + 0.03, 0.97), g.h)) }
      : { w: r3(clamp(snap(g.x + g.w + dx, 0) - g.x, 0.03, 1.5)), h: r3(clamp(snap(g.y + g.h + dy, 0) - g.y, 0.02, 1.5)) };
    onPlace(g.id, p, { quiet: !first }); first = false;
  };
  const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}
const stop = (e) => e.stopPropagation();

/** The live preview of the graphics on one side of the captions (above or below), drawn like the export. */
export function GraphicsPreview({ graphics, above, outTime, frameW, frameH, playing, brand, editId, onPlace }) {
  const k = Math.min(frameW, frameH) / 1080;
  return (graphics || []).filter((g) => Boolean(g.above) === above).map((g) => {
    const editing = editId === g.id;
    if (!editing && (outTime < g.start || outTime > g.end)) return null;
    // Which transition is playing and how far along (eased like the export). The one being edited shows in full.
    const entering = outTime - g.start < g.end - outTime;
    const tr = editing ? 'none' : entering ? trIn(g) : trOut(g);
    const r = tr === 'none' ? 1 : clamp((entering ? outTime - g.start : g.end - outTime) / 0.45, 0, 1);
    const e = 1 - (1 - r) ** 3;
    const x = g.x * frameW; const y = g.y * frameH; const w = g.w * frameW; const h = g.h * frameH;
    const shape = g.shape || 'box';
    const radius = shape === 'circle' ? '50%' : shape === 'pill' ? Math.min(w, h) / 2 : (g.radius || 0) * Math.min(w, h) / 2;
    const fx = { 'slide-left': frameW - x, 'slide-right': -(x + w) }[tr] || 0;
    const fy = { 'slide-up': frameH - y, 'slide-down': -(y + h) }[tr] || 0;
    const style = {
      left: x, top: y, width: w, height: h, borderRadius: radius,
      opacity: (g.opacity ?? 1) * (tr === 'fade' || tr === 'blur' || tr === 'grow' ? e : 1),
      transform: tr.startsWith('slide') ? `translate(${(1 - e) * fx}px, ${(1 - e) * fy}px)` : tr === 'grow' ? `scale(${0.5 + 0.5 * e})` : undefined,
      filter: tr === 'blur' && e < 1 ? `blur(${((1 - e) * 14).toFixed(1)}px)` : undefined,
      clipPath: tr === 'wipe' && e < 1 ? (entering ? `inset(0 ${(1 - e) * 100}% 0 0)` : `inset(0 0 0 ${(1 - e) * 100}%)`) : undefined,
    };
    const type = g.bg?.type || 'solid';
    const [c0] = colorsOf(g, brand);
    const frosted = type === 'frosted';
    if (frosted) {
      const blur = `blur(${((g.bg?.blur ?? 0.5) * 45 * k).toFixed(1)}px)`;
      Object.assign(style, { backdropFilter: blur, WebkitBackdropFilter: blur, background: `color-mix(in srgb, ${c0} ${Math.round((g.bg?.tint ?? 0.3) * 100)}%, transparent)` });
    }
    return (
      <div key={g.id} className={`gfx-shape ${editing ? 'placing' : ''}`} style={style} aria-hidden={!editing}
        onPointerDown={editing ? (ev) => dragShape(ev, g, 'move', onPlace) : undefined} onPointerUp={editing ? stop : undefined} onDoubleClick={editing ? stop : undefined}
        title={editing ? 'Drag to move. Drag the corner to resize.' : undefined}>
        <div className="gfx-clip">
          {!frosted && <div className={`clip-card-bg ${type === 'motion' ? `moving ${g.bg?.motion || 'drift'}` : ''}`} style={{ ...bgStyle({ ...g, bg: { type: 'solid', ...g.bg } }, brand), ...(type === 'motion' ? motionVars(g) : {}), '--motion-play': playing ? 'running' : 'paused' }} />}
          {g.bg?.dim > 0 && <div className="clip-card-dim" style={{ opacity: g.bg.dim }} />}
          {g.border?.on && g.border.width > 0 && <div className="gfx-border" style={{ boxShadow: `inset 0 0 0 ${(g.border.width * k).toFixed(1)}px ${g.border.color || '#FFFFFF'}` }} />}
        </div>
        {editing && <i className="place-h corner" title="Drag to resize" onPointerDown={(ev) => dragShape(ev, g, 'size', onPlace)} onPointerUp={stop} />}
      </div>
    );
  });
}

/** The Graphics tab panel: add shapes at the playhead, set their shape, place, fill, transitions and layer. */
export function GraphicsPanel({ clip, set, now, len, brand, openId, setOpenId }) {
  const list = clip.graphics || [];
  const [tabs, setTabs] = useState({}); // which page each graphic shows: shape and place, fill or transition
  const shown = openGraphic(list, openId);
  const save = (next) => set({ graphics: next });
  const up = (id, patch) => save(list.map((g) => (g.id === id ? { ...g, ...patch } : g)));
  const upBg = (g, patch) => up(g.id, { bg: { type: 'solid', ...(g.bg || {}), ...patch } });
  const newId = () => Math.random().toString(36).slice(2, 8);
  const stack = stackOf(list);
  // Bring forward (+1) or send backward (-1), past the captions as well as other graphics.
  const move = (id, dir) => {
    const s = [...stack]; const i = s.indexOf(id); const j = i + dir;
    if (j < 0 || j >= s.length) return;
    [s[i], s[j]] = [s[j], s[i]];
    const capAt = s.indexOf(CAP); const byId = Object.fromEntries(list.map((g) => [g.id, g]));
    save(s.filter((x) => x !== CAP).map((x) => ({ ...byId[x], above: s.indexOf(x) > capAt })));
  };
  const add = () => {
    const start = +Math.min(Math.max(0, now), Math.max(0, len - 1)).toFixed(1);
    const g = { id: newId(), start, end: +len.toFixed(1), shape: 'box', ...PLACES[1][1], radius: 0, opacity: 1, above: false, transitionIn: 'fade', transitionOut: 'fade',
      bg: { type: 'gradient', colors: (brand?.length ? brand : ['#1F3A2E', '#2B7F5F', '#D9A441']).slice(0, 3), dim: 0 }, border: { on: false, width: 6, color: '#FFFFFF' } };
    // New shapes go just under the captions, so the words stay on top.
    const below = list.filter((x) => !x.above);
    save([...below, g, ...list.filter((x) => x.above)]);
    setOpenId(g.id);
  };
  const duplicate = (g) => {
    const copy = { ...JSON.parse(JSON.stringify(g)), id: newId() };
    const at = list.findIndex((x) => x.id === g.id);
    save([...list.slice(0, at + 1), copy, ...list.slice(at + 1)]);
    setOpenId(copy.id);
  };
  const shapeName = (g) => SHAPES.find(([k2]) => k2 === (g.shape || 'box'))?.[1] || 'Box';
  const fillName = (g) => FILLS.find(([k2]) => k2 === (g.bg?.type || 'solid'))?.[1] || 'Solid';
  return (
    <div className="keycard stack" style={{ gap: 12 }}>
      <div className="row between wrap" style={{ gap: 8 }}>
        <div className="stack" style={{ gap: 0 }}><strong>On-screen graphics</strong><span className="small muted">Shapes over part of the video, like a band to cover the slides.</span></div>
        <button className="btn primary sm" onClick={add}><Plus size={13} />Add at {fmt(now)}</button>
      </div>
      {list.length > 0 && <span className="hint">Top of the list is in front. Drag the open shape in the preview to move it.</span>}
      {[...stack].reverse().map((id) => {
        if (id === CAP) return list.length > 0 ? <div key={id} className="gfx-cap-row small"><Captions size={14} />Captions and hook</div> : null;
        const g = list.find((x) => x.id === id);
        const gi = list.indexOf(g);
        const at = stack.indexOf(id);
        const open = shown === g.id;
        const tab = tabs[g.id] || 'shape';
        return (
          <div key={g.id} className="card-row stack" style={{ gap: 10 }}>
            <div className="row wrap" style={{ gap: 6 }}>
              <span className="card-num" aria-label={`Graphic ${gi + 1}`}>{gi + 1}</span>
              <span className="small" style={{ fontWeight: 600 }}>From</span>
              <input className="input num card-time" type="number" min="0" step="0.1" value={g.start} onChange={(e) => up(g.id, { start: Number(e.target.value) })} />
              <button className="btn ghost sm" onClick={() => up(g.id, { start: +now.toFixed(1), end: Math.max(g.end, +(now + 1).toFixed(1)) })}>Start here</button>
              <span className="small" style={{ fontWeight: 600 }}>to</span>
              <input className="input num card-time" type="number" min="0" step="0.1" value={g.end} onChange={(e) => up(g.id, { end: Number(e.target.value) })} />
              <button className="btn ghost sm" disabled={now <= g.start} onClick={() => up(g.id, { end: +now.toFixed(1) })}>End here</button>
              <button className="btn ghost sm" onClick={() => up(g.id, { start: 0, end: +len.toFixed(1) })}>Whole clip</button>
              <span className="row" style={{ gap: 2, marginLeft: 'auto' }}>
                <button className="btn icon sm" disabled={at >= stack.length - 1} aria-label={`Bring graphic ${gi + 1} forward`} title="Bring forward" onClick={() => move(g.id, 1)}><ArrowUp size={14} /></button>
                <button className="btn icon sm" disabled={at <= 0} aria-label={`Send graphic ${gi + 1} backward`} title="Send backward" onClick={() => move(g.id, -1)}><ArrowDown size={14} /></button>
                <button className="btn icon sm danger" aria-label={`Delete graphic ${gi + 1}`} title="Delete graphic" onClick={() => save(list.filter((x) => x.id !== g.id))}><Trash2 size={14} /></button>
                <button className="btn icon sm" aria-label={`Duplicate graphic ${gi + 1}`} title="Duplicate" onClick={() => duplicate(g)}><Copy size={14} /></button>
                <button className="btn icon sm" aria-expanded={open} aria-label={open ? `Fold graphic ${gi + 1}` : `Open graphic ${gi + 1}`} title={open ? 'Hide settings' : 'Show settings'} onClick={() => setOpenId(open ? '' : g.id)}>
                  <ChevronDown size={14} style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform var(--fast) var(--ease)' }} />
                </button>
              </span>
            </div>
            {!open && <span className="small muted truncate card-sum">{shapeName(g)} · {fillName(g)} · {g.above ? 'Above' : 'Below'} the captions</span>}
            {open && (<>
              <div className="tabs card-tabs" role="tablist">
                {[['shape', 'Shape and place'], ['fill', 'Fill'], ['motion', 'Transition']].map(([k2, l]) => <button key={k2} role="tab" aria-selected={tab === k2} className={tab === k2 ? 'on' : ''} onClick={() => setTabs((t) => ({ ...t, [g.id]: k2 }))}>{l}</button>)}
              </div>
              {tab === 'shape' && (
                <div className="stack" style={{ gap: 10 }}>
                  <div className="row wrap" style={{ gap: 10 }}>
                    <div className="seg" role="group" aria-label="Shape">{SHAPES.map(([k2, l]) => <button key={k2} className={(g.shape || 'box') === k2 ? 'on' : ''} onClick={() => up(g.id, { shape: k2 })}>{l}</button>)}</div>
                    <div className="seg" role="group" aria-label="Quick place">{PLACES.map(([l, p]) => <button key={l} className={['x', 'y', 'w', 'h'].every((n) => Math.abs(g[n] - p[n]) < 0.002) ? 'on' : ''} onClick={() => up(g.id, p)}>{l}</button>)}</div>
                  </div>
                  <div className="token-grid">
                    <label className="field small">From the left · {Math.round(g.x * 100)}%<input type="range" min="-0.5" max="1" step="0.005" value={g.x} onChange={(e) => up(g.id, { x: Number(e.target.value) })} /></label>
                    <label className="field small">From the top · {Math.round(g.y * 100)}%<input type="range" min="-0.5" max="1" step="0.005" value={g.y} onChange={(e) => up(g.id, { y: Number(e.target.value) })} /></label>
                    <label className="field small">Width · {Math.round(g.w * 100)}%<input type="range" min="0.03" max="1.2" step="0.005" value={g.w} onChange={(e) => up(g.id, { w: Number(e.target.value) })} /></label>
                    <label className="field small">Height · {Math.round(g.h * 100)}%<input type="range" min="0.02" max="1.2" step="0.005" value={g.h} onChange={(e) => up(g.id, { h: Number(e.target.value) })} /></label>
                    {(g.shape || 'box') === 'box' && <label className="field small">Round corners · {Math.round((g.radius || 0) * 100)}%<input type="range" min="0" max="1" step="0.02" value={g.radius || 0} onChange={(e) => up(g.id, { radius: Number(e.target.value) })} /></label>}
                    <label className="field small">Opacity · {Math.round((g.opacity ?? 1) * 100)}%<input type="range" min="0.1" max="1" step="0.05" value={g.opacity ?? 1} onChange={(e) => up(g.id, { opacity: Number(e.target.value) })} /></label>
                  </div>
                  <div className="row wrap" style={{ gap: 10 }}>
                    <Toggle checked={Boolean(g.border?.on)} onChange={(e) => up(g.id, { border: { width: 6, color: '#FFFFFF', ...(g.border || {}), on: e.target.checked } })} icon={SquareDashed} label="Border" small />
                    {g.border?.on && (<>
                      <ColorField value={g.border.color || '#FFFFFF'} swatches={brand || []} onChange={(v) => up(g.id, { border: { ...g.border, color: v } })} />
                      <label className="field small grow" style={{ minWidth: 140 }}>Thickness · {g.border.width ?? 6}<input type="range" min="1" max="40" step="1" value={g.border.width ?? 6} onChange={(e) => up(g.id, { border: { ...g.border, width: Number(e.target.value) } })} /></label>
                    </>)}
                  </div>
                </div>
              )}
              {tab === 'fill' && (
                <BackgroundFields c={{ ...g, bg: { type: 'solid', dim: 0, ...g.bg } }} upBg={(p) => upBg(g, p)} brand={brand} types={FILLS}>
                  {g.bg?.type === 'frosted' && (
                    <div className="row wrap" style={{ gap: 10 }}>
                      <label className="field small grow" style={{ minWidth: 140 }}>Blur · {Math.round((g.bg?.blur ?? 0.5) * 100)}%<input type="range" min="0.1" max="1" step="0.05" value={g.bg?.blur ?? 0.5} onChange={(e) => upBg(g, { blur: Number(e.target.value) })} /></label>
                      <label className="field small grow" style={{ minWidth: 140 }}>Tint · {Math.round((g.bg?.tint ?? 0.3) * 100)}%<input type="range" min="0" max="0.9" step="0.05" value={g.bg?.tint ?? 0.3} onChange={(e) => upBg(g, { tint: Number(e.target.value) })} /></label>
                    </div>
                  )}
                </BackgroundFields>
              )}
              {tab === 'motion' && <TransitionFields c={g} up={(p) => up(g.id, p)} choices={TRANSITIONS} />}
            </>)}
          </div>
        );
      })}
      {!list.length && <span className="small muted">No graphics yet. Add a shape to cover part of the video, like slides beside the speaker.</span>}
    </div>
  );
}
