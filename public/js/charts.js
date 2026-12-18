// Small, dependency-free chart kit (SVG + HTML) following the dataviz rules:
// thin marks, rounded data-ends square at the baseline, hairline solid grid,
// selective direct labels, hover + keyboard tooltips, and a table view per chart.
import { esc, initials } from './lib.js';

// ---------------------------------------------------------------- tooltip
let tipEl = null;
function tip() {
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.className = 'viz-tip';
    tipEl.setAttribute('role', 'status');
    document.body.appendChild(tipEl);
  }
  return tipEl;
}
/** rows: [{ value, label, color? }]: values lead, labels follow. Built with textContent. */
export function showTip(x, y, title, rows, who = '') {
  const t = tip();
  t.className = `viz-tip ${who}`;
  t.replaceChildren();
  if (title) { const h = document.createElement('div'); h.className = 'viz-tip-title'; h.textContent = title; t.appendChild(h); }
  for (const r of rows) {
    const row = document.createElement('div');
    row.className = 'viz-tip-row';
    if (r.color) { const k = document.createElement('i'); k.style.background = r.color; row.appendChild(k); }
    const v = document.createElement('b'); v.textContent = r.value; row.appendChild(v);
    if (r.label) { const l = document.createElement('span'); l.textContent = r.label; row.appendChild(l); }
    t.appendChild(row);
  }
  t.style.display = 'block';
  const { offsetWidth: w, offsetHeight: h } = t;
  const left = Math.min(window.innerWidth - w - 8, x + 14);
  const top = y - h - 12 < 8 ? y + 16 : y - h - 12;
  t.style.left = `${Math.max(8, left)}px`;
  t.style.top = `${top}px`;
}
export function hideTip() { if (tipEl) tipEl.style.display = 'none'; }

const whoOf = (el) => [...(el.closest('.who')?.classList || [])].filter((c) => c.startsWith('who')).join(' ');
/** Elements with data-tip='{"t":"title","r":[{"value":..,"label":..,"color":..}]}' get hover + focus tooltips. */
let tipsBound = false;
export function bindTips() {
  if (tipsBound) return;
  tipsBound = true;
  const read = (el) => { try { return JSON.parse(el.dataset.tip); } catch { return null; } };
  document.addEventListener('pointermove', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el) { if (!e.target.closest || !e.target.closest('.viz-x')) hideTip(); return; }
    const d = read(el); if (d) showTip(e.clientX, e.clientY, d.t, d.r, whoOf(el));
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el) return;
    const d = read(el); const b = el.getBoundingClientRect();
    if (d) showTip(b.left + b.width / 2, b.top, d.t, d.r, whoOf(el));
  });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('scroll', hideTip, true);
}
export const tipAttr = (title, rows) => `data-tip="${esc(JSON.stringify({ t: title, r: rows }))}" tabindex="0"`;

