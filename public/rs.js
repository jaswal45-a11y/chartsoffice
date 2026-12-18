'use strict';

const rsState = {
  data: null,
  sortField: 'weeklyDelta',
  sortAsc: false,
  expandedSector: null,
  detailCache: new Map(),
  stockSortField: 'rs',
  stockSortAsc: false,
  stockSearch: ''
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

function fmtDeltaHtml(val) {
  if (typeof val !== 'number' || isNaN(val)) {
    return '<span class="text-slate-500 font-mono">N/A</span>';
  }
  if (Math.abs(val) < 0.05) {
    return `<span class="text-slate-400 font-mono">${val.toFixed(1)}</span>`;
  }
  if (val > 0) {
    return `<span class="text-emerald-400 font-mono font-semibold">+${val.toFixed(1)}</span>`;
  }
  return `<span class="text-rose-400 font-mono font-semibold">${val.toFixed(1)}</span>`;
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

async function loadRsIntelligence() {
  const btn = document.getElementById('btn-refresh-rs');
  if (btn) btn.disabled = true;
  try {
    const res = await fetch('/api/rs/intelligence');
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load Sector RS');
    rsState.data = data;
    rsState.detailCache.clear();

    const sessBadge = document.getElementById('rs-session-badge');
    if (sessBadge) sessBadge.textContent = `Session: ${formatDateDMY(data.latestDate)} (${data.sessionsCount}d)`;

    const s3 = data.summary3 || {};
    const mi = data.marketInsights || {};
    document.getElementById('sum-improving').textContent = s3.improving ?? '--';
    document.getElementById('sum-declining').textContent = s3.declining ?? '--';
    document.getElementById('sum-neutral').textContent = s3.neutral ?? '--';
    document.getElementById('sum-established').textContent = mi.summaryCounts?.establishedLeaders ?? '--';
    document.getElementById('sum-emerging').textContent = mi.summaryCounts?.emerging ?? '--';
    document.getElementById('sum-interpretation').textContent = s3.interpretation || '';

    renderMarketInsights(mi);
    renderLeaderboard();
    if (window.lucide) lucide.createIcons();
  } catch (err) {
    console.error('[RS]', err);
    const tbody = document.getElementById('rs-leaderboard-tbody');
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" class="py-10 text-center text-rose-400">${escapeHtml(err.message)}</td></tr>`;
  } finally {
    if (btn) btn.disabled = false;
  }
}

function renderMarketInsights(mi) {
  const obsEl = document.getElementById('insights-observations');
  const themesEl = document.getElementById('insights-themes');
  const horizonsEl = document.getElementById('insights-horizons');
  const missingEl = document.getElementById('insights-missing-note');

  if (missingEl) {
    missingEl.textContent = mi.missingHistoryNote ? `Note: ${mi.missingHistoryNote}` : '';
  }

  if (obsEl) {
    const obs = mi.observations || [];
    obsEl.innerHTML = obs.length === 0
      ? '<div class="text-slate-500 text-[11px]">Insufficient historical RS snapshots for observations.</div>'
      : obs.map(o => `
          <button type="button" onclick="focusSectorFromInsight('${escapeHtml(o.sector)}')" class="text-left p-2 rounded-lg bg-dark-bg/70 border border-dark-border hover:border-slate-500 transition-colors cursor-pointer leading-snug">
            <span class="inline-block w-1.5 h-1.5 rounded-full mr-1.5 ${o.tone === 'dark-green' ? 'bg-emerald-400' : (o.tone === 'light-green' ? 'bg-emerald-300' : (o.tone === 'amber' ? 'bg-amber-400' : (o.tone === 'red' ? 'bg-rose-400' : 'bg-sky-400')))}"></span>
            <span class="text-slate-200 text-[11px]">${escapeHtml(o.text)}</span>
          </button>
        `).join('');
  }

  if (themesEl) {
    const tb = mi.themeBuckets || {};
    const defs = [
      { key: 'Emerging Strength', cls: 'border-emerald-400/35 text-emerald-300' },
      { key: 'Established Leaders', cls: 'border-emerald-500/50 text-emerald-300' },
      { key: 'Weakening Leaders', cls: 'border-amber-500/40 text-amber-300' },
      { key: 'Potential Recovery', cls: 'border-sky-500/35 text-sky-300' },
      { key: 'Persistent Laggards', cls: 'border-rose-500/35 text-rose-300' }
    ];
    themesEl.innerHTML = defs.map(d => {
      const items = tb[d.key] || [];
      return `
        <div class="p-2 rounded-lg bg-dark-bg/60 border border-dark-border flex flex-col gap-1">
          <div class="flex items-center justify-between text-[10px] font-bold">
            <span class="${d.cls.split(' ')[1]}">${d.key}</span>
            <span class="font-mono text-slate-400">${items.length}</span>
          </div>
          <div class="flex flex-wrap gap-1">
            ${items.length === 0
              ? '<span class="text-[10px] text-slate-500">None</span>'
              : items.slice(0, 4).map(it => `<button type="button" onclick="focusSectorFromInsight('${escapeHtml(it.sectorName)}')" title="${escapeHtml(it.reason + ' (' + it.periods + ')')}" class="px-1.5 py-0.5 rounded bg-dark-card border ${d.cls} text-[10px] font-semibold hover:bg-dark-accent cursor-pointer">${escapeHtml(it.sectorName)}</button>`).join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  if (horizonsEl) {
    const hb = mi.horizonBuckets || {};
    const hDefs = [
      { key: 'Short-Term', label: 'Short-Term (1W)', cls: 'text-sky-300 border-sky-500/30 bg-sky-500/10' },
      { key: 'Medium-Term', label: 'Medium-Term (1M+1W)', cls: 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10' },
      { key: 'Long-Term', label: 'Long-Term (3M+1M)', cls: 'text-emerald-200 border-emerald-400/40 bg-emerald-900/30' }
    ];
    horizonsEl.innerHTML = hDefs.map(h => {
      const list = hb[h.key] || [];
      const chips = list.slice(0, 4).map(it => `<button type="button" onclick="focusSectorFromInsight('${escapeHtml(it.sectorName)}')" title="${escapeHtml(it.reason)}" class="underline decoration-dotted hover:text-white cursor-pointer">${escapeHtml(it.sectorName)}</button>`).join(', ');
      return `<div class="px-2 py-1 rounded-lg border ${h.cls} text-[10px]"><strong>${h.label}:</strong> ${chips || '<span class="text-slate-400">N/A (history accumulating)</span>'}</div>`;
    }).join('');
  }
}

function focusSectorFromInsight(sectorName) {
  if (!sectorName) return;
  if (rsState.expandedSector !== sectorName) {
    toggleSectorRow(sectorName);
  }
  setTimeout(() => {
    const el = document.querySelector(`[onclick="toggleSectorRow('${sectorName.replace(/'/g, "\\'")}')"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, 80);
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
  const countBadge = document.getElementById('rs-sector-count-badge');
  if (!tbody || !rsState.data) return;

  const q = (document.getElementById('rs-leaderboard-search')?.value || '').trim().toLowerCase();
  const list = [...(rsState.data.sectors || [])].filter(s => !q || s.sectorName.toLowerCase().includes(q));
  if (countBadge) countBadge.textContent = `${list.length} Sectors`;

  const sf = rsState.sortField;
  const asc = rsState.sortAsc;
  list.sort((a, b) => {
    if (sf === 'sectorName') {
      return asc ? a.sectorName.localeCompare(b.sectorName) : b.sectorName.localeCompare(a.sectorName);
    }
    const va = typeof a[sf] === 'number' ? a[sf] : (asc ? 999999 : -999999);
    const vb = typeof b[sf] === 'number' ? b[sf] : (asc ? 999999 : -999999);
    return asc ? va - vb : vb - va;
  });

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="6" class="py-10 text-center text-slate-500">No sectors match your search.</td></tr>';
    return;
  }

  tbody.innerHTML = list.map(s => {
    const isOpen = rsState.expandedSector === s.sectorName;
    const interp = s.interpretation || {};
    const badgeCls = getToneClasses(interp.tone);

    const mainRow = `
      <tr onclick="toggleSectorRow('${escapeHtml(s.sectorName)}')" class="cursor-pointer transition-colors ${isOpen ? 'bg-emerald-500/10 border-l-2 border-emerald-400' : 'hover:bg-dark-accent/40'}">
        <td class="py-2.5 px-3">
          <div class="flex items-center gap-2">
            <span class="text-slate-400 text-[10px] font-mono">${isOpen ? '▼' : '▶'}</span>
            <div>
              <div class="font-bold text-white">${escapeHtml(s.sectorName)}</div>
              <div class="text-[10px] text-slate-400 font-mono">${s.validStocks}/${s.totalStocks} stocks</div>
            </div>
          </div>
        </td>
        <td class="py-2.5 px-2.5 text-right font-mono font-bold text-slate-100">${s.currentRS.toFixed(1)}</td>
        <td class="py-2.5 px-2.5 text-right">${fmtDeltaHtml(s.dailyDelta)}</td>
        <td class="py-2.5 px-2.5 text-right">${fmtDeltaHtml(s.weeklyDelta)}</td>
        <td class="py-2.5 px-2.5 text-right">${fmtDeltaHtml(s.monthlyDelta)}</td>
        <td class="py-2.5 px-3">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="px-1.5 py-0.5 rounded text-[10px] font-bold border ${badgeCls}" title="${escapeHtml(interp.why || '')}">${escapeHtml(interp.label || '')}</span>
            <span class="text-[11px] text-slate-300">${escapeHtml(interp.text || '')}</span>
          </div>
        </td>
      </tr>
    `;

    if (!isOpen) return mainRow;

    const detail = rsState.detailCache.get(s.sectorName);
    const expandedRow = `
      <tr class="bg-dark-bg/85">
        <td colspan="6" class="p-4 border-t border-b border-emerald-500/30">
          ${detail ? renderExpandedSectorHtml(detail) : '<div class="py-6 text-center text-xs text-slate-400">Loading constituent stocks...</div>'}
        </td>
      </tr>
    `;
    return mainRow + expandedRow;
  }).join('');

  if (rsState.expandedSector && rsState.detailCache.has(rsState.expandedSector)) {
    drawInlineSectorChart(rsState.detailCache.get(rsState.expandedSector).history || []);
  }
}

async function toggleSectorRow(sectorName) {
  if (rsState.expandedSector === sectorName) {
    rsState.expandedSector = null;
    renderLeaderboard();
    return;
  }

  rsState.expandedSector = sectorName;
  rsState.stockSortField = 'rs';
  rsState.stockSortAsc = false;
  rsState.stockSearch = '';
  renderLeaderboard();

  if (!rsState.detailCache.has(sectorName)) {
    try {
      const res = await fetch(`/api/rs/sector/${encodeURIComponent(sectorName)}`);
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Failed to load constituents');
      rsState.detailCache.set(sectorName, data);
      if (rsState.expandedSector === sectorName) {
        renderLeaderboard();
      }
    } catch (err) {
      if (rsState.expandedSector === sectorName) {
        rsState.detailCache.set(sectorName, { error: err.message });
        renderLeaderboard();
      }
    }
  }
}

function sortStocksInSector(field) {
  if (rsState.stockSortField === field) rsState.stockSortAsc = !rsState.stockSortAsc;
  else {
    rsState.stockSortField = field;
    rsState.stockSortAsc = field === 'symbol';
  }
  renderLeaderboard();
}

function onConstituentSearchInput(val) {
  rsState.stockSearch = val || '';
  const tbody = document.getElementById('expanded-constituents-tbody');
  const detail = rsState.detailCache.get(rsState.expandedSector);
  if (tbody && detail && detail.constituents) {
    tbody.innerHTML = buildConstituentRowsHtml(detail.constituents);
  }
}

function buildConstituentRowsHtml(allStocks) {
  const q = rsState.stockSearch.trim().toLowerCase();
  const list = allStocks.filter(st => {
    if (!q) return true;
    return st.symbol.toLowerCase().includes(q) || (st.name && st.name.toLowerCase().includes(q));
  });

  const sf = rsState.stockSortField;
  const asc = rsState.stockSortAsc;
  list.sort((a, b) => {
    if (sf === 'symbol') {
      return asc ? a.symbol.localeCompare(b.symbol) : b.symbol.localeCompare(a.symbol);
    }
    const va = typeof a[sf] === 'number' ? a[sf] : (asc ? 999999 : -999999);
    const vb = typeof b[sf] === 'number' ? b[sf] : (asc ? 999999 : -999999);
    return asc ? va - vb : vb - va;
  });

  if (list.length === 0) {
    return '<tr><td colspan="5" class="py-6 text-center text-slate-500">No constituent stocks match your search.</td></tr>';
  }

  return list.map(st => `
    <tr class="hover:bg-dark-accent/40">
      <td class="py-2 px-3">
        <a href="/screener?symbol=${encodeURIComponent(st.symbol)}" target="_blank" class="font-mono font-bold text-sky-300 hover:text-white">${escapeHtml(st.symbol)}</a>
        <span class="ml-2 text-[10px] text-slate-400">${escapeHtml(st.name)}</span>
      </td>
      <td class="py-2 px-2.5 text-right font-mono font-bold ${st.rs >= 80 ? 'text-emerald-400' : 'text-white'}">${st.rs != null ? st.rs : 'N/A'}</td>
      <td class="py-2 px-2.5 text-right">${fmtDeltaHtml(st.dailyDelta)}</td>
      <td class="py-2 px-2.5 text-right">${fmtDeltaHtml(st.weeklyDelta)}</td>
      <td class="py-2 px-2.5 text-right">${fmtDeltaHtml(st.monthlyDelta)}</td>
    </tr>
  `).join('');
}

function renderExpandedSectorHtml(detail) {
  if (detail.error) {
    return `<div class="py-4 text-center text-xs text-rose-400">${escapeHtml(detail.error)}</div>`;
  }
  const s = detail.sector;
  const all = detail.constituents || [];
  const totalCount = all.length;
  const rsAbove80Count = all.filter(x => typeof x.rs === 'number' && x.rs > 80).length;
  const improving1WCount = all.filter(x => typeof x.weeklyDelta === 'number' && x.weeklyDelta > 0).length;
  const has1W = all.some(x => typeof x.weeklyDelta === 'number');

  return `
    <div class="flex flex-col gap-3">
      <!-- Expanded Header & Metrics -->
      <div class="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <div class="text-xs font-bold text-white">${escapeHtml(s.sectorName)} — All Constituent Stocks</div>
          <div class="text-[11px] font-mono text-slate-300 mt-0.5">
            Total stocks: <strong class="text-white">${totalCount}</strong>
            <span class="text-slate-600 mx-1.5">|</span>
            RS above 80: <strong class="text-emerald-400">${rsAbove80Count}</strong>
            <span class="text-slate-600 mx-1.5">|</span>
            Improving 1W: <strong class="text-sky-300">${has1W ? improving1WCount : 'N/A'}</strong>
          </div>
        </div>
        <input type="text" value="${escapeHtml(rsState.stockSearch)}" oninput="onConstituentSearchInput(this.value)" placeholder="Search symbol..." class="px-2.5 py-1.5 w-44 bg-dark-card border border-dark-border rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500" />
      </div>

      <!-- Simple Historical Sector RS Chart -->
      <div class="bg-dark-card border border-dark-border rounded-xl p-2.5">
        <div class="flex items-center justify-between text-[10px] text-slate-400 mb-1">
          <span>Historical Sector RS (${(detail.history || []).length} sessions · dashed lines at 50 &amp; 80)</span>
          <span class="text-slate-300">${escapeHtml(detail.chartNarrative || '')}</span>
        </div>
        <div class="w-full h-[130px]">
          <canvas id="inline-sector-rs-chart" class="w-full h-full block"></canvas>
        </div>
      </div>

      <!-- All Constituent Stocks Table -->
      <div class="overflow-x-auto max-h-[420px] rs-scroll border border-dark-border rounded-xl bg-dark-card">
        <table class="w-full text-left text-xs border-collapse">
          <thead class="bg-dark-bg sticky top-0 text-[10px] uppercase text-slate-400 border-b border-dark-border">
            <tr>
              <th class="py-2 px-3 cursor-pointer hover:text-white select-none" onclick="sortStocksInSector('symbol')">Symbol ⇅</th>
              <th class="py-2 px-2.5 text-right cursor-pointer hover:text-white select-none" onclick="sortStocksInSector('rs')">Stock RS ⇅</th>
              <th class="py-2 px-2.5 text-right cursor-pointer hover:text-white select-none" onclick="sortStocksInSector('dailyDelta')">1D Δ ⇅</th>
              <th class="py-2 px-2.5 text-right cursor-pointer hover:text-white select-none" onclick="sortStocksInSector('weeklyDelta')">1W Δ ⇅</th>
              <th class="py-2 px-2.5 text-right cursor-pointer hover:text-white select-none" onclick="sortStocksInSector('monthlyDelta')">1M Δ ⇅</th>
            </tr>
          </thead>
          <tbody id="expanded-constituents-tbody" class="divide-y divide-dark-border/40">
            ${buildConstituentRowsHtml(all)}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

function drawInlineSectorChart(hist) {
  const canvas = document.getElementById('inline-sector-rs-chart');
  if (!canvas || hist.length === 0) return;

  const rect = canvas.parentElement.getBoundingClientRect();
  const w = Math.max(280, Math.floor(rect.width));
  const h = Math.max(110, Math.floor(rect.height));
  const dpr = window.devicePixelRatio || 1;
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width = `${w}px`;
  canvas.style.height = `${h}px`;

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  const pad = { l: 32, r: 12, t: 10, b: 20 };
  const plotW = w - pad.l - pad.r;
  const plotH = h - pad.t - pad.b;

  const xAt = (i) => hist.length === 1 ? pad.l + plotW / 2 : pad.l + (i / (hist.length - 1)) * plotW;
  const yAt = (v) => pad.t + ((100 - Math.max(0, Math.min(100, v))) / 100) * plotH;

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
    ctx.fillText(String(ref), pad.l - 4, y + 3);
  });

  ctx.strokeStyle = '#10b981';
  ctx.lineWidth = 2;
  ctx.beginPath();
  hist.forEach((pt, i) => {
    const x = xAt(i);
    const y = yAt(pt.rs);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '10px monospace';
  ctx.textAlign = 'left';
  ctx.fillText(formatDateDMY(hist[0].date), pad.l, h - 4);
  ctx.textAlign = 'right';
  ctx.fillText(formatDateDMY(hist[hist.length - 1].date), w - pad.r, h - 4);
}

window.addEventListener('resize', () => {
  if (rsState.expandedSector && rsState.detailCache.has(rsState.expandedSector)) {
    drawInlineSectorChart(rsState.detailCache.get(rsState.expandedSector).history || []);
  }
});

document.addEventListener('DOMContentLoaded', () => {
  loadRsIntelligence();
});
