// Smaller parts of the design editor: chart settings, rulers with guides, version history and saving a
// design as your own template.
import { useEffect, useRef, useState } from 'react';
import { Hash, Plus, X } from 'lucide-react';
import { api } from '../api.js';
import ColorField from '../components/ColorField.jsx';
import FontMenu from '../components/FontMenu.jsx';
import Toggle from '../components/Toggle.jsx';
import { CHARTS } from './model.js';

const num = (v) => (v === '' ? '' : Number(v));

/** Settings for a chart: its kind, its numbers, colors and font. */
export function ChartFields({ item, swatches, families, onChange, opacityField }) {
  const goalKind = item.chart === 'progress' || item.chart === 'donut';
  const data = item.data || [];
  const setRow = (i, p) => onChange({ data: data.map((d, k) => (k === i ? { ...d, ...p } : d)) }, { record: false });
  const pick = (k) => {
    if (k === 'progress' || k === 'donut') onChange({ chart: k, goal: item.goal || 100, value: item.value ?? 60 });
    else onChange({ chart: k, data: data.length ? data : [{ label: 'One', value: 3 }, { label: 'Two', value: 5 }, { label: 'Three', value: 4 }] });
  };
  return (
    <>
      <div className="seg sm seg-full" role="radiogroup" aria-label="Kind of chart">
        {CHARTS.map(([k, l]) => <button key={k} className={item.chart === k ? 'on' : ''} role="radio" aria-checked={item.chart === k} onClick={() => pick(k)}>{l}</button>)}
      </div>
      {goalKind ? (
        <div className="token-grid">
          <label className="field">So far<input className="input num" type="number" min="0" value={item.value ?? 0} onChange={(e) => onChange({ value: num(e.target.value) }, { record: false })} /></label>
          <label className="field">Goal<input className="input num" type="number" min="0" value={item.goal ?? 0} onChange={(e) => onChange({ goal: num(e.target.value) }, { record: false })} /></label>
        </div>
      ) : (
        <div className="stack chart-rows">
          {data.map((d, i) => (
            <div key={i} className="chart-row">
              <input className="input" value={d.label ?? ''} placeholder="Label" aria-label={`Label ${i + 1}`} onChange={(e) => setRow(i, { label: e.target.value })} />
              <input className="input num" type="number" value={d.value ?? ''} aria-label={`Number ${i + 1}`} onChange={(e) => setRow(i, { value: num(e.target.value) })} />
              <button className="rt-btn" aria-label={`Remove row ${i + 1}`} title="Remove" onClick={() => onChange({ data: data.filter((_, k) => k !== i) })}><X size={14} /></button>
            </div>
          ))}
          <button className="btn sm" onClick={() => onChange({ data: [...data, { label: '', value: data.at(-1)?.value ?? 0 }] })}><Plus size={13} />Add a row</button>
          <label className="field">Goal line <span className="hint">Leave empty for none</span>
            <input className="input num" type="number" min="0" value={item.goal ?? ''} onChange={(e) => onChange({ goal: num(e.target.value) }, { record: false })} />
          </label>
        </div>
      )}
      <div className="token-grid">
        <label className="field">Before numbers<input className="input" value={item.prefix || ''} placeholder="$" maxLength={3} onChange={(e) => onChange({ prefix: e.target.value }, { record: false })} /></label>
        <label className="field">After numbers<input className="input" value={item.suffix || ''} placeholder="%" maxLength={10} onChange={(e) => onChange({ suffix: e.target.value }, { record: false })} /></label>
      </div>
      <div className="row wrap" style={{ gap: 12 }}>
        <ColorField label={item.chart === 'line' ? 'Line' : item.chart === 'bar' ? 'Bars' : 'Fill'} value={item.color} swatches={swatches} onChange={(c) => onChange({ color: c }, { record: false })} />
        <ColorField label={goalKind ? 'Track' : 'Goal line'} value={item.color2} swatches={swatches} onChange={(c) => onChange({ color2: c }, { record: false })} />
        <ColorField label="Text" value={item.textColor} swatches={swatches} align="right" onChange={(c) => onChange({ textColor: c }, { record: false })} />
      </div>
      <FontMenu value={String(item.font || '').replace(/'/g, '')} options={families} onChange={(v) => onChange({ font: v })} align="right" />
      <Toggle checked={item.values !== false} onChange={(e) => onChange({ values: e.target.checked })} icon={Hash} label="Show numbers" small />
      {opacityField}
    </>
  );
}

/** Rulers along the top and left of the page. Drag from a ruler to add a guide; drag a guide off the page to remove it. */
export function Rulers({ doc, dispW, dispH, onChange }) {
  const scale = dispW / doc.size.w;
  const major = [10, 25, 50, 100, 200, 250, 500, 1000, 2000].find((s) => s * scale >= 56) || 2000;
  const minor = major / 5;
  const g = { x: [], y: [], ...(doc.guides || {}) };
  const [drag, setDrag] = useState(null); // { axis, i (-1 for a new one), at }
  const box = useRef(null);
  const posOf = (e, axis) => { const r = box.current.getBoundingClientRect(); return axis === 'x' ? (e.clientX - r.left) / r.width : (e.clientY - r.top) / r.height; };
  const begin = (e, axis, i) => { e.stopPropagation(); e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); setDrag({ axis, i, at: posOf(e, axis) }); };
  const move = (e) => { if (drag) setDrag({ ...drag, at: posOf(e, drag.axis) }); };
  const end = () => {
    if (!drag) return;
    const list = [...g[drag.axis]];
    if (drag.i >= 0) list.splice(drag.i, 1);
    if (drag.at > 0.002 && drag.at < 0.998) list.push(+drag.at.toFixed(4));
    onChange({ ...g, [drag.axis]: list });
    setDrag(null);
  };
  const marks = (len, size) => Array.from({ length: Math.floor(size / major) + 1 }, (_, i) => i * major).filter((v) => v * scale <= len);
  const line = (axis, at, i) => (
    <i key={`${axis}${i}`} className={`dz-rguide ${axis} ${drag && drag.axis === axis && drag.i === i ? 'moving' : ''}`}
      style={axis === 'x' ? { left: at * dispW } : { top: at * dispH }}
      onPointerDown={(e) => begin(e, axis, i)} onPointerMove={move} onPointerUp={end} />
  );
  const shown = (axis) => g[axis].map((at, i) => (drag && drag.axis === axis && drag.i === i ? null : line(axis, at, i)));
  return (
    <div ref={box} className="dz-rulers" aria-hidden="true">
      <div className="dz-ruler top" style={{ backgroundSize: `${minor * scale}px 100%` }} onPointerDown={(e) => begin(e, 'y', -1)} onPointerMove={move} onPointerUp={end} title="Drag down to add a guide">
        {marks(dispW, doc.size.w).map((v) => <span key={v} style={{ left: v * scale }}>{v}</span>)}
      </div>
      <div className="dz-ruler left" style={{ backgroundSize: `100% ${minor * scale}px` }} onPointerDown={(e) => begin(e, 'x', -1)} onPointerMove={move} onPointerUp={end} title="Drag right to add a guide">
        {marks(dispH, doc.size.h).map((v) => <span key={v} style={{ top: v * scale }}>{v}</span>)}
      </div>
      {shown('x')}{shown('y')}
      {drag && (
        <i className={`dz-rguide ${drag.axis} moving`} style={drag.axis === 'x' ? { left: drag.at * dispW } : { top: drag.at * dispH }}>
          {drag.at > 0 && drag.at < 1 && <b className="num">{Math.round(drag.at * (drag.axis === 'x' ? doc.size.w : doc.size.h))}</b>}
        </i>
      )}
    </div>
  );
}

const when = (iso) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** Earlier versions of this design: one kept every 10 minutes while you work, plus any you save. */
export function VersionHistory({ doc, onRestore }) {
  const [list, setList] = useState(null);
  const [name, setName] = useState('');
  const load = () => api.get(`/api/designs/${doc.id}/versions`).then((r) => setList(r.versions)).catch(() => setList([]));
  useEffect(() => { load(); }, [doc.id]);
  const save = async () => { await api.post(`/api/designs/${doc.id}/versions`, { design: doc, name: name.trim() }); setName(''); load(); };
  return (
    <div className="stack" style={{ gap: 8, padding: 6 }}>
      <strong className="small">Version history</strong>
      <div className="row" style={{ gap: 6 }}>
        <input className="input grow" value={name} placeholder="Name this version (optional)" aria-label="Version name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); e.stopPropagation(); }} />
        <button className="btn sm" onClick={save}><Plus size={13} />Save</button>
      </div>
      <span className="hint">A version is kept every 10 minutes while you work. Restoring keeps a copy of how it is now.</span>
      {list && !list.length && <span className="pop-empty">No earlier versions yet.</span>}
      <div className="ver-list">
        {list?.map((v) => (
          <div key={v.v} className="ver-row">
            {v.thumb ? <img src={v.thumb} alt="" /> : <span className="ver-thumb" />}
            <span className="stack grow" style={{ gap: 0, minWidth: 0 }}>
              <strong className="small truncate">{v.name || when(v.at)}</strong>
              <span className="muted" style={{ fontSize: 12 }}>{v.name ? `${when(v.at)} · ` : ''}{v.pages} page{v.pages === 1 ? '' : 's'}</span>
            </span>
            <button className="btn sm" onClick={() => onRestore(v.v)}>Restore</button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Save this design as a template of your own, to start new designs from. */
export function SaveTemplate({ doc, thumb, onDone }) {
  const [name, setName] = useState(doc.name || 'My template');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try { await api.post('/api/design-templates', { name: name.trim(), design: doc, thumb: await thumb() }); onDone(name.trim()); } finally { setBusy(false); }
  };
  return (
    <div className="stack" style={{ gap: 8, padding: 6 }}>
      <strong className="small">Save as a template</strong>
      <input className="input" value={name} autoFocus aria-label="Template name" onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') save(); e.stopPropagation(); }} />
      <span className="hint">It shows under My templates when you start a new design. This design stays as it is.</span>
      <button className="btn primary sm" disabled={busy || !name.trim()} onClick={save}>Save template</button>
    </div>
  );
}