// ---------------------------------------------------------------- helpers
const fmtWeek = (s) => new Date(s + 'T00:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
export { fmtWeek };
// Identity sits beside the mark; the mark's own color keeps meaning status or magnitude.
const avatar = (r) => (r.who ? `<span class="avatar xs" aria-hidden="true">${esc(initials(r.name))}</span>` : '');
function niceMax(v) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const n = v / pow;
  return (n <= 2 ? 2 : n <= 5 ? 5 : 10) * pow;
}
function colPath(x, y, w, h, r) { // rounded top, square baseline
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

// ---------------------------------------------------------------- sparkline
/** De-emphasis line with the current (last) point in the accent. */
export function sparkline(values, { w = 120, h = 32 } = {}) {
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => v != null);
  if (pts.length < 2) return '';
  const min = Math.min(...pts.map((p) => p[1])); const max = Math.max(...pts.map((p) => p[1]));
  const sx = (i) => 2 + (i / (values.length - 1)) * (w - 6);
  const sy = (v) => (max === min ? h / 2 : h - 4 - ((v - min) / (max - min)) * (h - 8));
  const d = pts.map(([i, v], k) => `${k ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`).join('');
  const [li, lv] = pts[pts.length - 1];
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">
    <path d="${d}" fill="none" stroke="var(--viz-neutral)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>
    <circle cx="${sx(li)}" cy="${sy(lv)}" r="4" fill="var(--viz-series)" stroke="var(--surface)" stroke-width="2"/></svg>`;
}

// ---------------------------------------------------------------- line chart
/** Single-series line over weeks with a crosshair tooltip. points: [{x, y, n}] */
export function lineChart(el, { points, yMin, yMax, yTicks, label, unit = '' }) {
  const W = Math.max(280, el.clientWidth); const H = 210;
  const m = { l: 30, r: 34, t: 14, b: 26 };
  const iw = W - m.l - m.r; const ih = H - m.t - m.b;
  const sx = (i) => m.l + (points.length === 1 ? iw / 2 : (i / (points.length - 1)) * iw);
  const sy = (v) => m.t + ih - ((v - yMin) / (yMax - yMin)) * ih;
  const grid = yTicks.map((t) => `<line x1="${m.l}" x2="${W - m.r}" y1="${sy(t)}" y2="${sy(t)}" class="viz-grid"/><text x="${m.l - 8}" y="${sy(t) + 4}" class="viz-tick" text-anchor="end">${t}</text>`).join('');
  const every = Math.ceil(points.length / 6);
  const xl = points.map((p, i) => ((points.length - 1 - i) % every === 0 ? `<text x="${sx(i)}" y="${H - 6}" class="viz-tick" text-anchor="middle">${esc(fmtWeek(p.x))}</text>` : '')).join('');
  // path broken at gaps
  let d = ''; let pen = false;
  points.forEach((p, i) => { if (p.y == null) { pen = false; return; } d += `${pen ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(p.y).toFixed(1)}`; pen = true; });
  const dots = points.map((p, i) => (p.y == null ? '' : `<circle cx="${sx(i)}" cy="${sy(p.y)}" r="4" class="viz-dot"/>`)).join('');
  let lastI = -1;
  points.forEach((p, i) => { if (p.y != null) lastI = i; });
  const endLabel = lastI >= 0 && points[lastI].y != null ? `<text x="${sx(lastI) + 9}" y="${sy(points[lastI].y) + 4}" class="viz-label">${points[lastI].y}${unit}</text>` : '';
  el.innerHTML = `<svg class="viz-x" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    ${grid}${xl}
    <path d="${d}" class="viz-line"/>${dots}${endLabel}
    <line class="viz-cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" style="display:none"/>
    <rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent" class="viz-hit"/></svg>`;
  const svg = el.querySelector('svg'); const cross = svg.querySelector('.viz-cross'); const hit = svg.querySelector('.viz-hit');
  const move = (e) => {
    const b = svg.getBoundingClientRect();
    const x = e.clientX - b.left;
    const i = Math.max(0, Math.min(points.length - 1, Math.round(((x - m.l) / iw) * (points.length - 1))));
    const p = points[i];
    cross.setAttribute('x1', sx(i)); cross.setAttribute('x2', sx(i)); cross.style.display = '';
    showTip(e.clientX, e.clientY, `Week of ${fmtWeek(p.x)}`, [
      { value: p.y == null ? 'No data' : `${p.y}${unit}`, label, color: 'var(--viz-series)' },
      ...(p.n != null ? [{ value: String(p.n), label: p.n === 1 ? '1:1 rated' : '1:1s rated' }] : []),
    ]);
  };
  hit.addEventListener('pointermove', move);
  hit.addEventListener('pointerleave', () => { cross.style.display = 'none'; hideTip(); });
}

