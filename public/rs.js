'use strict';

const rsState = {
  data: null,
  filter: 'all',
  sortField: 'monthlyDelta',
  sortAsc: false,
  rotationPoints: [],
  detailData: null,
  constituentFilter: 'all',
  showMa5: true,
  showMa21: false
};

function formatDateDMY(val) {
  if (!val || val === '--') return '--';
  const s = String(val).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`;
  return s;
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function fmtDeltaHtml(val, suffix = '') {
  if (typeof val !== 'number' || isNaN(val)) {
    return '<span class="text-slate-500 font-mono">N/A</span>';
  }
  if (Math.abs(val) < 0.05) {
    return `<span class="text-slate-400 font-mono">${val.toFixed(2)}${suffix}</span>`;
  }
  if (val > 0) {
    return `<span class="text-emerald-400 font-mono font-semibold">▲ +${val.toFixed(2)}${suffix}</span>`;
  }
  return `<span class="text-rose-400 font-mono font-semibold">▼ ${val.toFixed(2)}${suffix}</span>`;
}

function getToneClasses(tone) {
  switch (tone) {
    case 'dark-green': return 'bg-emerald-900/50 text-emerald-300 border-emerald-500/50';
    case 'light-green': return 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35';
    case 'amber': return 'bg-amber-500/15 text-amber-300 border-amber-500/35';
    case 'red': return 'bg-rose-500/15 text-rose-300 border-rose-500/35';
    case 'blue': return 'bg-sky-500/15 text-sky-300 border-sky-500/35';
    default: return 'bg-slate-800 text-slate-400 border-slate-700';
  }
}

function getQuadrantBadgeHtml(quadrant, reason = '') {
  const legend = 'Leading (RS >= 50 and 5D Δ > 0) — Already strong and still rising.\nImproving (RS < 50 and 5D Δ > 0) — Still below 50, but recovering over the last 5 sessions.\nWeakening (RS >= 50 and 5D Δ < 0) — Still above 50, but losing momentum over the last 5 sessions.\nLagging (RS < 50 and 5D Δ < 0) — Below 50 and still declining.';
  const fullTip = reason ? `${reason}\n\n${legend}` : legend;
  const map = {
    Leading: 'bg-emerald-900/50 text-emerald-300 border-emerald-500/50',
    Improving: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
    Weakening: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    Lagging: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    Neutral: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    'Insufficient Data': 'bg-slate-800 text-slate-400 border-slate-700'
  };
  const cls = map[quadrant] || map['Insufficient Data'];
  return `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold border cursor-help ${cls}" title="${escapeHtml(fullTip)}">${escapeHtml(quadrant)}</span>`;
}

async function loadRsIntelligence() {
  const btn = document.getElementById('btn-refresh-rs');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/rs/intelligence');
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load RS intelligence');
    rsState.data = data;

    // Default sort adapts gracefully if < 22 sessions exist
    if (data.sessionsCount < 22 && data.sessionsCount >= 6) rsState.sortField = 'weeklyDelta';
    else if (data.sessionsCount < 6 && data.sessionsCount >= 2) rsState.sortField = 'dailyDelta';
    else if (data.sessionsCount < 2) rsState.sortField = 'currentRS';

    const sessBadge = document.getElementById('rs-session-badge');
    const histBadge = document.getElementById('rs-history-depth-badge');
    if (sessBadge) sessBadge.textContent = `Session: ${formatDateDMY(data.latestDate)}`;
    if (histBadge) histBadge.textContent = `Sector History: ${data.sessionsCount}d · Stock RS: ${data.stockSessionsCount}d`;

    renderMarketPulse();
    renderEventFeed();
    renderLeaderboard();
    renderAccelerationSection();
    renderParticipationPanel();

    if (window.lucide) lucide.createIcons();
  } catch (err) {
    console.error('[RS]', err);
    const mp = document.getElementById('rs-market-pulse');
    if (mp) mp.innerHTML = `<div class="col-span-full p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">${escapeHtml(err.message)}</div>`;
  } finally {
    if (btn) btn.disabled = false;
  }
}

