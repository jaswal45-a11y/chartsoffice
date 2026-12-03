/**
 * Shared Google Fonts Developer API Picker, Live Preview & Settings Manager
 * Works across index.html and analytics.html via CSS variables (--font-sans, --font-mono).
 */
(function () {
  const DEFAULT_SANS = 'Plus Jakarta Sans';
  const DEFAULT_MONO = 'JetBrains Mono';
  const DEFAULT_SCALE = '100';

  const loadedFonts = new Set(['Plus Jakarta Sans', 'Inter', 'JetBrains Mono']);
  let catalogFonts = [];
  let catalogSource = 'curated-fallback';
  let hasApiKey = false;
  let activeTarget = 'sans'; // 'sans' | 'mono'
  let activeCategory = 'all';
  let searchQuery = '';
  let draftSans = localStorage.getItem('sangam_font_sans') || DEFAULT_SANS;
  let draftMono = localStorage.getItem('sangam_font_mono') || DEFAULT_MONO;
  let draftScale = localStorage.getItem('sangam_font_scale') || DEFAULT_SCALE;

  function loadGoogleFontStylesheet(family) {
    if (!family || loadedFonts.has(family)) return;
    loadedFonts.add(family);
    const id = 'gf-link-' + family.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;500;600;700&display=swap`;
    document.head.appendChild(link);
  }

  function applyFontSettings(sansFamily, monoFamily, scalePct) {
    const sans = sansFamily || DEFAULT_SANS;
    const mono = monoFamily || DEFAULT_MONO;
    const scale = Number(scalePct) || 100;

    loadGoogleFontStylesheet(sans);
    loadGoogleFontStylesheet(mono);

    const root = document.documentElement;
    root.style.setProperty('--font-sans', `'${sans}', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif`);
    root.style.setProperty('--font-mono', `'${mono}', monospace`);
    root.style.fontSize = `${scale}%`;
    if (document.body) {
      document.body.style.fontFamily = `var(--font-sans)`;
    }
  }

  // Apply saved preferences immediately on load
  applyFontSettings(draftSans, draftMono, draftScale);

  function injectDropdownTrigger() {
    const dropdown = document.getElementById('theme-menu-dropdown');
    if (!dropdown || document.getElementById('btn-open-font-settings')) return;

    const divider = document.createElement('div');
    divider.className = 'my-1 border-t border-slate-700/50';

    const btn = document.createElement('button');
    btn.id = 'btn-open-font-settings';
    btn.type = 'button';
    btn.className = 'w-full px-2.5 py-1.5 rounded-lg text-xs font-medium text-left flex items-center justify-between hover:bg-slate-500/15 cursor-pointer transition-colors text-emerald-400';
    btn.innerHTML = `<span class="flex items-center gap-2"><span>🔤</span><span>Fonts &amp; Typography</span></span><span class="text-[10px] opacity-75">API</span>`;
    btn.onclick = (e) => {
      e.stopPropagation();
      dropdown.classList.add('hidden');
      openFontSettingsModal();
    };

    dropdown.appendChild(divider);
    dropdown.appendChild(btn);
  }

  function ensureModalExists() {
    if (document.getElementById('font-settings-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'font-settings-modal';
    modal.className = 'fixed inset-0 z-[90] bg-black/75 backdrop-blur-sm hidden items-center justify-center p-4';
    modal.innerHTML = `
      <div class="w-full max-w-2xl bg-dark-card border border-dark-border rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]" onclick="event.stopPropagation()">
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-dark-border bg-dark-bg/60">
          <div class="flex items-center gap-2.5">
            <span class="text-lg">🔤</span>
            <div>
              <h3 class="text-sm font-bold text-white">Typography &amp; Google Fonts</h3>
              <p class="text-[11px] text-slate-400">Pick &amp; preview fonts dynamically via Google Fonts Developer API</p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span id="gf-source-badge" class="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Loading...</span>
            <button type="button" onclick="closeFontSettingsModal()" class="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-dark-accent cursor-pointer">✕</button>
          </div>
        </div>

        <div class="p-4 flex flex-col gap-3.5 overflow-y-auto">
          <!-- Target Tabs (UI Font vs Mono Font) & Scale -->
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center bg-dark-bg p-1 rounded-xl border border-dark-border text-xs">
              <button type="button" id="gf-tab-sans" onclick="window.__gfSetTarget('sans')" class="px-3 py-1.5 rounded-lg font-semibold bg-emerald-600 text-white cursor-pointer transition-all">
                UI Font: <span id="gf-label-sans" class="font-normal opacity-90">${draftSans}</span>
              </button>
              <button type="button" id="gf-tab-mono" onclick="window.__gfSetTarget('mono')" class="px-3 py-1.5 rounded-lg font-semibold text-slate-400 hover:text-white cursor-pointer transition-all">
                Numbers / Mono: <span id="gf-label-mono" class="font-normal opacity-90">${draftMono}</span>
              </button>
            </div>

            <div class="flex items-center gap-1.5 text-xs">
              <span class="text-slate-400 text-[11px]">Size:</span>
              <select id="gf-scale-select" onchange="window.__gfSetScale(this.value)" class="px-2 py-1 rounded-lg bg-dark-bg border border-dark-border text-slate-200 text-xs focus:outline-none focus:border-emerald-500 cursor-pointer">
                <option value="90">90%</option>
                <option value="95">95%</option>
                <option value="100">100% (Default)</option>
                <option value="105">105%</option>
                <option value="110">110%</option>
              </select>
            </div>
          </div>

          <!-- Live Preview Card -->
          <div id="gf-live-preview" class="p-3.5 rounded-xl bg-dark-bg border border-dark-border flex flex-col gap-1.5">
            <div class="flex items-center justify-between">
              <span class="text-[10px] uppercase tracking-wider font-bold text-slate-500">Live Preview</span>
              <span class="text-[11px] text-emerald-400 font-semibold" id="gf-preview-names">${draftSans} + ${draftMono}</span>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 pt-1" id="gf-preview-sans-area">
              <div>
                <div class="text-sm font-bold text-white">RELIANCE • Reliance Industries Limited</div>
                <div class="text-xs text-slate-400">Clean Operating Universe · Institutional Momentum Scan</div>
              </div>
              <div class="flex items-center gap-3" id="gf-preview-mono-area">
                <span class="text-sm font-bold text-emerald-400">₹2,945.60</span>
                <span class="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-xs font-semibold">+1.84%</span>
                <span class="text-xs text-slate-300">RSI 64.2 • RVOL 2.1x</span>
              </div>
            </div>
          </div>

          <!-- Search & Category Filter -->
          <div class="flex flex-wrap items-center gap-2">
            <input type="text" id="gf-search-input" oninput="window.__gfSearch(this.value)" placeholder="Search Google Fonts (e.g. Inter, Poppins, Fira Code)..."
              class="flex-1 min-w-[180px] px-3 py-1.5 text-xs bg-dark-bg border border-dark-border rounded-xl text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500">
            <div class="flex items-center gap-1 text-[11px]" id="gf-category-pills">
              <button type="button" data-cat="all" onclick="window.__gfSetCategory('all')" class="gf-cat-btn px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer">All</button>
              <button type="button" data-cat="sans-serif" onclick="window.__gfSetCategory('sans-serif')" class="gf-cat-btn px-2.5 py-1 rounded-lg bg-dark-bg text-slate-400 hover:text-white border border-dark-border cursor-pointer">Sans</button>
              <button type="button" data-cat="monospace" onclick="window.__gfSetCategory('monospace')" class="gf-cat-btn px-2.5 py-1 rounded-lg bg-dark-bg text-slate-400 hover:text-white border border-dark-border cursor-pointer">Mono</button>
              <button type="button" data-cat="serif" onclick="window.__gfSetCategory('serif')" class="gf-cat-btn px-2.5 py-1 rounded-lg bg-dark-bg text-slate-400 hover:text-white border border-dark-border cursor-pointer">Serif</button>
              <button type="button" data-cat="display" onclick="window.__gfSetCategory('display')" class="gf-cat-btn px-2.5 py-1 rounded-lg bg-dark-bg text-slate-400 hover:text-white border border-dark-border cursor-pointer">Display</button>
            </div>
          </div>

          <!-- Font Grid -->
          <div id="gf-font-list" class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
            <div class="col-span-full text-center text-xs text-slate-400 py-6">Loading fonts...</div>
          </div>

          <!-- Optional Google Fonts Developer API Key Config -->
          <details class="text-xs bg-dark-bg/50 border border-dark-border rounded-xl px-3 py-2">
            <summary class="cursor-pointer text-slate-400 hover:text-slate-200 font-medium select-none">
              Google Fonts Developer API Key (Admin) — unlock full 1,600+ live font catalog
            </summary>
            <div class="mt-2 flex items-center gap-2">
              <input type="password" id="gf-api-key-input" placeholder="Paste Google Fonts Developer API key..."
                class="flex-1 px-2.5 py-1.5 text-xs bg-dark-bg border border-dark-border rounded-lg text-slate-200 focus:outline-none focus:border-emerald-500">
              <button type="button" onclick="window.__gfSaveApiKey()" class="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer">Connect</button>
            </div>
            <div id="gf-api-key-msg" class="mt-1 text-[11px] text-slate-400 hidden"></div>
          </details>
        </div>

        <div class="flex items-center justify-between px-5 py-3 border-t border-dark-border bg-dark-bg/60">
          <button type="button" onclick="window.__gfResetDefaults()" class="px-3 py-1.5 rounded-xl bg-dark-bg hover:bg-dark-accent border border-dark-border text-slate-300 text-xs font-semibold cursor-pointer">
            Reset Default
          </button>
          <div class="flex items-center gap-2">
            <button type="button" onclick="closeFontSettingsModal()" class="px-3.5 py-1.5 rounded-xl text-slate-400 hover:text-white text-xs font-semibold cursor-pointer">Cancel</button>
            <button type="button" onclick="window.__gfApplyAndSave()" class="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-lg shadow-emerald-900/30 cursor-pointer">
              Apply &amp; Save
            </button>
          </div>
        </div>
      </div>
    `;
    modal.onclick = () => closeFontSettingsModal();
    document.body.appendChild(modal);
  }

  function updatePreview() {
    loadGoogleFontStylesheet(draftSans);
    loadGoogleFontStylesheet(draftMono);
    const sansArea = document.getElementById('gf-preview-sans-area');
    const monoArea = document.getElementById('gf-preview-mono-area');
    const namesEl = document.getElementById('gf-preview-names');
    const lSans = document.getElementById('gf-label-sans');
    const lMono = document.getElementById('gf-label-mono');
    if (sansArea) sansArea.style.fontFamily = `'${draftSans}', sans-serif`;
    if (monoArea) monoArea.style.fontFamily = `'${draftMono}', monospace`;
    if (namesEl) namesEl.textContent = `${draftSans} + ${draftMono}`;
    if (lSans) lSans.textContent = draftSans;
    if (lMono) lMono.textContent = draftMono;
  }

  function renderFontList() {
    const listEl = document.getElementById('gf-font-list');
    if (!listEl) return;

    const q = searchQuery.trim().toLowerCase();
    const filtered = catalogFonts.filter(f => {
      if (activeCategory !== 'all' && f.category !== activeCategory) return false;
      if (q && !f.family.toLowerCase().includes(q)) return false;
      return true;
    }).slice(0, 90);

    if (filtered.length === 0) {
      listEl.innerHTML = `<div class="col-span-full text-center text-xs text-slate-500 py-6">No matching fonts found.</div>`;
      return;
    }

    const selected = activeTarget === 'sans' ? draftSans : draftMono;
    listEl.innerHTML = filtered.map(f => {
      const isSelected = f.family === selected;
      // Preload visible fonts for crisp inline preview
      loadGoogleFontStylesheet(f.family);
      return `
        <button type="button" onclick="window.__gfPickFont('${f.family.replace(/'/g, "\\'")}')"
          class="p-2.5 rounded-xl text-left border transition-all cursor-pointer flex flex-col gap-0.5 ${isSelected ? 'bg-emerald-600/20 border-emerald-500 text-white' : 'bg-dark-bg/70 border-dark-border text-slate-300 hover:border-slate-500'}">
          <span class="text-xs font-semibold truncate" style="font-family: '${f.family}', ${f.category}">${f.family}</span>
          <span class="text-[10px] text-slate-500 flex items-center justify-between">
            <span>${f.category}</span>
            ${isSelected ? '<span class="text-emerald-400 font-bold">✓ Active</span>' : ''}
          </span>
        </button>
      `;
    }).join('');
  }

  async function fetchFontsCatalog() {
    try {
      const res = await fetch('/api/fonts/google?sort=popularity');
      const data = await res.json();
      if (data.success && Array.isArray(data.fonts)) {
        catalogFonts = data.fonts;
        catalogSource = data.source || 'curated-fallback';
        hasApiKey = Boolean(data.hasApiKey);
        const badge = document.getElementById('gf-source-badge');
        if (badge) {
          badge.textContent = catalogSource === 'google-fonts-api'
            ? `Live API (${data.count} fonts)`
            : `Curated (${data.count} fonts)`;
        }
        renderFontList();
      }
    } catch (err) {
      console.warn('[FONTS] Failed to load catalog:', err);
    }
  }

  window.openFontSettingsModal = async function () {
    ensureModalExists();
    draftSans = localStorage.getItem('sangam_font_sans') || DEFAULT_SANS;
    draftMono = localStorage.getItem('sangam_font_mono') || DEFAULT_MONO;
    draftScale = localStorage.getItem('sangam_font_scale') || DEFAULT_SCALE;

    const scaleSel = document.getElementById('gf-scale-select');
    if (scaleSel) scaleSel.value = draftScale;

    updatePreview();
    const modal = document.getElementById('font-settings-modal');
    modal.classList.remove('hidden');
    modal.classList.add('flex');

    if (catalogFonts.length === 0) {
      await fetchFontsCatalog();
    } else {
      renderFontList();
    }
  };

  window.closeFontSettingsModal = function () {
    const modal = document.getElementById('font-settings-modal');
    if (modal) {
      modal.classList.add('hidden');
      modal.classList.remove('flex');
    }
  };

  window.__gfSetTarget = function (target) {
    activeTarget = target === 'mono' ? 'mono' : 'sans';
    const tSans = document.getElementById('gf-tab-sans');
    const tMono = document.getElementById('gf-tab-mono');
    if (tSans && tMono) {
      tSans.className = activeTarget === 'sans'
        ? 'px-3 py-1.5 rounded-lg font-semibold bg-emerald-600 text-white cursor-pointer transition-all'
        : 'px-3 py-1.5 rounded-lg font-semibold text-slate-400 hover:text-white cursor-pointer transition-all';
      tMono.className = activeTarget === 'mono'
        ? 'px-3 py-1.5 rounded-lg font-semibold bg-emerald-600 text-white cursor-pointer transition-all'
        : 'px-3 py-1.5 rounded-lg font-semibold text-slate-400 hover:text-white cursor-pointer transition-all';
    }
    if (activeTarget === 'mono') window.__gfSetCategory('monospace');
    else window.__gfSetCategory('all');
  };

  window.__gfSetCategory = function (cat) {
    activeCategory = cat;
    document.querySelectorAll('.gf-cat-btn').forEach(btn => {
      const active = btn.getAttribute('data-cat') === cat;
      btn.className = active
        ? 'gf-cat-btn px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer'
        : 'gf-cat-btn px-2.5 py-1 rounded-lg bg-dark-bg text-slate-400 hover:text-white border border-dark-border cursor-pointer';
    });
    renderFontList();
  };

  window.__gfSearch = function (val) {
    searchQuery = val || '';
    renderFontList();
  };

  window.__gfSetScale = function (val) {
    draftScale = val || DEFAULT_SCALE;
  };

  window.__gfPickFont = function (family) {
    if (activeTarget === 'mono') draftMono = family;
    else draftSans = family;
    updatePreview();
    renderFontList();
  };

  window.__gfApplyAndSave = function () {
    localStorage.setItem('sangam_font_sans', draftSans);
    localStorage.setItem('sangam_font_mono', draftMono);
    localStorage.setItem('sangam_font_scale', draftScale);
    applyFontSettings(draftSans, draftMono, draftScale);
    if (typeof showToast === 'function') {
      showToast(`Applied fonts: ${draftSans} + ${draftMono}`, 'success');
    }
    closeFontSettingsModal();
  };

  window.__gfResetDefaults = function () {
    draftSans = DEFAULT_SANS;
    draftMono = DEFAULT_MONO;
    draftScale = DEFAULT_SCALE;
    const scaleSel = document.getElementById('gf-scale-select');
    if (scaleSel) scaleSel.value = draftScale;
    localStorage.setItem('sangam_font_sans', draftSans);
    localStorage.setItem('sangam_font_mono', draftMono);
    localStorage.setItem('sangam_font_scale', draftScale);
    applyFontSettings(draftSans, draftMono, draftScale);
    updatePreview();
    renderFontList();
    if (typeof showToast === 'function') {
      showToast('Reset typography to default fonts', 'info');
    }
  };

  window.__gfSaveApiKey = async function () {
    const input = document.getElementById('gf-api-key-input');
    const msgEl = document.getElementById('gf-api-key-msg');
    const apiKey = input ? input.value.trim() : '';
    if (!apiKey) return;
    if (msgEl) {
      msgEl.className = 'mt-1 text-[11px] text-slate-400';
      msgEl.textContent = 'Verifying key with Google Fonts Developer API...';
    }
    try {
      const res = await fetch('/api/fonts/google/key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey })
      });
      const data = await res.json();
      if (data.success) {
        if (msgEl) {
          msgEl.className = 'mt-1 text-[11px] text-emerald-400';
          msgEl.textContent = data.message || 'Connected!';
        }
        await fetchFontsCatalog();
      } else {
        if (msgEl) {
          msgEl.className = 'mt-1 text-[11px] text-rose-400';
          msgEl.textContent = data.error || 'Failed to verify key';
        }
      }
    } catch (err) {
      if (msgEl) {
        msgEl.className = 'mt-1 text-[11px] text-rose-400';
        msgEl.textContent = err.message;
      }
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectDropdownTrigger);
  } else {
    injectDropdownTrigger();
  }
})();