// ---------------------------------------------------------------- column chart
/** Single-series columns. points: [{x, value, tip: [{value,label}]}]; labels only the max and the latest. */
export function columnChart(el, { points, label }) {
  const W = Math.max(280, el.clientWidth); const H = 210;
  const m = { l: 30, r: 12, t: 18, b: 26 };
  const iw = W - m.l - m.r; const ih = H - m.t - m.b;
  const max = niceMax(Math.max(1, ...points.map((p) => p.value)));
  const ticks = [0, max / 2, max];
  const band = iw / points.length; const bw = Math.min(24, band * 0.62);
  const sy = (v) => m.t + ih - (v / max) * ih;
  const maxI = points.reduce((best, p, i) => (p.value > points[best].value ? i : best), 0);
  const lastI = points.length - 1;
  const every = Math.ceil(points.length / 6);
  const bars = points.map((p, i) => {
    const x = m.l + band * i + (band - bw) / 2; const h = (p.value / max) * ih;
    const showVal = p.value > 0 && (i === maxI || i === lastI);
    return `<g class="viz-bar" ${tipAttr(`Week of ${fmtWeek(p.x)}`, p.tip)}>
      <rect x="${m.l + band * i}" y="${m.t}" width="${band}" height="${ih}" fill="transparent"/>
      ${h > 0 ? `<path d="${colPath(x, sy(p.value), bw, h, 4)}" class="viz-col"/>` : ''}
      ${showVal ? `<text x="${x + bw / 2}" y="${sy(p.value) - 6}" text-anchor="middle" class="viz-label">${p.value}</text>` : ''}
      ${(lastI - i) % every === 0 ? `<text x="${x + bw / 2}" y="${H - 6}" class="viz-tick" text-anchor="middle">${esc(fmtWeek(p.x))}</text>` : ''}
    </g>`;
  }).join('');
  el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">
    ${ticks.map((t) => `<line x1="${m.l}" x2="${W - m.r}" y1="${sy(t)}" y2="${sy(t)}" class="viz-grid"/><text x="${m.l - 8}" y="${sy(t) + 4}" class="viz-tick" text-anchor="end">${t}</text>`).join('')}
    ${bars}</svg>`;
}

// ---------------------------------------------------------------- horizontal bars (HTML)
/**
 * rows: [{ name, who (color classes), href, value (number|null), figure, color, status?: 'warn'|'bad', tip }]
 * ref: { value, label }: dashed reference line across the full plot height.
 */
export function barList(el, { rows, max, ref, label }) {
  const pct = (v) => Math.max(0, Math.min(100, (v / max) * 100));
  const icon = { warn: '⚠', bad: '⚠' };
  el.innerHTML = `<div class="barlist" role="list" aria-label="${esc(label)}">
    ${ref ? `<div class="barlist-ref" aria-hidden="true"><div class="ref-col"><div class="ref-line" style="left:${pct(ref.value)}%"><span>${esc(ref.label)}</span></div></div></div>` : ''}
    ${rows.map((r) => `<div class="bl-row ${r.who || ''}" role="listitem" ${tipAttr(r.name, r.tip)}>
      <a class="bl-name" href="${r.href}">${avatar(r)}<span class="bl-text">${esc(r.name)}</span></a>
      <div class="bl-track">${r.value == null ? '' : `<span class="bl-bar" style="width:${pct(r.value)}%;background:${r.color}"></span>`}</div>
      <span class="bl-fig ${r.status || ''}">${r.status ? `<span aria-hidden="true">${icon[r.status]}</span> ` : ''}${esc(r.figure)}</span>
    </div>`).join('')}
  </div>`;
}

// ---------------------------------------------------------------- segmented bars
/** Thin segmented bar per row (no text on the bar). rows: [{name, sub, href, parts:[{value,color,name}], figure, tip}] */
export function segmentedList(el, { rows, legend, label }) {
  el.innerHTML = `${legendHtml(legend)}<div class="seglist" role="list" aria-label="${esc(label)}">
    ${rows.map((r) => {
      const total = r.parts.reduce((s, p) => s + p.value, 0) || 1;
      return `<div class="sl-row ${r.who || ''}" role="listitem" ${tipAttr(r.name, r.tip)}>
        <a class="bl-name" href="${r.href}">${avatar(r)}<span class="bl-text">${esc(r.name)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></a>
        <div class="seg thin">${r.parts.filter((p) => p.value > 0).map((p) => `<span style="flex:${p.value / total};background:${p.color}"></span>`).join('')}</div>
        <span class="bl-fig">${esc(r.figure)}</span>
      </div>`;
    }).join('')}
  </div>`;
}

/** One whole split into parts: tall segmented bar with in-block figures where they fit. */
export function tallSegmented(el, { parts, label }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (!total) { el.innerHTML = '<p class="muted small">No data yet.</p>'; return; }
  el.innerHTML = `<div class="seg tall" role="img" aria-label="${esc(label)}: ${esc(parts.map((p) => `${p.name} ${p.value}`).join(', '))}">
    ${parts.filter((p) => p.value > 0).map((p) => `<span style="flex:${p.value / total};background:${p.color};color:${p.ink}" ${tipAttr(p.name, [{ value: String(p.value), label: `${Math.round((p.value / total) * 100)}% of goals` }])}>
      <b>${p.value / total >= 0.08 ? p.value : ''}</b></span>`).join('')}
  </div>${legendHtml(parts)}`;
}

export function legendHtml(items) {
  return `<div class="viz-legend">${items.map((i) => `<span><i style="background:${i.color}"></i>${esc(i.name)}</span>`).join('')}</div>`;
}

// ---------------------------------------------------------------- heatmap
/** rows: [{name, href, cells: [value|null]}], cols: [{key, short, full}], ramp: [5 colours low→high], inks: [5] */
export function heatmap(el, { rows, cols, ramp, inks, label }) {
  el.innerHTML = `<div class="heat-wrap"><table class="heat" aria-label="${esc(label)}">
    <thead><tr><th></th>${cols.map((c) => `<th title="${esc(c.full)}"><span>${esc(c.short)}</span></th>`).join('')}<th>Avg</th></tr></thead>
    <tbody>${rows.map((r) => {
      const vals = r.cells.filter((v) => v != null);
      const avg = vals.length ? (vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : '–';
      return `<tr class="${r.who || ''}"><th scope="row"><a class="who-tag" href="${r.href}">${avatar(r)}<span>${esc(r.name)}</span></a></th>
        ${r.cells.map((v, i) => `<td ${tipAttr(r.name, [{ value: v == null ? 'Not rated' : `${v} / 5`, label: cols[i].full }])}
          style="${v == null ? '' : `background:${ramp[v - 1]};color:${inks[v - 1]}`}" class="${v == null ? 'na' : ''}">${v ?? '–'}</td>`).join('')}
        <td class="avg">${avg}</td></tr>`;
    }).join('')}</tbody></table></div>
    <div class="viz-legend scale"><span class="muted small">1 Needs development</span>${ramp.map((c, i) => `<i style="background:${c};color:${inks[i]}">${i + 1}</i>`).join('')}<span class="muted small">5 Exceptional</span></div>`;
}

// ---------------------------------------------------------------- table view
/** who: optional color classes, one per row, when the first column is a person. */
export function tableHtml(headers, rows, who = []) {
  return `<div class="table-wrap"><table class="viz-table"><thead><tr>${headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, n) => `<tr class="${who[n] ? `who-row ${who[n]}` : ''}">${r.map((c, i) =>
      `<td>${i === 0 && who[n] ? `<span class="who-tag"><span class="avatar xs" aria-hidden="true">${esc(initials(String(c).replace(/ \(demo\)/g, '')))}</span><span>${esc(c)}</span></span>` : esc(c ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