function renderMarketPulse() {
  const el = document.getElementById('rs-market-pulse');
  const d = rsState.data;
  if (!el || !d) return;
  const p = d.marketPulse || {};

  const cards = [
    {
      title: 'Improving Sectors',
      value: p.improvingCount != null ? p.improvingCount : 'N/A',
      cls: p.improvingCount != null ? 'text-emerald-400' : 'text-slate-400',
      action: `setLeaderboardFilter('improving'); document.getElementById('rs-leaderboard-tbody')?.scrollIntoView({ behavior: 'smooth', block: 'center' });`,
      desc: p.improvingCount != null
        ? `${p.improvingCount} of ${p.totalSectors} sectors posted positive daily RS movement.`
        : 'Requires at least 2 trading sessions of sector RS history.'
    },
    {
      title: 'Declining Sectors',
      value: p.decliningCount != null ? p.decliningCount : 'N/A',
      cls: p.decliningCount != null ? 'text-rose-400' : 'text-slate-400',
      action: `setLeaderboardFilter('declining'); document.getElementById('rs-leaderboard-tbody')?.scrollIntoView({ behavior: 'smooth', block: 'center' });`,
      desc: p.decliningCount != null
        ? `${p.decliningCount} of ${p.totalSectors} sectors saw negative daily RS movement.`
        : 'Requires at least 2 trading sessions of sector RS history.'
    },
    {
      title: 'Strongest Sector',
      value: p.strongestSector ? p.strongestSector.sectorName : 'N/A',
      sub: p.strongestSector ? `RS ${p.strongestSector.rs.toFixed(1)}` : '',
      cls: 'text-emerald-300',
      action: p.strongestSector ? `openSectorDetail('${escapeHtml(p.strongestSector.sectorName)}')` : '',
      desc: p.strongestSector ? 'Highest current Sector Strength Score among tracked sectors.' : 'No sector data.'
    },
    {
      title: 'Weakest Sector',
      value: p.weakestSector ? p.weakestSector.sectorName : 'N/A',
      sub: p.weakestSector ? `RS ${p.weakestSector.rs.toFixed(1)}` : '',
      cls: 'text-rose-300',
      action: p.weakestSector ? `openSectorDetail('${escapeHtml(p.weakestSector.sectorName)}')` : '',
      desc: p.weakestSector ? 'Lowest current Sector Strength Score among tracked sectors.' : 'No sector data.'
    },
    {
      title: 'Accelerating Sectors',
      value: p.acceleratingCount != null ? p.acceleratingCount : 'N/A',
      cls: p.acceleratingCount != null ? 'text-emerald-400' : 'text-slate-400',
      action: `setLeaderboardFilter('accelerating'); document.getElementById('rs-accel-grid')?.scrollIntoView({ behavior: 'smooth', block: 'center' });`,
      desc: p.acceleratingCount != null
        ? `${p.acceleratingCount} sectors have stronger recent 5D momentum than the prior 5D period.`
        : 'Requires at least 11 trading sessions for 5D acceleration.'
    },
    {
      title: 'Broadest Participation',
      value: p.broadestSector ? p.broadestSector.sectorName : 'N/A',
      sub: p.broadestSector ? `${p.broadestSector.pct}% (${p.broadestSector.basis})` : '',
      cls: p.broadestSector ? 'text-sky-300' : 'text-slate-400',
      action: p.broadestSector
        ? `openSectorDetail('${escapeHtml(p.broadestSector.sectorName)}')`
        : `document.getElementById('rs-participation-list')?.scrollIntoView({ behavior: 'smooth', block: 'center' });`,
      desc: p.broadestSector
        ? `${p.broadestSector.pct}% of eligible constituents improved over the ${p.broadestSector.basis} window.`
        : 'Collecting daily StockRSHistory snapshots for breadth calculation.'
    }
  ];

  el.innerHTML = cards.map(c => `
    <button type="button" ${c.action ? `onclick="${c.action}"` : ''} class="text-left bg-dark-card border border-dark-border hover:border-slate-500 rounded-2xl p-3.5 flex flex-col justify-between gap-1.5 transition-colors cursor-pointer">
      <div class="text-[10px] uppercase tracking-wider font-bold text-slate-400">${escapeHtml(c.title)}</div>
      <div class="flex items-baseline gap-2 flex-wrap">
        <span class="text-lg font-bold ${c.cls} truncate max-w-full" title="${escapeHtml(String(c.value))}">${escapeHtml(String(c.value))}</span>
        ${c.sub ? `<span class="text-xs font-mono text-slate-300">${escapeHtml(c.sub)}</span>` : ''}
      </div>
      <p class="text-[11px] text-slate-400 leading-snug">${escapeHtml(c.desc)}</p>
    </button>
  `).join('');
}

