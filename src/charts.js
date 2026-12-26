// =====================================================================
// charts.js — SVG renderers. Injects into provided container elements.
// =====================================================================

import { esc, shortNum, niceCeil, fmtDate, iso, parseISO, num } from './utils.js';
import { money } from './domain.js';
import { state } from './state.js';

const PALETTE = ['#007a4d', '#ffb612', '#2563eb', '#dc2626', '#7c3aed', '#0891b2', '#ea580c', '#65a30d', '#db2777', '#475569'];
export function colorFor(i) { return PALETTE[i % PALETTE.length]; }

export function renderBarChart(el, categories, series) {
  if (!el) return;
  if (!categories.length) { el.innerHTML = '<p class="empty">No data in this period.</p>'; return; }
  const w = 640, h = 220, pad = { l: 46, r: 12, t: 14, b: 30 };
  const allVals = [];
  series.forEach(s => s.values.forEach(v => allVals.push(Math.abs(v))));
  const maxV = niceCeil(Math.max(1, Math.max.apply(null, allVals)));
  const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b, groupW = innerW / categories.length;
  const barW = Math.max(4, (groupW - 8) / series.length - 2);
  const y = v => pad.t + innerH - (Math.abs(v) / maxV) * innerH;
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const gv = (maxV / 4) * i, gy = y(gv);
    grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + gy + '" y2="' + gy + '" stroke="#eef2f7"/>';
    grid += '<text x="' + (pad.l - 6) + '" y="' + (gy + 4) + '" text-anchor="end" fill="#94a3b8" font-size="11">' + shortNum(gv) + '</text>';
  }
  let bars = '';
  categories.forEach((cat, ci) => {
    const gx = pad.l + ci * groupW + 4;
    series.forEach((s, si) => {
      const v = s.values[ci] || 0, bh = (Math.abs(v) / maxV) * innerH;
      bars += '<rect x="' + (gx + si * (barW + 2)) + '" y="' + (pad.t + innerH - bh) + '" width="' + barW + '" height="' + bh + '" rx="3" fill="' + (s.color || colorFor(si)) + '"><title>' + esc(cat) + ': ' + shortNum(v) + '</title></rect>';
    });
    bars += '<text x="' + (pad.l + ci * groupW + groupW / 2) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#94a3b8" font-size="11">' + esc(cat) + '</text>';
  });
  let legend = '';
  series.forEach((s, i) => { legend += '<span><i style="background:' + (s.color || colorFor(i)) + '"></i>' + esc(s.name) + '</span>'; });
  el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block">' + grid + bars + '</svg><div class="legend">' + legend + '</div>';
}