function renderRotationMap() {
  const canvas = document.getElementById('rs-rotation-canvas');
  const interpEl = document.getElementById('rs-rotation-interpretation');
  const d = rsState.data;
  if (!canvas || !d) return;

  const shiftHtml = (d.quadrantShifts && d.quadrantShifts.length > 0)
    ? `<div class="mt-2 pt-2 border-t border-dark-border flex flex-wrap items-center gap-1.5">
         <span class="text-[10px] uppercase font-bold text-slate-400 mr-1">Quadrant Shifts vs Prev Session:</span>
         ${d.quadrantShifts.slice(0, 8).map(s => `<button type="button" onclick="openSectorDetail('${escapeHtml(s.sectorName)}')" class="px-2 py-0.5 rounded bg-dark-card border border-dark-border text-[10px] hover:border-emerald-500 cursor-pointer"><strong class="text-white">${escapeHtml(s.sectorName)}</strong> <span class="text-slate-400">${escapeHtml(s.from)} →</span> <span class="text-emerald-300 font-semibold">${escapeHtml(s.to)}</span></button>`).join('')}
       </div>`
    : '';
  if (interpEl) {
    interpEl.innerHTML = `<div><strong class="text-white">Rotation Summary:</strong> ${escapeHtml(d.rotationSummary || '')}</div>${shiftHtml}`;
  }

  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(300, Math.floor(rect.width));
  const h = Math.max(280, Math.floor(rect.height));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 44, r: 20, t: 22, b: 32 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  // Use weeklyDelta if available, else dailyDelta
  const useWeekly = d.sessionsCount >= 6;
  const pts = (d.sectors || [])
    .map(s => ({
      sector: s,
      xVal: s.currentRS,
      yVal: useWeekly ? s.weeklyDelta : s.dailyDelta
    }))
    .filter(p => typeof p.yVal === 'number');

  if (pts.length === 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '12px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('At least 2 trading sessions are required to plot RS momentum.', w / 2, h / 2);
    rsState.rotationPoints = [];
    return;
  }

  const maxAbsY = Math.max(5, ...pts.map(p => Math.abs(p.yVal))) * 1.15;
  const xToPx = (rs) => pad.l + (Math.max(0, Math.min(100, rs)) / 100) * plotW;
  const yToPx = (mom) => pad.t + ((maxAbsY - mom) / (2 * maxAbsY)) * plotH;

  const x50 = xToPx(50);
  const y0 = yToPx(0);

  // Colored quadrant backgrounds
  ctx.fillStyle = 'rgba(16, 185, 129, 0.08)'; // Leading (top-right)
  ctx.fillRect(x50, pad.t, pad.l + plotW - x50, y0 - pad.t);
  ctx.fillStyle = 'rgba(52, 211, 153, 0.05)'; // Improving (top-left)
  ctx.fillRect(pad.l, pad.t, x50 - pad.l, y0 - pad.t);
  ctx.fillStyle = 'rgba(245, 158, 11, 0.06)'; // Weakening (bottom-right)
  ctx.fillRect(x50, y0, pad.l + plotW - x50, pad.t + plotH - y0);
  ctx.fillStyle = 'rgba(239, 68, 68, 0.06)'; // Lagging (bottom-left)
  ctx.fillRect(pad.l, y0, x50 - pad.l, pad.t + plotH - y0);

  // Reference lines (RS = 50, Mom = 0)
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x50, pad.t);
  ctx.lineTo(x50, pad.t + plotH);
  ctx.moveTo(pad.l, y0);
  ctx.lineTo(pad.l + plotW, y0);
  ctx.stroke();
  ctx.setLineDash([]);

  // Quadrant labels
  ctx.font = 'bold 10px Inter, sans-serif';
  ctx.fillStyle = 'rgba(52, 211, 153, 0.75)';
  ctx.textAlign = 'left';
  ctx.fillText('IMPROVING', pad.l + 8, pad.t + 14);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
  ctx.fillText('LEADING', pad.l + plotW - 8, pad.t + 14);
  ctx.fillStyle = 'rgba(248, 113, 113, 0.75)';
  ctx.textAlign = 'left';
  ctx.fillText('LAGGING', pad.l + 8, pad.t + plotH - 8);
  ctx.fillStyle = 'rgba(251, 191, 36, 0.85)';
  ctx.textAlign = 'right';
  ctx.fillText('WEAKENING', pad.l + plotW - 8, pad.t + plotH - 8);

  // Axis labels
  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('Current RS Percentile (50 = Market Median)', pad.l + plotW / 2, h - 8);
  ctx.fillText('50', x50, pad.t + plotH + 12);
  ctx.textAlign = 'right';
  ctx.fillText('0', pad.l - 6, y0 + 3);
  ctx.fillText(`+${maxAbsY.toFixed(0)}`, pad.l - 6, pad.t + 8);
  ctx.fillText(`-${maxAbsY.toFixed(0)}`, pad.l - 6, pad.t + plotH);

  // Plot bubbles
  const screenPts = [];
  for (const p of pts) {
    const cx = xToPx(p.xVal);
    const cy = yToPx(p.yVal);
    const r = Math.max(5, Math.min(11, 4 + Math.sqrt(p.sector.validStocks || 5) * 0.65));
    let fill = '#64748b';
    if (p.sector.quadrant === 'Leading') fill = '#059669';
    else if (p.sector.quadrant === 'Improving') fill = '#34d399';
    else if (p.sector.quadrant === 'Weakening') fill = '#f59e0b';
    else if (p.sector.quadrant === 'Lagging') fill = '#ef4444';

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.globalAlpha = 0.85;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    screenPts.push({ cx, cy, r, sector: p.sector, yVal: p.yVal, basis: useWeekly ? '5D' : '1D' });
  }

  // Label top/extreme sectors cleanly
  ctx.font = '10px Inter, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.textAlign = 'left';
  const labelCandidates = [...screenPts].sort((a, b) => Math.abs(b.yVal) + b.sector.currentRS - (Math.abs(a.yVal) + a.sector.currentRS)).slice(0, 16);
  for (const sp of labelCandidates) {
    const shortName = sp.sector.sectorName.length > 14 ? sp.sector.sectorName.slice(0, 13) + '…' : sp.sector.sectorName;
    ctx.fillText(shortName, Math.min(w - 85, sp.cx + sp.r + 3), sp.cy + 3);
  }

  rsState.rotationPoints = screenPts;

  if (!canvas._boundEvents) {
    canvas._boundEvents = true;
    const tip = document.getElementById('rs-rotation-tooltip');
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      let hit = null;
      for (const sp of rsState.rotationPoints) {
        if (Math.hypot(mx - sp.cx, my - sp.cy) <= sp.r + 4) { hit = sp; break; }
      }
      if (!hit || !tip) {
        if (tip) tip.classList.add('hidden');
        return;
      }
      const s = hit.sector;
      tip.innerHTML = `
        <div class="font-bold text-white">${escapeHtml(s.sectorName)}</div>
        <div class="mt-1 flex items-center justify-between gap-3 font-mono text-[11px]">
          <span>RS: <strong class="text-emerald-300">${s.currentRS.toFixed(2)}</strong></span>
          <span>${hit.basis} Δ: <strong class="${hit.yVal >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${hit.yVal >= 0 ? '+' : ''}${hit.yVal.toFixed(2)}</strong></span>
        </div>
        <div class="mt-1 text-[10px] text-slate-300">${escapeHtml(s.quadrant)} · Click to inspect</div>
      `;
      tip.style.left = `${Math.min(window.innerWidth - 250, e.clientX + 12)}px`;
      tip.style.top = `${Math.max(10, e.clientY - 60)}px`;
      tip.classList.remove('hidden');
    });
    canvas.addEventListener('mouseleave', () => {
      if (tip) tip.classList.add('hidden');
    });
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      for (const sp of rsState.rotationPoints) {
        if (Math.hypot(mx - sp.cx, my - sp.cy) <= sp.r + 5) {
          openSectorDetail(sp.sector.sectorName);
          break;
        }
      }
    });
  }
}

function renderEventFeed() {
  const el = document.getElementById('rs-events-feed');
  const countEl = document.getElementById('rs-events-count');
  const events = rsState.data?.events || [];
  if (countEl) countEl.textContent = events.length;
  if (!el) return;

  if (events.length === 0) {
    el.innerHTML = `<div class="p-6 text-center text-xs text-slate-500">No sector transition events detected yet. Events are recorded automatically as EOD sessions accumulate.</div>`;
    return;
  }

  el.innerHTML = events.map(ev => {
    const cls = getToneClasses(ev.severity);
    return `
      <button type="button" onclick="openSectorDetail('${escapeHtml(ev.sector)}')" class="w-full text-left p-2.5 rounded-xl bg-dark-bg/70 border border-dark-border hover:border-slate-500 transition-colors cursor-pointer flex flex-col gap-1">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            <span class="font-bold text-xs text-white">${escapeHtml(ev.sector)}</span>
            <span class="px-1.5 py-0.5 rounded text-[10px] font-semibold border ${cls}">${escapeHtml(ev.label)}</span>
          </div>
          <span class="text-[10px] font-mono text-slate-400">${formatDateDMY(ev.date)} · RS ${Number(ev.rs || 0).toFixed(1)}</span>
        </div>
        <p class="text-[11px] text-slate-300 leading-snug">${escapeHtml(ev.explanation)}</p>
      </button>
    `;
  }).join('');
}

function setLeaderboardFilter(f) {
  rsState.filter = f || 'all';
  document.querySelectorAll('#rs-leaderboard-filters .filter-pill').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.filter === rsState.filter);
  });
  renderLeaderboard();
}

function sortLeaderboard(field) {
  if (rsState.sortField === field) rsState.sortAsc = !rsState.sortAsc;
  else {
    rsState.sortField = field;
    rsState.sortAsc = field === 'sectorName';
  }
  renderLeaderboard();
}

function renderLeaderboard() {
  const tbody = document.getElementById('rs-leaderboard-tbody');
  if (!tbody || !rsState.data) return;

  const q = (document.getElementById('rs-leaderboard-search')?.value || '').trim().toLowerCase();
  let list = [...(rsState.data.sectors || [])].filter(s => {
    if (q && !s.sectorName.toLowerCase().includes(q)) return false;
    if (rsState.filter === 'improving') return (s.weeklyDelta ?? s.dailyDelta ?? 0) > 0;
    if (rsState.filter === 'declining') return (s.weeklyDelta ?? s.dailyDelta ?? 0) < 0;
    if (rsState.filter === 'leading') return s.quadrant === 'Leading';
    if (rsState.filter === 'accelerating') return typeof s.acceleration === 'number' && s.acceleration > 0;
    if (rsState.filter === 'weakening') return s.quadrant === 'Weakening';
    return true;
  });

  const sf = rsState.sortField;
  const asc = rsState.sortAsc;
  list.sort((a, b) => {
    if (sf === 'sectorName') {
      return asc ? a.sectorName.localeCompare(b.sectorName) : b.sectorName.localeCompare(a.sectorName);
    }
    const getVal = (s) => {
      if (sf === 'participation') return s.weeklyParticipationPct ?? s.dailyParticipationPct;
      return s[sf];
    };
    const va = typeof getVal(a) === 'number' ? getVal(a) : (asc ? 999999 : -999999);
    const vb = typeof getVal(b) === 'number' ? getVal(b) : (asc ? 999999 : -999999);
    return asc ? va - vb : vb - va;
  });

  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-10 text-center text-slate-500">No sectors match the selected filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = list.map(s => {
    const partVal = s.weeklyParticipationPct ?? s.dailyParticipationPct;
    const partHtml = typeof partVal === 'number'
      ? `<span class="font-mono font-semibold ${partVal >= 70 ? 'text-emerald-400' : (partVal >= 50 ? 'text-sky-300' : (partVal >= 30 ? 'text-amber-300' : 'text-rose-400'))}">${partVal.toFixed(0)}%</span>`
      : '<span class="text-slate-500 font-mono">N/A</span>';
    const interp = s.interpretation || {};
    const badgeCls = getToneClasses(interp.tone);

    return `
      <tr onclick="openSectorDetail('${escapeHtml(s.sectorName)}')" class="hover:bg-dark-accent/40 cursor-pointer transition-colors">
        <td class="py-2.5 px-3">
          <div class="font-bold text-white">${escapeHtml(s.sectorName)}</div>
          <div class="text-[10px] text-slate-400 font-mono">${s.validStocks}/${s.totalStocks} stocks · Rank #${s.rank}</div>
        </td>
        <td class="py-2.5 px-2 text-right font-mono font-bold text-slate-100">${s.currentRS.toFixed(2)}</td>
        <td class="py-2.5 px-2 text-right">${fmtDeltaHtml(s.dailyDelta)}</td>
        <td class="py-2.5 px-2 text-right">${fmtDeltaHtml(s.weeklyDelta)}</td>
        <td class="py-2.5 px-2 text-right">${fmtDeltaHtml(s.monthlyDelta)}</td>
        <td class="py-2.5 px-2 text-right">${fmtDeltaHtml(s.acceleration)}</td>
        <td class="py-2.5 px-2 text-right">${partHtml}</td>
        <td class="py-2.5 px-3 max-w-[420px]">
          <div class="flex items-center gap-1.5 flex-wrap mb-0.5">
            ${getQuadrantBadgeHtml(s.quadrant, s.quadrantReason)}
            <span class="px-1.5 py-0.5 rounded text-[10px] font-bold border ${badgeCls}" title="${escapeHtml(interp.why || '')}">${escapeHtml(interp.label || '')}</span>
          </div>
          <p class="text-[11px] text-slate-300 leading-snug">${escapeHtml(interp.text || '')}</p>
        </td>
      </tr>
    `;
  }).join('');
}