export function renderLineChart(el, labels, values, color) {
  if (!el) return;
  color = color || '#007a4d';
  if (!values.length) { el.innerHTML = '<p class="empty">No data in this period.</p>'; return; }
  const w = 640, h = 200, pad = { l: 46, r: 12, t: 14, b: 30 };
  const maxV = niceCeil(Math.max(1, Math.max.apply(null, values.map(Math.abs))));
  const minV = Math.min(0, Math.min.apply(null, values)), range = maxV - minV || 1;
  const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b;
  const x = i => pad.l + (values.length === 1 ? innerW / 2 : (i / (values.length - 1)) * innerW);
  const y = v => pad.t + innerH - ((v - minV) / range) * innerH;
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const gv = minV + (range / 4) * i, gy = y(gv);
    grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + gy + '" y2="' + gy + '" stroke="#eef2f7"/>';
    grid += '<text x="' + (pad.l - 6) + '" y="' + (gy + 4) + '" text-anchor="end" fill="#94a3b8" font-size="11">' + shortNum(gv) + '</text>';
  }
  const pts = values.map((v, i) => x(i) + ',' + y(v)).join(' ');
  let dots = '';
  values.forEach((v, i) => { dots += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="3" fill="' + color + '"><title>' + esc(labels[i]) + ': ' + shortNum(v) + '</title></circle>'; });
  const step = Math.max(1, Math.ceil(labels.length / 8));
  let xl = '';
  labels.forEach((l, i) => { if (i % step === 0) xl += '<text x="' + x(i) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#94a3b8" font-size="11">' + esc(l) + '</text>'; });
  el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block">' + grid + '<polyline fill="none" stroke="' + color + '" stroke-width="2.2" points="' + pts + '"/>' + dots + xl + '</svg>';
}

export function renderDonutChart(el, slices) {
  if (!el) return;
  slices = slices.filter(s => s.value > 0);
  if (!slices.length) { el.innerHTML = '<p class="empty">No expenses in this period.</p>'; return; }
  const total = slices.reduce((a, s) => a + s.value, 0), size = 170, r = 68, cx = 85, cy = 85, C = 2 * Math.PI * r;
  let offset = 0, arcs = '';
  slices.forEach((s, i) => {
    const dash = (s.value / total) * C;
    arcs += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + colorFor(i) + '" stroke-width="26" stroke-dasharray="' + dash + ' ' + (C - dash) + '" stroke-dashoffset="' + (-offset) + '" transform="rotate(-90 ' + cx + ' ' + cy + ')"><title>' + esc(s.label) + ': ' + shortNum(s.value) + '</title></circle>';
    offset += dash;
  });
  let legend = '';
  slices.slice(0, 8).forEach((s, i) => { legend += '<span><i style="background:' + colorFor(i) + '"></i>' + esc(s.label) + ' — ' + shortNum(s.value) + '</span>'; });
  el.innerHTML = '<div class="donut-row"><svg viewBox="0 0 170 170" style="width:170px;height:170px;flex:none">' + arcs + '</svg><div class="legend">' + legend + '</div></div>';
}

export function renderDailyIncomeChart(from, to) {
  let el = document.getElementById('chartDailyIncome');
  if (!el) {
    const tbl = document.getElementById('tblDaily'), card = tbl && tbl.closest('.card');
    if (!card) return;
    card.insertAdjacentHTML('afterbegin', '<div id="chartDailyIncome" style="margin-bottom:14px"></div><p class="muted" id="dailyChartNote" style="margin:0 0 12px"></p>');
    el = document.getElementById('chartDailyIncome');
  }
  const noteEl = document.getElementById('dailyChartNote');
  const incomes = (state.incomes || []).filter(x => x.date && x.date >= from && x.date <= to);
  const dailyMap = new Map();
  incomes.forEach(x => { dailyMap.set(x.date, (dailyMap.get(x.date) || 0) + num(x.amount)); });
  if (!incomes.length) { el.innerHTML = '<p class="empty">No income recorded in this period.</p>'; if (noteEl) noteEl.textContent = ''; return; }
  const start = parseISO(from), end = parseISO(to), spanDays = Math.round((end - start) / 864e5) + 1, useContinuous = spanDays > 0 && spanDays <= 62;
  let dates = [];
  if (useContinuous) { for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) dates.push(iso(new Date(d))); }
  else { dates = Array.from(dailyMap.keys()).sort(); if (dates.length > 90) dates = dates.slice(-90); }
  const values = dates.map(d => dailyMap.get(d) || 0);
  const maValues = dates.map(d => {
    const dObj = parseISO(d); let sum = 0;
    for (let i = 0; i < 7; i++) {
      const back = new Date(dObj); back.setDate(back.getDate() - i);
      const key = iso(back); if (key >= from && key <= to) sum += dailyMap.get(key) || 0;
    }
    const elapsed = Math.round((dObj - start) / 864e5) + 1;
    return sum / Math.max(1, Math.min(7, elapsed));
  });
  const maxV = niceCeil(Math.max(1, Math.max.apply(null, values.concat(maValues))));
  const peakVal = Math.max.apply(null, values), peakDate = dates[values.indexOf(peakVal)];
  const latestMa = maValues[maValues.length - 1] || 0, prevMa = maValues[Math.max(0, maValues.length - 8)] || 0;
  let trendWord = 'flat', trendIcon = '→';
  if (maValues.length > 1 && prevMa > 0) {
    const pct = ((latestMa - prevMa) / prevMa) * 100;
    if (pct > 5) { trendWord = 'up'; trendIcon = '▲'; }
    if (pct < -5) { trendWord = 'down'; trendIcon = '▼'; }
  } else if (latestMa > 0) { trendWord = 'up'; trendIcon = '▲'; }
  const total = values.reduce((a, b) => a + b, 0), activeDays = values.filter(v => v > 0).length, avgActive = activeDays ? total / activeDays : 0;
  if (noteEl) noteEl.textContent = 'Total ' + money(total) + ' · Avg/active day ' + money(avgActive) + ' · Best ' + fmtDate(peakDate) + ' (' + money(peakVal) + ') · 7-day avg ' + money(latestMa) + ' (' + trendIcon + ' ' + trendWord + ')';
  const w = 640, h = 245, pad = { l: 48, r: 14, t: 16, b: 34 };
  const innerW = w - pad.l - pad.r, innerH = h - pad.t - pad.b, step = innerW / Math.max(1, dates.length), barW = Math.max(2, Math.min(28, step * 0.72));
  const y = v => pad.t + innerH - (v / maxV) * innerH, cx = i => pad.l + i * step + step / 2;
  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const gv = (maxV / 4) * i, gy = y(gv);
    grid += '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + gy + '" y2="' + gy + '" stroke="#eef2f7"/>';
    grid += '<text x="' + (pad.l - 7) + '" y="' + (gy + 4) + '" text-anchor="end" fill="#94a3b8" font-size="11">' + shortNum(gv) + '</text>';
  }
  let bars = '';
  const labelEvery = Math.max(1, Math.ceil(dates.length / 8));
  dates.forEach((d, i) => {
    const v = values[i], bh = (v / maxV) * innerH, centerX = cx(i), bx = centerX - barW / 2, by = pad.t + innerH - bh, isPeak = v > 0 && v === peakVal;
    if (v > 0) bars += '<rect x="' + bx.toFixed(1) + '" y="' + by.toFixed(1) + '" width="' + barW.toFixed(1) + '" height="' + Math.max(2, bh).toFixed(1) + '" rx="3" fill="' + (isPeak ? '#ffb612' : '#007a4d') + '"><title>' + fmtDate(d) + ': ' + money(v) + '</title></rect>';
    if (i % labelEvery === 0) bars += '<text x="' + centerX.toFixed(1) + '" y="' + (h - 10) + '" text-anchor="middle" fill="#94a3b8" font-size="10.5">' + esc(dates.length <= 10 ? fmtDate(d).slice(0, 6) : d.slice(5)) + '</text>';
  });
  const maPoints = maValues.map((v, i) => cx(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ');
  const maLine = maValues.length > 1 ? '<polyline fill="none" stroke="#2563eb" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" points="' + maPoints + '" pointer-events="none"/>' : '';
  const lastDot = maValues.length ? '<circle cx="' + cx(maValues.length - 1).toFixed(1) + '" cy="' + y(maValues[maValues.length - 1]).toFixed(1) + '" r="3.2" fill="#2563eb" stroke="#fff" stroke-width="1.5" pointer-events="none"/>' : '';
  el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" style="width:100%;height:auto;display:block">' + grid + '<line x1="' + pad.l + '" x2="' + (w - pad.r) + '" y1="' + (pad.t + innerH) + '" y2="' + (pad.t + innerH) + '" stroke="#cbd5e1"/>' + bars + maLine + lastDot + '</svg>' +
    '<div class="legend" style="margin-top:6px"><span><i style="background:#007a4d"></i>Daily income</span><span><i style="background:#ffb612"></i>Peak day (' + fmtDate(peakDate) + ')</span><span><i style="background:#2563eb"></i>7-day moving avg (' + trendIcon + ' ' + trendWord + ')</span></div>';
}