function renderAccelerationSection() {
  const grid = document.getElementById('rs-accel-grid');
  const d = rsState.data;
  if (!grid || !d) return;

  if (d.sessionsCount < 11) {
    grid.innerHTML = `<div class="col-span-full p-5 rounded-xl bg-dark-bg/70 border border-dark-border text-xs text-slate-400">RS Acceleration requires 11 trading sessions (currently <strong class="text-white">${d.sessionsCount}</strong> sessions stored). It will populate automatically after EOD syncs accumulate.</div>`;
    return;
  }

  const buckets = [
    { key: 'Accelerating', title: '1. Accelerating', sub: '5D momentum positive & strengthening', cls: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' },
    { key: 'Recovering', title: '2. Recovering', sub: '5D momentum negative, decline slowing', cls: 'border-sky-500/35 bg-sky-500/10 text-sky-300' },
    { key: 'Decelerating', title: '3. Decelerating', sub: '5D momentum positive, pace slowing', cls: 'border-amber-500/35 bg-amber-500/10 text-amber-300' },
    { key: 'Deteriorating', title: '4. Deteriorating', sub: '5D momentum negative & worsening', cls: 'border-rose-500/35 bg-rose-500/10 text-rose-300' }
  ];

  grid.innerHTML = buckets.map(b => {
    const items = (d.accelCategories && d.accelCategories[b.key]) || [];
    return `
      <div class="rounded-xl border border-dark-border bg-dark-bg/60 p-3 flex flex-col gap-2">
        <div class="flex items-center justify-between">
          <div>
            <div class="text-xs font-bold text-white">${b.title}</div>
            <div class="text-[10px] text-slate-400">${b.sub}</div>
          </div>
          <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${b.cls}">${items.length}</span>
        </div>
        <div class="flex flex-col gap-1.5 max-h-[175px] overflow-y-auto rs-scroll pr-1">
          ${items.length === 0 ? '<div class="text-[11px] text-slate-500 py-2">None in this session</div>' : items.slice(0, 8).map(it => `
            <button type="button" onclick="openSectorDetail('${escapeHtml(it.sectorName)}')" class="text-left p-2 rounded-lg bg-dark-card border border-dark-border hover:border-slate-500 cursor-pointer">
              <div class="flex items-center justify-between text-[11px]">
                <span class="font-bold text-white">${escapeHtml(it.sectorName)}</span>
                <span class="font-mono ${it.acceleration >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${it.acceleration >= 0 ? '+' : ''}${it.acceleration.toFixed(2)}</span>
              </div>
              <div class="text-[10px] text-slate-400 leading-snug mt-0.5">${escapeHtml(it.summary)}</div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}

function renderParticipationPanel() {
  const listEl = document.getElementById('rs-participation-list');
  const basis = document.getElementById('rs-breadth-basis')?.value || 'weekly';
  const d = rsState.data;
  if (!listEl || !d) return;

  const sectors = [...(d.sectors || [])];
  sectors.sort((a, b) => {
    const va = basis === 'daily' ? a.dailyParticipationPct : a.weeklyParticipationPct;
    const vb = basis === 'daily' ? b.dailyParticipationPct : b.weeklyParticipationPct;
    return (typeof vb === 'number' ? vb : -1) - (typeof va === 'number' ? va : -1);
  });

  const anyValid = sectors.some(s => typeof (basis === 'daily' ? s.dailyParticipationPct : s.weeklyParticipationPct) === 'number');
  if (!anyValid) {
    listEl.innerHTML = `<div class="p-5 rounded-xl bg-dark-bg/70 border border-dark-border text-xs text-slate-400">Stock-level participation requires ${basis === 'daily' ? '2' : '6'} sessions of <code class="text-sky-300">stock_rs_history</code> (currently <strong class="text-white">${d.stockSessionsCount}</strong> session stored). Showing <strong class="text-slate-200">N/A</strong> until next EOD sync(s).</div>`;
    return;
  }

  listEl.innerHTML = sectors.map(s => {
    const pct = basis === 'daily' ? s.dailyParticipationPct : s.weeklyParticipationPct;
    const imp = basis === 'daily' ? s.dailyImprovingCount : s.weeklyImprovingCount;
    const elig = basis === 'daily' ? s.dailyEligibleCount : s.weeklyEligibleCount;

    if (typeof pct !== 'number') {
      return `
        <div class="p-2.5 rounded-xl bg-dark-bg/60 border border-dark-border flex items-center justify-between text-xs">
          <span class="font-semibold text-slate-300">${escapeHtml(s.sectorName)}</span>
          <span class="text-slate-500 font-mono">N/A</span>
        </div>
      `;
    }

    let barCls = 'bg-rose-500';
    let note = `Broad weakness: Only ${pct.toFixed(0)}% of constituents have positive RS movement.`;
    if (pct >= 70) {
      barCls = 'bg-emerald-500';
      note = `Broad participation: ${pct.toFixed(0)}% of ${s.sectorName} constituents are improving.`;
    } else if (pct >= 50) {
      barCls = 'bg-sky-500';
      note = `Moderately positive breadth: ${pct.toFixed(0)}% of constituents are improving.`;
    } else if (pct >= 30) {
      barCls = 'bg-amber-500';
      note = s.currentRS >= 65
        ? `Concentrated strength: Sector RS is high (${s.currentRS.toFixed(1)}), but only ${pct.toFixed(0)}% are improving.`
        : `Weak participation: ${pct.toFixed(0)}% of constituents are improving.`;
    }

    return `
      <div onclick="openSectorDetail('${escapeHtml(s.sectorName)}')" class="p-2.5 rounded-xl bg-dark-bg/60 border border-dark-border hover:border-slate-500 cursor-pointer flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-2 text-xs">
          <span class="font-bold text-white">${escapeHtml(s.sectorName)} <span class="text-[10px] font-mono text-slate-400 font-normal">(${imp}/${elig} stocks · RS ${s.currentRS.toFixed(1)})</span></span>
          <span class="font-mono font-bold text-slate-100">${pct.toFixed(1)}%</span>
        </div>
        <div class="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
          <div class="h-full ${barCls}" style="width:${Math.min(100, Math.max(0, pct))}%"></div>
        </div>
        <div class="text-[11px] text-slate-400">${escapeHtml(note)}</div>
      </div>
    `;
  }).join('');
}

async function openSectorDetail(sectorName) {
  const modal = document.getElementById('rs-sector-modal');
  const titleEl = document.getElementById('modal-sector-title');
  const quadEl = document.getElementById('modal-sector-quadrant');
  const rsEl = document.getElementById('modal-sector-rs');
  const bodyEl = document.getElementById('modal-sector-body');
  if (!modal || !bodyEl) return;

  titleEl.textContent = sectorName;
  bodyEl.innerHTML = '<div class="py-12 text-center text-xs text-slate-400">Loading sector intelligence...</div>';
  modal.classList.remove('hidden');

  try {
    const res = await fetch(`/api/rs/sector/${encodeURIComponent(sectorName)}`);
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load sector details');
    rsState.detailData = data;
    rsState.constituentFilter = 'all';

    const s = data.sector;
    quadEl.outerHTML = `<span id="modal-sector-quadrant">${getQuadrantBadgeHtml(s.quadrant, s.quadrantReason)}</span>`;
    rsEl.textContent = `RS ${s.currentRS.toFixed(2)} · Rank #${s.rank}`;

    renderSectorModalBody();
    if (window.lucide) lucide.createIcons();
  } catch (err) {
    bodyEl.innerHTML = `<div class="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs">${escapeHtml(err.message)}</div>`;
  }
}

function closeSectorModal() {
  document.getElementById('rs-sector-modal')?.classList.add('hidden');
}

function renderSectorModalBody() {
  const bodyEl = document.getElementById('modal-sector-body');
  const d = rsState.detailData;
  if (!bodyEl || !d) return;
  const s = d.sector;
  const c = d.consistency || {};
  const conc = d.concentration || {};

  const consText = (win, obj) => obj
    ? `${obj.positive}/${obj.sessions} positive (${obj.pct}%)`
    : 'N/A';

  bodyEl.innerHTML = `
    <!-- A. Sector Summary -->
    <div class="p-4 rounded-xl bg-dark-bg/70 border border-dark-border flex flex-col gap-3">
      <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-xs">
        <div class="p-2.5 rounded-lg bg-dark-card border border-dark-border"><div class="text-[10px] text-slate-400">Current RS</div><div class="font-mono font-bold text-white text-sm">${s.currentRS.toFixed(2)}</div></div>
        <div class="p-2.5 rounded-lg bg-dark-card border border-dark-border"><div class="text-[10px] text-slate-400">Daily Δ</div><div class="text-sm">${fmtDeltaHtml(s.dailyDelta)}</div></div>
        <div class="p-2.5 rounded-lg bg-dark-card border border-dark-border"><div class="text-[10px] text-slate-400">Weekly Δ (5D)</div><div class="text-sm">${fmtDeltaHtml(s.weeklyDelta)}</div></div>
        <div class="p-2.5 rounded-lg bg-dark-card border border-dark-border"><div class="text-[10px] text-slate-400">Monthly Δ (21D)</div><div class="text-sm">${fmtDeltaHtml(s.monthlyDelta)}</div></div>
        <div class="p-2.5 rounded-lg bg-dark-card border border-dark-border"><div class="text-[10px] text-slate-400">5D Accel</div><div class="text-sm">${fmtDeltaHtml(s.acceleration)}</div></div>
        <div class="p-2.5 rounded-lg bg-dark-card border border-dark-border"><div class="text-[10px] text-slate-400">Daily Part %</div><div class="font-mono font-bold text-slate-200 text-sm">${typeof s.dailyParticipationPct === 'number' ? s.dailyParticipationPct.toFixed(0) + '%' : 'N/A'}</div></div>
        <div class="p-2.5 rounded-lg bg-dark-card border border-dark-border"><div class="text-[10px] text-slate-400">Weekly Part %</div><div class="font-mono font-bold text-slate-200 text-sm">${typeof s.weeklyParticipationPct === 'number' ? s.weeklyParticipationPct.toFixed(0) + '%' : 'N/A'}</div></div>
      </div>
      <div class="text-xs text-slate-200 leading-relaxed">
        <strong class="text-emerald-300">${escapeHtml(s.interpretation?.label || 'Summary')}:</strong> ${escapeHtml(s.interpretation?.text || '')}
      </div>
    </div>

    <!-- B. 60-Session Historical RS Chart -->
    <div class="p-4 rounded-xl bg-dark-bg/70 border border-dark-border flex flex-col gap-2.5">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h4 class="text-xs font-bold uppercase tracking-wider text-slate-300">Historical Sector RS (Latest ${d.history.length} Sessions)</h4>
          <p class="text-[11px] text-slate-400">${escapeHtml(d.chartNarrative)}</p>
        </div>
        <div class="flex items-center gap-3 text-xs">
          <label class="flex items-center gap-1.5 cursor-pointer text-slate-300">
            <input type="checkbox" ${rsState.showMa5 ? 'checked' : ''} onchange="rsState.showMa5=this.checked; drawSectorHistoryChart();" class="rounded bg-dark-card border-slate-600" />
            <span class="text-sky-300">5D MA</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer text-slate-300">
            <input type="checkbox" ${rsState.showMa21 ? 'checked' : ''} onchange="rsState.showMa21=this.checked; drawSectorHistoryChart();" class="rounded bg-dark-card border-slate-600" />
            <span class="text-amber-300">21D MA</span>
          </label>
        </div>
      </div>
      <div class="w-full h-[210px] bg-dark-card rounded-xl border border-dark-border overflow-hidden">
        <canvas id="modal-sector-chart" class="w-full h-full block"></canvas>
      </div>
    </div>

    <!-- H & I: Concentration & Consistency -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div class="p-4 rounded-xl bg-dark-bg/70 border border-dark-border flex flex-col gap-2">
        <h4 class="text-xs font-bold uppercase tracking-wider text-slate-300">Section H · Leadership Concentration</h4>
        <p class="text-xs text-slate-300">${escapeHtml(conc.text || 'Insufficient data.')}</p>
        ${conc.available ? `
          <div class="grid grid-cols-3 gap-2 text-[11px] font-mono mt-1">
            <div class="p-2 rounded bg-dark-card border border-dark-border"><div class="text-slate-400 text-[10px]">Top 5 Avg Δ</div><div class="text-emerald-400 font-bold">+${conc.avgTop5.toFixed(2)}</div></div>
            <div class="p-2 rounded bg-dark-card border border-dark-border"><div class="text-slate-400 text-[10px]">Rest Avg Δ</div><div class="${conc.avgRest >= 0 ? 'text-emerald-300' : 'text-rose-400'} font-bold">${conc.avgRest >= 0 ? '+' : ''}${conc.avgRest.toFixed(2)}</div></div>
            <div class="p-2 rounded bg-dark-card border border-dark-border"><div class="text-slate-400 text-[10px]">% Improving</div><div class="text-sky-300 font-bold">${conc.pctImproving}%</div></div>
          </div>
        ` : ''}
      </div>

      <div class="p-4 rounded-xl bg-dark-bg/70 border border-dark-border flex flex-col gap-2">
        <h4 class="text-xs font-bold uppercase tracking-wider text-slate-300">Section I · RS Consistency / Persistence</h4>
        <p class="text-[11px] text-slate-400">Counts sessions where the sector's RS score rose vs the prior session (not price return).</p>
        <div class="grid grid-cols-3 gap-2 text-[11px] font-mono mt-1">
          <div class="p-2 rounded bg-dark-card border border-dark-border"><div class="text-slate-400 text-[10px]">Last 5 Sessions</div><div class="text-white font-bold">${consText(5, c.s5)}</div></div>
          <div class="p-2 rounded bg-dark-card border border-dark-border"><div class="text-slate-400 text-[10px]">Last 10 Sessions</div><div class="text-white font-bold">${consText(10, c.s10)}</div></div>
          <div class="p-2 rounded bg-dark-card border border-dark-border"><div class="text-slate-400 text-[10px]">Last 21 Sessions</div><div class="text-white font-bold">${consText(21, c.s21)}</div></div>
        </div>
      </div>
    </div>

    <!-- C. Constituent Stock Leaderboard -->
    <div class="p-4 rounded-xl bg-dark-bg/70 border border-dark-border flex flex-col gap-3">
      <div class="flex items-center justify-between flex-wrap gap-2">
        <h4 class="text-xs font-bold uppercase tracking-wider text-slate-300">Constituent Stock Leaderboard (${d.constituents.length} Stocks)</h4>
        <div class="flex items-center gap-1.5 flex-wrap text-[11px]" id="modal-constituent-filters">
          ${[
            ['all', 'All'],
            ['rs80', 'RS > 80'],
            ['daily_up', 'Daily RS Improving'],
            ['weekly_up', 'Weekly RS Improving'],
            ['monthly_up', 'Monthly RS Improving']
          ].map(([k, lbl]) => `<button type="button" onclick="setConstituentFilter('${k}')" class="px-2 py-1 rounded border cursor-pointer ${rsState.constituentFilter === k ? 'bg-emerald-600 text-white border-emerald-500' : 'bg-dark-card text-slate-300 border-dark-border'}">${lbl}</button>`).join('')}
        </div>
      </div>
      <div class="overflow-x-auto max-h-[300px] rs-scroll border border-dark-border rounded-xl">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="bg-dark-card sticky top-0 text-[10px] uppercase text-slate-400 border-b border-dark-border">
            <tr>
              <th class="py-2 px-3">Stock</th>
              <th class="py-2 px-2 text-right">RS</th>
              <th class="py-2 px-2 text-right">Daily RS Δ</th>
              <th class="py-2 px-2 text-right">Weekly RS Δ</th>
              <th class="py-2 px-2 text-right">Monthly RS Δ</th>
              <th class="py-2 px-2 text-right">Price (₹)</th>
              <th class="py-2 px-2 text-right">1D Chg %</th>
            </tr>
          </thead>
          <tbody id="modal-constituents-tbody" class="divide-y divide-dark-border/40"></tbody>
        </table>
      </div>
    </div>
  `;

  drawSectorHistoryChart();
  renderConstituentsTable();
}

function setConstituentFilter(f) {
  rsState.constituentFilter = f;
  renderSectorModalBody();
}

function renderConstituentsTable() {
  const tbody = document.getElementById('modal-constituents-tbody');
  const list = rsState.detailData?.constituents || [];
  if (!tbody) return;

  const filtered = list.filter(st => {
    if (rsState.constituentFilter === 'rs80') return (st.rs ?? 0) >= 80;
    if (rsState.constituentFilter === 'daily_up') return (st.dailyDelta ?? -1) > 0;
    if (rsState.constituentFilter === 'weekly_up') return (st.weeklyDelta ?? -1) > 0;
    if (rsState.constituentFilter === 'monthly_up') return (st.monthlyDelta ?? -1) > 0;
    return true;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" class="py-8 text-center text-slate-500">No constituent stocks match this filter (or historical stock RS snapshots are still accumulating).</td></tr>';
    return;
  }

  tbody.innerHTML = filtered.map(st => `
    <tr class="hover:bg-dark-accent/40">
      <td class="py-2 px-3">
        <a href="/screener?symbol=${encodeURIComponent(st.symbol)}" target="_blank" class="font-mono font-bold text-sky-300 hover:text-white">${escapeHtml(st.symbol)}</a>
        <div class="text-[10px] text-slate-400 truncate max-w-[180px]">${escapeHtml(st.name)}</div>
      </td>
      <td class="py-2 px-2 text-right font-mono font-bold text-white">${st.rs != null ? st.rs.toFixed(1) : 'N/A'}</td>
      <td class="py-2 px-2 text-right">${fmtDeltaHtml(st.dailyDelta)}</td>
      <td class="py-2 px-2 text-right">${fmtDeltaHtml(st.weeklyDelta)}</td>
      <td class="py-2 px-2 text-right">${fmtDeltaHtml(st.monthlyDelta)}</td>
      <td class="py-2 px-2 text-right font-mono text-slate-200">${st.price != null ? '₹' + st.price.toFixed(2) : '--'}</td>
      <td class="py-2 px-2 text-right font-mono ${st.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${st.changePercent != null ? (st.changePercent >= 0 ? '+' : '') + st.changePercent.toFixed(2) + '%' : '--'}</td>
    </tr>
  `).join('');
}

function drawSectorHistoryChart() {
  const canvas = document.getElementById('modal-sector-chart');
  const hist = rsState.detailData?.history || [];
  if (!canvas || hist.length === 0) return;

  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(300, Math.floor(rect.width));
  const h = Math.max(180, Math.floor(rect.height));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 38, r: 16, t: 16, b: 24 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  const xAt = (i) => hist.length === 1 ? pad.l + plotW / 2 : pad.l + (i / (hist.length - 1)) * plotW;
  const yAt = (v) => pad.t + ((100 - Math.max(0, Math.min(100, v))) / 100) * plotH;

  // Reference lines at 50 and 80
  [50, 80].forEach(ref => {
    const y = yAt(ref);
    ctx.strokeStyle = ref === 80 ? 'rgba(16, 185, 129, 0.35)' : 'rgba(148, 163, 184, 0.35)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pad.l, y);
    ctx.lineTo(pad.l + plotW, y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(String(ref), pad.l - 5, y + 3);
  });

  const drawLine = (key, color, width = 2) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let started = false;
    hist.forEach((pt, i) => {
      if (typeof pt[key] !== 'number') return;
      const x = xAt(i);
      const y = yAt(pt[key]);
      if (!started) { ctx.moveTo(x, y); started = true; }
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };

  if (rsState.showMa21) drawLine('ma21', '#f59e0b', 1.5);
  if (rsState.showMa5) drawLine('ma5', '#38bdf8', 1.5);
  drawLine('rs', '#10b981', 2.2);

  // X-axis first & last date
  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(formatDateDMY(hist[0].date), pad.l, h - 6);
  ctx.textAlign = 'right';
  ctx.fillText(formatDateDMY(hist[hist.length - 1].date), w - pad.r, h - 6);
}

window.addEventListener('resize', () => {
  if (rsState.detailData && !document.getElementById('rs-sector-modal')?.classList.contains('hidden')) {
    drawSectorHistoryChart();
  }
});

document.addEventListener('DOMContentLoaded', () => {
  loadRsIntelligence();
});
