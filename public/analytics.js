/**
 * Standalone Market Analytics & Breadth Controller
 * Sangam_charts
 */

// -------------------------------------------------------------
// Official 212 F&O Preset List & Aliases
// -------------------------------------------------------------
const FNO_PRESET_212 = "ITC, ADANIGREEN, PERSISTENT, BHARTIARTL, ADANIPORTS, NAUKRI, MPHASIS, ADANIPOWER, HCLTECH, PFC, RELIANCE, MARICO, ONGC, INFY, HEROMOTOCO, BAJAJ-AUTO, LTM, BLUESTARCO, TATAELXSI, DRREDDY, OIL, HINDUNILVR, VBL, KOTAKBANK, SUPREMEIND, SHREECEM, SRF, PIIND, FORCEMOT, TATAPOWER, DELHIVERY, CIPLA, VOLTAS, FORTIS, PNB, UPL, KPITTECH, DABUR, MAHABANK, OBEROIRLTY, TECHM, NAM-INDIA, ZYDUSLIFE, BANKINDIA, GMRAIRPORT, APLAPOLLO, ATHERENERG, JSWSTEEL, GODREJCP, HDFCBANK, CONCOR, POWERGRID, TMPV, PNBHOUSING, HINDZINC, AMBUJACEM, PATANJALI, EICHERMOT, MAZDOCK, COFORGE, ADANIENT, HAL, RBLBANK, NTPC, CUMMINSIND, SIEMENS, ICICIGI, COALINDIA, SBILIFE, NIFTY, HINDALCO, ETERNAL, UNOMINDA, TATASTEEL, SOLARINDS, RADICO, BAJFINANCE, PAGEIND, BANDHANBNK, BANKBARODA, GLENMARK, PHOENIXLTD, LODHA, ULTRACEMCO, SONACOMS, JSWENERGY, ALKEM, NHPC, HDFCLIFE, TIINDIA, AUBANK, WAAREEENER, LICHSGFIN, TATACONSUM, M&M, HINDPETRO, RVNL, BEL, 360ONE, CDSL, TRENT, MANAPPURAM, ASTRAL, IRFC, CANBK, TITAN, SAIL, BANKNIFTY, IEX, ICICIBANK, HYUNDAI, NBCC, BRITANNIA, BSE, IDFCFIRSTB, INOXWIND, TCS, GODFRYPHLP, SAGILITY, UNITDSPR, LICI, AMBER, VEDL, WIPRO, LT, APOLLOHOSP, LUPIN, HAVELLS, GODREJPROP, ANGELONE, IOC, IDEA, INDIANB, PGEL, SBICARD, DMART, GRASIM, AUROPHARMA, BDL, IREDA, TORNTPHARM, BPCL, UNIONBANK, COLPAL, CROMPTON, FEDERALBNK, SUZLON, COCHINSHIP, PREMIERENE, JIOFIN, KAYNES, CHOLAFIN, DLF, JUBLFOOD, INDUSINDBK, SBIN, BAJAJFINSV, POLICYBZR, MFSL, MUTHOOTFIN, SWIGGY, NATIONALUM, BHARATFORG, ADANIENSOL, MOTILALOFS, MANKIND, DIXON, PIDILITIND, BIOCON, INDHOTEL, GAIL, GVT&D, JINDALSTEL, PETRONET, LAURUSLABS, SUNPHARMA, OFSS, MCX, NMDC, RECLTD, BAJAJHLDNG, BOSCHLTD, ASHOKLEY, ASIANPAINT, HDFCAMC, MOTHERSON, NYKAA, ABB, DIVISLAB, TVSMOTOR, YESBANK, AXISBANK, POWERINDIA, CGPOWER, KFINTECH, INDIGO, INDUSTOWER, BHEL, ABCAPITAL, VMM, LTF, MAXHEALTH, CAMS, PRESTIGE, NESTLEIND, ICICIPRULI, MARUTI, SHRIRAMFIN, KALYANKJIL, PAYTM, POLYCAB, KEI";

const SYMBOL_ALIAS_MAP = {
  'LTM': 'LTIM',
  'GMRAIRPORT': 'GMRINFRA',
  'HINDPETRO': 'HPCL',
  'LTF': 'L&TFH',
  'MOTHERSON': 'SAMVARDHANA'
};

const FNO_SET_212 = new Set(
  FNO_PRESET_212.split(/[,\s\n\r\t]+/)
    .map(s => s.trim().toUpperCase().replace(/[^A-Z0-9&\-_]/g, ''))
    .filter(Boolean)
);
Object.entries(SYMBOL_ALIAS_MAP).forEach(([from, to]) => {
  if (FNO_SET_212.has(from)) FNO_SET_212.add(to);
});

function isFnoStock(stockOrSymbol) {
  if (!stockOrSymbol) return false;
  if (typeof stockOrSymbol === 'object') {
    if (stockOrSymbol.fno === true) return true;
    stockOrSymbol = stockOrSymbol.symbol;
  }
  if (!stockOrSymbol || typeof stockOrSymbol !== 'string') return false;
  const sym = stockOrSymbol.toUpperCase().trim().replace(/[^A-Z0-9&\-_]/g, '');
  return FNO_SET_212.has(sym) || FNO_SET_212.has(SYMBOL_ALIAS_MAP[sym] || '');
}

function getFnoBadgeHtml(stockOrSymbol, extraClass = '') {
  if (!isFnoStock(stockOrSymbol)) return '';
  return `<span class="px-1 py-0.2 rounded text-[9px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono ${extraClass}" title="F&O Contract Available">F&O</span>`;
}

// Official NSE / BSE Trading Holidays Guard
const NSE_CALENDAR_HOLIDAYS = new Set([
  '2026-01-15', '2026-01-26', '2026-03-03', '2026-03-26', '2026-03-31',
  '2026-04-03', '2026-04-14', '2026-05-01', '2026-05-28', '2026-06-26',
  '2026-09-14', '2026-10-02', '2026-10-20', '2026-11-10', '2026-11-24', '2026-12-25',
  '2025-01-26', '2025-02-26', '2025-03-14', '2025-03-31', '2025-04-10', '2025-04-14',
  '2025-04-18', '2025-05-01', '2025-06-07', '2025-08-15', '2025-08-27', '2025-10-02',
  '2025-10-21', '2025-10-22', '2025-11-05', '2025-12-25'
]);

function isNSEHolidayDate(timeVal) {
  if (!timeVal) return false;
  let dStr = '';
  if (typeof timeVal === 'string') dStr = timeVal.slice(0, 10);
  else if (typeof timeVal === 'number') {
    const ms = timeVal > 1e11 ? timeVal : timeVal * 1000;
    dStr = new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  } else if (typeof timeVal === 'object' && timeVal.year) {
    dStr = `${timeVal.year}-${String(timeVal.month).padStart(2, '0')}-${String(timeVal.day).padStart(2, '0')}`;
  }
  return Boolean(dStr && NSE_CALENDAR_HOLIDAYS.has(dStr));
}

let circuitBandsMap = {};
let circuitStats = null;
let selectedCircuitFile = null;

function getCircuitBandInfo(stockOrSymbol) {
  if (!stockOrSymbol) return null;
  let band = null;
  let symbol = '';
  if (typeof stockOrSymbol === 'object') {
    if (stockOrSymbol.circuitBand !== undefined && stockOrSymbol.circuitBand !== null) {
      band = Number(stockOrSymbol.circuitBand);
    }
    symbol = stockOrSymbol.symbol || '';
  } else if (typeof stockOrSymbol === 'string') {
    symbol = stockOrSymbol;
  }
  const cleanSym = (symbol || '').toUpperCase().trim().replace(/(\.NS|\.BO|-EQ)$/i, '').replace(/[^A-Z0-9&\-_]/g, '');
  if ((band === null || isNaN(band)) && circuitBandsMap && circuitBandsMap[cleanSym]) {
    band = Number(circuitBandsMap[cleanSym].band);
  }
  return isNaN(band) ? null : band;
}

function getCircuitBadgeHtml(stockOrSymbol, extraClass = '') {
  const band = getCircuitBandInfo(stockOrSymbol);
  if (band === 2) {
    return `<span class="px-1 py-0.2 rounded text-[9px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 font-mono tracking-tight ${extraClass}" title="NSE Price Band: 2% Circuit Limit">2%</span>`;
  } else if (band === 5) {
    return `<span class="px-1 py-0.2 rounded text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 font-mono tracking-tight ${extraClass}" title="NSE Price Band: 5% Circuit Limit">5%</span>`;
  }
  return '';
}

function updateOnChartCircuitBadge(stockOrData) {
  const badge = document.getElementById('onchart-circuit-badge');
  if (!badge) return;
  const band = getCircuitBandInfo(stockOrData);
  if (band === 2) {
    badge.className = 'flex pointer-events-auto items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono tracking-wide shadow-2xl backdrop-blur-md w-fit transition-all bg-rose-500/20 text-rose-300 border border-rose-500/40';
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-rose-400 animate-pulse"></span><span>2% CKT</span>`;
    badge.title = 'NSE Price Band: 2% Circuit Limit';
  } else if (band === 5) {
    badge.className = 'flex pointer-events-auto items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono tracking-wide shadow-2xl backdrop-blur-md w-fit transition-all bg-amber-500/20 text-amber-300 border border-amber-500/40';
    badge.innerHTML = `<span class="w-2 h-2 rounded-full bg-amber-400 animate-pulse"></span><span>5% CKT</span>`;
    badge.title = 'NSE Price Band: 5% Circuit Limit';
  } else {
    badge.className = 'hidden pointer-events-auto items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold font-mono tracking-wide shadow-2xl backdrop-blur-md w-fit transition-all';
    badge.innerHTML = '';
  }
}

// -------------------------------------------------------------
// Dynamic Multi-Period EMA Crossover & Lookback Days Calculator
// -------------------------------------------------------------
function computeStockEmaCross(stock, fastP = '10', slowP = '20') {
  if (!stock) {
    return { direction: 'bullish', daysAgo: null, label: '--', isBullish: true, fastVal: null, slowVal: null, fastPeriod: 10, slowPeriod: 20 };
  }
  const fastPeriod = parseInt(fastP, 10) || 10;
  const slowPeriod = parseInt(slowP, 10) || 20;

  let fastVal = (stock.emas && stock.emas[fastPeriod] !== undefined)
    ? stock.emas[fastPeriod]
    : (stock['ema' + fastPeriod] !== undefined ? stock['ema' + fastPeriod] : null);

  let slowVal = (stock.emas && stock.emas[slowPeriod] !== undefined)
    ? stock.emas[slowPeriod]
    : (stock['ema' + slowPeriod] !== undefined ? stock['ema' + slowPeriod] : null);

  const fNum = fastVal != null ? Number(Number(fastVal).toFixed(2)) : null;
  const sNum = slowVal != null ? Number(Number(slowVal).toFixed(2)) : null;

  if (fastPeriod === slowPeriod) {
    return {
      direction: 'bullish',
      daysAgo: null,
      label: '--',
      isBullish: true,
      fastVal: fNum,
      slowVal: sNum,
      fastPeriod,
      slowPeriod
    };
  }

  const inverted = fastPeriod > slowPeriod;
  const pairKey = inverted ? `${slowPeriod}_${fastPeriod}` : `${fastPeriod}_${slowPeriod}`;
  const stored = (stock.emaCrosses && stock.emaCrosses[pairKey])
    || (!inverted && fastPeriod === 10 && slowPeriod === 20 ? stock.emaCross : null);

  const hasLiveEmas = fNum != null && sNum != null;
  const liveBullish = hasLiveEmas ? (fNum >= sNum) : ((stock.changePercent || 0) >= 0);

  if (stored && (typeof stored.daysAgo === 'number' || stored.sinceStart)) {
    const storedBull = stored.isBullish !== undefined ? Boolean(stored.isBullish) : (stored.direction === 'bullish');
    const baseBull = inverted ? !storedBull : storedBull;

    if (hasLiveEmas && liveBullish !== baseBull) {
      return {
        direction: liveBullish ? 'bullish' : 'bearish',
        daysAgo: 0,
        barsAgo: 0,
        crossDate: 'Today',
        sinceStart: false,
        label: liveBullish ? '+0d' : '-0d',
        isBullish: liveBullish,
        fastVal: fNum,
        slowVal: sNum,
        fastPeriod,
        slowPeriod
      };
    }

    const days = typeof stored.daysAgo === 'number' ? Math.max(0, stored.daysAgo) : null;
    const isBull = baseBull;
    const label = days !== null
      ? (isBull ? `+${days}d` : `-${days}d`)
      : (isBull ? '+>2y' : '->2y');

    return {
      direction: isBull ? 'bullish' : 'bearish',
      daysAgo: days,
      barsAgo: stored.barsAgo ?? null,
      crossDate: stored.crossDate ?? null,
      sinceStart: Boolean(stored.sinceStart),
      spanDays: stored.spanDays ?? null,
      label,
      isBullish: isBull,
      fastVal: fNum,
      slowVal: sNum,
      fastPeriod,
      slowPeriod
    };
  }

  return {
    direction: liveBullish ? 'bullish' : 'bearish',
    daysAgo: null,
    crossDate: null,
    sinceStart: false,
    label: '--',
    isBullish: liveBullish,
    fastVal: fNum,
    slowVal: sNum,
    fastPeriod,
    slowPeriod
  };
}

const state = {
  theme: localStorage.getItem('sangam_theme') || localStorage.getItem('theme') || 'nordic',
  token: localStorage.getItem('authToken') || localStorage.getItem('adminToken') || null,
  user: null,
  isAdmin: false,
  watchlists: [],
  breadthData: null,
  activeBreadthSector: 'all',
  breadthRange: '1y',
  breadthSearch: '',
  breadthPage: 1,
  breadthPageSize: 40,
  breadthHistoryRecords: [],
  subSectors: [],
  activeSectorCategory: 'all',
  indicesData: [],
  sectoralBreadthData: [],
  activeSectoralCategory: 'all',
  sectoralBreadthSortField: 'change',
  sectoralBreadthSortAsc: false,
  sectoralSearchQuery: '',
  activeSectorModalData: null,
  sectoralModalFilter: 'all',
  sectoralModalSearch: '',
  sectoralModalSortField: 'changePercent',
  sectoralModalSortAsc: false,
  analyticsPreferences: {
    visibleSectorIds: [],
    pinnedIndexIds: []
  },
  subSectorSortField: 'rank',
  subSectorSortAsc: true,
  constituentSortField: 'symbol',
  constituentSortAsc: true,
  activeSubSectorId: null,
  customizeIndicesSortField: 'default',
  customizeIndicesSortAsc: true,
  hoverRange: '6mo',
  hoverStock: null,
  activeIndicesCategory: 'all',
  indicesSortField: 'change',
  indicesSortAsc: false,
  exploreStocks: [],
  exploreFilteredStocks: [],
  exploreFilters: { showStocks: true, showIndices: true,
    segment: 'all',
    sectors: [],
    search: '',
    rsiMin: null,
    rvolPeriod: 'd20',
    rvolMult: 'all',
    emaPosture: 'all',
    emaFast: '10',
    emaSlow: '20',
    crossDir: 'all',
    crossDays: 'all',
    dist52wh: 'all',
    dailyPivot: 'all',
    weeklyPivot: 'all'
  },
  exploreSortField: 'rank',
  exploreSortAsc: true,
  exploreGainPreset: '20d',
  exploreGainDate: null,
  exploreGainDays: 20,
  explorePage: 1,
  explorePageSize: 50,
  dhanActive: false,
  isExploreChunkSyncActive: false,

  // Native Lightweight Charts Engine State
  charts: {
    main: null,
    rsi: null,
    volIntel: null,
    series: {},
    pivotLines: []
  },
  colors: {
    ema10: '#0284c7',
    ema20: '#2563eb',
    ema50: '#f59e0b',
    ema150: '#9333ea',
    ema200: '#e11d48',
    volAvg: '#fbbf24',
    vwap: '#eab308',
    darvasTop: '#10b981',
    darvasBottom: '#ef4444',
    rsi: '#60a5fa',
    rsiSma: '#fbbf24',
    avwap: '#a855f7',
    crosshair: '#3b82f6',
    closeLine: '#10b981',
    viBs: '#a855f7',
    viPp: '#0ea5e9',
    viPv: '#06b6d4',
    viDv: '#f59e0b',
    viSup: '#10b981',
    viSdn: '#ef4444',
    viNup: '#34d399',
    viNdn: '#f87171',
    volIntelMa: '#fbbf24'
  },
  lineWidths: {
    ema10: 1.5,
    ema20: 1.5,
    ema50: 1.5,
    ema150: 2,
    ema200: 2,
    vwap: 1.8,
    darvasTop: 2.5,
    darvasBottom: 2.5,
    volAvg: 1.5,
    rsi: 2,
    rsiSma: 1.5,
    avwap: 2,
    pivots: 1.2,
    crosshair: 1,
    closeLine: 1,
    volIntelMa: 1.5
  },
  volIntelSettings: {
    showVolMa: true,
    volMaPeriod: 50,
    ppLookback: 10,
    bsMult: 3.0,
    dryThresh: 0.20,
    paintBars: false
  },
  customThemeColors: {
    bg: '#0b0f19',
    text: '#94a3b8',
    grid: '#1f293d',
    border: '#1f293d',
    candleUp: '#10b981',
    candleDown: '#ef4444'
  },
  chartTheme: localStorage.getItem('chart_theme') || 'dark',
  activeInterval: '1d',
  activeRange: '6mo',
  volOverlayMode: 'volintel',
  toggles: {
    ema10: true,
    ema20: true,
    ema50: true,
    ema150: true,
    ema200: true,
    vwap: false,
    vol: false,
    volAvg: false,
    darvas: false,
    rsi: true,
    volIntel: true,
    pivots: false
  },
  pivotType: 'Traditional (Auto)',
  drawings: {},
  activeDrawingTool: null,
  activeDrawingSeries: { avwaps: [], hlines: [] },
  lastCrosshairPrice: null,
  selectedStock: null,
  currentStockData: null,
  activeModalStockList: []
};

let activeChartTickerInterval = null;
const stockHistoryCache = new Map();

function calculateSMA(dataPoints, period) {
  const results = [];
  for (let i = 0; i < dataPoints.length; i++) {
    if (i < period - 1) continue;
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += dataPoints[j].close;
    }
    results.push({
      time: dataPoints[i].time,
      value: Number((sum / period).toFixed(2))
    });
  }
  return results;
}

const fmt = {
  price: (val) => val !== null && val !== undefined && !isNaN(val) ? `₹${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '--',
  currency: (val) => val !== null && val !== undefined && !isNaN(val) ? `₹${Number(val).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '--',
  percent: (val) => val !== null && val !== undefined && !isNaN(val) ? `${Number(val) >= 0 ? '+' : ''}${Number(val).toFixed(2)}%` : '--',
  volume: (val) => {
    if (val === null || val === undefined || isNaN(val)) return '--';
    const n = Number(val);
    if (n >= 1e7) return (n / 1e7).toFixed(2) + ' Cr';
    if (n >= 1e5) return (n / 1e5).toFixed(2) + ' L';
    if (n >= 1e3) return (n / 1e3).toFixed(1) + ' K';
    return n.toLocaleString('en-IN');
  },
  crore: (val) => val !== null && val !== undefined && !isNaN(val) ? `₹${Number(val).toLocaleString('en-IN')} Cr` : '--',
  time: (iso) => {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }
};

function getAuthHeaders() {
  const headers = {};
  const token = state.token || localStorage.getItem('authToken') || localStorage.getItem('adminToken') || localStorage.getItem('sangam_auth_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

// -------------------------------------------------------------
// Authentication & Watchlists Sync
// -------------------------------------------------------------

async function checkAuthStatus() {
  if (!state.token) {
    updateAuthUI(null);
    return;
  }

  try {
    const res = await fetch('/api/auth/me', {
      headers: getAuthHeaders()
    });
    const data = await res.json();
    if (data.success && data.authenticated) {
      state.user = {
        userId: data.userId,
        username: data.username,
        role: data.role
      };
      state.isAdmin = (data.role === 'admin');
      updateAuthUI(state.user);
      if (data.indicatorPreferences) {
        applyLoadedIndicatorPreferences(data.indicatorPreferences);
      }
      await loadWatchlists();
    } else {
      state.user = null;
      state.isAdmin = false;
      state.token = null;
      localStorage.removeItem('authToken');
      localStorage.removeItem('adminToken');
      updateAuthUI(null);
    }
  } catch (err) {
    updateAuthUI(null);
  }
}

function updateAuthUI(user) {
  state.user = user;
  state.isAdmin = (user && user.role === 'admin');

  const btnOpenModal = document.getElementById('btn-open-auth-modal');
  const btnAdminConsole = document.getElementById('btn-admin-console');
  const userBox = document.getElementById('user-auth-box');
  const userName = document.getElementById('user-badge-name');
  const userRole = document.getElementById('user-badge-role');
  const authGuard = document.getElementById('analytics-auth-guard');
  const authContent = document.getElementById('analytics-authenticated-content');

  const btnOpenNotes = document.getElementById('btn-open-notes');
  const btnMfDeals = document.getElementById('btn-open-mf-deals');

  if (user) {
    btnOpenNotes?.classList.remove('hidden');
    btnOpenNotes?.classList.add('flex');
    if (window.SangamNotes?.refreshAuth) {
      window.SangamNotes.refreshAuth();
    }
    btnMfDeals?.classList.remove('hidden');
    btnMfDeals?.classList.add('flex');
    if (window.SangamMfDeals?.refreshAuth) {
      window.SangamMfDeals.refreshAuth();
    }
    btnOpenModal?.classList.add('hidden');
    userBox?.classList.remove('hidden');
    userBox?.classList.add('flex');
    if (userName) userName.textContent = user.username;
    if (userRole) {
      userRole.textContent = user.role === 'admin' ? '(Admin)' : '(User)';
      userRole.className = user.role === 'admin' ? 'text-emerald-400 text-[10px] font-bold' : 'text-slate-400 text-[10px] font-normal';
    }

    const ddUserName = document.getElementById('dropdown-user-name');
    const ddUserRole = document.getElementById('dropdown-user-role-badge');
    if (ddUserName) ddUserName.textContent = user.username;
    if (ddUserRole) {
      ddUserRole.textContent = user.role === 'admin' ? 'Superadmin' : 'Active Member';
      ddUserRole.className = user.role === 'admin' 
        ? 'px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30 font-mono'
        : 'px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-mono';
    }
    closeUserProfileDropdown();

    if (user.role === 'admin') {
      btnAdminConsole?.classList.remove('hidden');
      btnAdminConsole?.classList.add('flex');
    } else {
      btnAdminConsole?.classList.add('hidden');
      btnAdminConsole?.classList.remove('flex');
    }

    authGuard?.classList.add('hidden');
    authGuard?.classList.remove('flex');
    authContent?.classList.remove('hidden');
    authContent?.classList.add('flex');
    loadAnalyticsData();
  } else {
    btnOpenNotes?.classList.add('hidden');
    btnOpenNotes?.classList.remove('flex');
    if (window.SangamNotes && typeof window.SangamNotes.close === 'function') {
      window.SangamNotes.close();
    }
    btnMfDeals?.classList.remove('hidden');
    btnMfDeals?.classList.add('flex');
    if (window.SangamMfDeals?.refreshAuth) {
      window.SangamMfDeals.refreshAuth();
    }
    btnOpenModal?.classList.remove('hidden');
    userBox?.classList.add('hidden');
    userBox?.classList.remove('flex');
    btnAdminConsole?.classList.add('hidden');
    btnAdminConsole?.classList.remove('flex');
    closeUserProfileDropdown();
    closeCircuitModal();
    closeChangePasswordModal();

    // Guest Mode: Allow full interactive viewing of Market Breadth Diagnostics & Sector Analytics
    authGuard?.classList.add('hidden');
    authGuard?.classList.remove('flex');
    authContent?.classList.remove('hidden');
    authContent?.classList.add('flex');
    loadAnalyticsData();
  }

  lucide.createIcons();
}

// -------------------------------------------------------------
// User Profile Dropdown Controller
// -------------------------------------------------------------
function toggleUserProfileDropdown() {
  const dd = document.getElementById('user-profile-dropdown');
  const arrow = document.getElementById('user-dropdown-arrow');
  if (!dd) return;
  const isHidden = dd.classList.contains('hidden');
  if (isHidden) {
    dd.classList.remove('hidden');
    if (arrow) arrow.classList.add('rotate-180');
  } else {
    dd.classList.add('hidden');
    if (arrow) arrow.classList.remove('rotate-180');
  }
}

function closeUserProfileDropdown() {
  const dd = document.getElementById('user-profile-dropdown');
  const arrow = document.getElementById('user-dropdown-arrow');
  if (dd) dd.classList.add('hidden');
  if (arrow) arrow.classList.remove('rotate-180');
}

// Close User Profile dropdown on click outside
document.addEventListener('click', (e) => {
  const box = document.getElementById('user-auth-box');
  if (box && !box.contains(e.target)) {
    closeUserProfileDropdown();
  }
});

// -------------------------------------------------------------
// Live Market Indices Strip Controller
// -------------------------------------------------------------
let marketIndicesTimer = null;

function initMarketIndicesStrip() {
  fetchMarketIndices();
  if (marketIndicesTimer) clearInterval(marketIndicesTimer);
  marketIndicesTimer = setInterval(fetchMarketIndices, 12000);
}

function formatEodSyncDate(dateStr) {
  if (!dateStr || dateStr === 'NEVER') return '';
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(year, month, day);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    }
    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    }
  } catch (_) {}
  return dateStr;
}

async function fetchAndRenderEodSyncStatus() {
  try {
    const res = await fetch(`/api/system/eod-status?t=${Date.now()}`);
    if (!res.ok) return;
    const data = await res.json();
    const elText = document.getElementById('eod-sync-text');
    const elContainer = document.getElementById('eod-sync-badge-container');
    const elExploreText = document.getElementById('explore-eod-sync-text');
    const elExploreBadge = document.getElementById('explore-eod-sync-badge');

    if (data.success) {
      const isMarketOpen = Boolean(data.isMarketOpen);
      const elMktDot = document.getElementById('market-status-dot');
      const elMktText = document.getElementById('market-status-text');
      if (elMktDot && elMktText) {
        elMktDot.className = isMarketOpen ? 'feed-dot bg-emerald-400 animate-pulse' : 'feed-dot bg-rose-500';
        elMktText.textContent = 'Market';
        elMktText.className = isMarketOpen ? 'font-bold text-emerald-400' : 'font-semibold text-slate-300';
      }
      const timeStr = data.lastSyncTimeIST || '4:30 PM';
      const dateStr = formatEodSyncDate(data.lastSyncDateIST);
      const label = dateStr ? `${isMarketOpen ? 'Live' : 'Ready'} · ${dateStr}` : `Ready · ${timeStr}`;
      const exploreLabel = dateStr ? `EOD Baseline: ${dateStr}, ${timeStr}` : `EOD Baseline: ${timeStr}`;
      const tooltipMsg = `Daily EOD Baseline synchronized for ${data.syncedStocksCount || 'all'} universe stocks (${data.lastSyncDateIST || 'Today'} at ${timeStr} IST)`;
      if (elText) elText.textContent = label;
      if (elContainer) elContainer.title = tooltipMsg;
      if (elExploreText) elExploreText.textContent = exploreLabel;
      if (elExploreBadge) elExploreBadge.title = tooltipMsg;
    }
  } catch (_) {}
}
window.fetchAndRenderEodSyncStatus = fetchAndRenderEodSyncStatus;

async function fetchMarketIndices(isManual = false) {
  try {
    fetchAndRenderEodSyncStatus();
    const url = isManual ? `/api/market-indices?refresh=true&t=${Date.now()}` : '/api/market-indices';
    const res = await fetch(url);
    if (!res.ok) return;
    const data = await res.json();
    if (data.success && data.indices) {
      updateMarketIndicesDisplay(data.indices, isManual);
    }
  } catch (e) {}
}

async function refreshMarketIndices(e) {
  if (e) e.preventDefault();
  const icon = document.getElementById('icon-refresh-indices');
  const btn = document.getElementById('btn-refresh-indices');
  if (icon) icon.classList.add('animate-spin');
  if (btn) btn.disabled = true;

  try {
    fetchAndRenderEodSyncStatus();
    const res = await fetch(`/api/market-indices?refresh=true&t=${Date.now()}`);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data.success && data.indices) {
      updateMarketIndicesDisplay(data.indices, true);
      showToast('Market indices updated', 'success');
    }
  } catch (err) {
    showToast('Failed to refresh indices: ' + err.message, 'error');
  } finally {
    setTimeout(() => {
      if (icon) icon.classList.remove('animate-spin');
      if (btn) btn.disabled = false;
    }, 450);
  }
}
window.refreshMarketIndices = refreshMarketIndices;

function generateMarketDigest(changes = {}) {
  const num = (v) => (typeof v === 'number' && !isNaN(v) ? v : (v != null && !isNaN(parseFloat(v)) ? parseFloat(v) : 0));
  const NIFTY_50 = num(changes.NIFTY_50);
  const NIFTY_BANK = num(changes.NIFTY_BANK);
  const MIDSMALL400 = num(changes.MIDSMALL400);
  const DXY = num(changes.DXY);
  const US10Y = num(changes.US10Y);
  const GOLD = num(changes.GOLD);
  const SILVER = num(changes.SILVER);
  const COPPER = num(changes.COPPER);
  const BTC = num(changes.BTC);

  let s1 = 'Global cues are mixed today between the US Dollar and bond returns.';
  if (DXY > 0 && US10Y > 0) s1 = 'Big global money is playing it safe today as the US Dollar and bond returns rise.';
  else if (DXY < 0 && US10Y < 0) s1 = 'Global mood is relaxed today with a softer US Dollar and falling bond returns.';

  let s2 = '';
  if (GOLD < 0 && COPPER < 0 && BTC < 0) s2 = 'People are pulling money out of gold, copper, and Bitcoin all together.';
  else if (COPPER < 0 && GOLD > 0) s2 = 'Falling copper with rising gold shows investors are getting cautious about growth.';
  else if (GOLD > 0 && SILVER > 0 && BTC > 0) s2 = 'Gold, silver, and Bitcoin are all moving up, showing healthy money flow worldwide.';

  let s3 = 'Indian indices are moving quietly sideways today, waiting for a clearer direction.';
  if ((DXY > 0 || US10Y > 0) && NIFTY_50 > 0 && NIFTY_BANK >= NIFTY_50 && MIDSMALL400 > 0) {
    s3 = 'Even so, Indian stocks are holding strong in the green—with banks and smaller companies (MidSmall400) leading—showing local buyers are comfortably covering any foreign nervousness.';
  } else if ((DXY > 0 || US10Y > 0) && NIFTY_50 > 0 && NIFTY_BANK >= NIFTY_50 && MIDSMALL400 <= 0) {
    s3 = 'Indian large-caps and banks are holding green despite global nervousness, though weaker MidSmall400 stocks show smaller companies are still feeling the pressure.';
  } else if ((DXY > 0 || US10Y > 0) && NIFTY_50 > 0 && NIFTY_BANK < 0) {
    s3 = 'Indian markets are staying green despite global nervousness, though weak banking stocks mean it is worth staying a bit careful.';
  } else if ((DXY < 0 && US10Y < 0) && NIFTY_50 > 0 && NIFTY_BANK >= NIFTY_50 && MIDSMALL400 > 0) {
    s3 = 'Indian stocks are enjoying the positive global mood cleanly, with both banks and MidSmall400 moving up steadily.';
  } else if (NIFTY_50 < 0 && NIFTY_BANK < NIFTY_50 && MIDSMALL400 < 0) {
    s3 = 'Indian stocks are under broad pressure today, with banks and smaller companies pulling the market down together.';
  } else if (NIFTY_50 < 0 && MIDSMALL400 > 0) {
    s3 = 'Main indices are slipping today, but MidSmall400 is still holding green, showing selective buying in smaller stocks.';
  }
  return [s1, s2, s3].filter(Boolean).join(' ');
}

function initMarketDigestPopover() {
  const wrap = document.getElementById('market-digest-wrapper');
  const btn = document.getElementById('btn-market-digest');
  const pop = document.getElementById('market-digest-popover');
  if (!wrap || !btn || !pop || wrap._digestBound) return;
  wrap._digestBound = true;
  wrap.addEventListener('mouseenter', () => pop.classList.remove('hidden'));
  wrap.addEventListener('mouseleave', () => { if (!wrap.dataset.pinned) pop.classList.add('hidden'); });
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = pop.classList.contains('hidden');
    if (isHidden) { wrap.dataset.pinned = '1'; pop.classList.remove('hidden'); }
    else { delete wrap.dataset.pinned; pop.classList.add('hidden'); }
  });
  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) { delete wrap.dataset.pinned; pop.classList.add('hidden'); }
  });
}

function updateMarketIndicesDisplay(indices, animate = false) {
  if (!indices) return;
  initMarketDigestPopover();

  const updateIdx = (key, info) => {
    if (!info) return;
    document.querySelectorAll(`[data-idx-key="${key}"]`).forEach(container => {
      const ltpEl = container.querySelector('.index-ltp');
      const chgEl = container.querySelector('.index-chg');
      if (ltpEl && info.price != null) {
        ltpEl.textContent = typeof info.price === 'number' ? info.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : info.price;
      }
      if (chgEl && info.changePercent != null) {
        const chg = typeof info.changePercent === 'number' ? info.changePercent : parseFloat(info.changePercent || '0');
        chgEl.textContent = `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`;
        chgEl.className = `chg-pill ${chg >= 0 ? 'chg-up' : 'chg-down'} index-chg`;
      }
      if (animate) {
        container.classList.remove('flash-update');
        void container.offsetWidth;
        container.classList.add('flash-update');
        setTimeout(() => container.classList.remove('flash-update'), 750);
      }
    });
  };

  ['nifty50', 'niftybank', 'midcap150', 'smallcap250', 'indiavix', 'us10y', 'dxy', 'gold', 'silver'].forEach(k => updateIdx(k, indices[k]));

  const digestEl = document.getElementById('market-digest-text');
  if (digestEl) {
    digestEl.textContent = generateMarketDigest({
      NIFTY_50: indices.nifty50?.changePercent,
      SENSEX: indices.sensex?.changePercent,
      NIFTY_BANK: indices.niftybank?.changePercent,
      MIDSMALL400: indices.midsmall400?.changePercent ?? indices.midcap150?.changePercent,
      DXY: indices.dxy?.changePercent,
      US10Y: indices.us10y?.changePercent,
      GOLD: indices.gold?.changePercent,
      SILVER: indices.silver?.changePercent,
      COPPER: indices.copper?.changePercent,
      BTC: indices.btc?.changePercent
    });
  }
}

// -------------------------------------------------------------
// Change Password Modal Controller
// -------------------------------------------------------------
function openChangePasswordModal() {
  if (!state.user) {
    showToast('Please log in to change your password', 'info');
    openAuthModal('login');
    return;
  }
  const modal = document.getElementById('change-password-modal');
  if (!modal) return;
  const errBanner = document.getElementById('change-password-error-banner');
  const succBanner = document.getElementById('change-password-success-banner');
  if (errBanner) { errBanner.className = 'hidden'; errBanner.textContent = ''; }
  if (succBanner) { succBanner.className = 'hidden'; succBanner.textContent = ''; }

  const cp = document.getElementById('current-password-input');
  const np = document.getElementById('new-password-input');
  const cnp = document.getElementById('confirm-password-input');
  if (cp) { cp.value = ''; cp.type = 'password'; }
  if (np) { np.value = ''; np.type = 'password'; }
  if (cnp) { cnp.value = ''; cnp.type = 'password'; }

  // Reset eye icons
  ['icon-current-pw', 'icon-new-pw', 'icon-confirm-pw'].forEach(id => {
    const icon = document.getElementById(id);
    if (icon) icon.setAttribute('data-lucide', 'eye');
  });

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (window.lucide) lucide.createIcons();
  if (cp) cp.focus();
}

function closeChangePasswordModal() {
  const modal = document.getElementById('change-password-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function togglePasswordVisibility(inputId, iconId) {
  const input = document.getElementById(inputId);
  const icon = document.getElementById(iconId);
  if (!input) return;
  if (input.type === 'password') {
    input.type = 'text';
    if (icon) icon.setAttribute('data-lucide', 'eye-off');
  } else {
    input.type = 'password';
    if (icon) icon.setAttribute('data-lucide', 'eye');
  }
  if (window.lucide) lucide.createIcons();
}

async function handleChangePasswordSubmit(e) {
  if (e && e.preventDefault) e.preventDefault();
  const errBanner = document.getElementById('change-password-error-banner');
  const succBanner = document.getElementById('change-password-success-banner');
  if (errBanner) { errBanner.className = 'hidden'; errBanner.textContent = ''; }
  if (succBanner) { succBanner.className = 'hidden'; succBanner.textContent = ''; }

  const currentPassword = (document.getElementById('current-password-input')?.value || '').trim();
  const newPassword = (document.getElementById('new-password-input')?.value || '').trim();
  const confirmPassword = (document.getElementById('confirm-password-input')?.value || '').trim();

  if (!currentPassword || !newPassword || !confirmPassword) {
    if (errBanner) {
      errBanner.className = 'p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 font-medium text-xs';
      errBanner.textContent = 'Please fill in all password fields.';
    }
    return;
  }

  if (newPassword.length < 4) {
    if (errBanner) {
      errBanner.className = 'p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 font-medium text-xs';
      errBanner.textContent = 'New password must be at least 4 characters long.';
    }
    return;
  }

  if (newPassword !== confirmPassword) {
    if (errBanner) {
      errBanner.className = 'p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 font-medium text-xs';
      errBanner.textContent = 'New password and confirm password do not match!';
    }
    return;
  }

  const btn = document.getElementById('btn-submit-change-password');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-4 h-4 animate-spin"></i><span>Updating...</span>`;
    if (window.lucide) lucide.createIcons();
  }

  try {
    const res = await fetch('/api/auth/change-password', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        ...getAuthHeaders()
      },
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      if (errBanner) {
        errBanner.className = 'p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 font-medium text-xs';
        errBanner.textContent = data.error || 'Failed to update password.';
      }
      return;
    }

    if (succBanner) {
      succBanner.className = 'p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-medium text-xs';
      succBanner.textContent = 'Password changed successfully!';
    }
    showToast('Password updated successfully!', 'success');
    setTimeout(() => {
      closeChangePasswordModal();
    }, 1200);
  } catch (err) {
    if (errBanner) {
      errBanner.className = 'p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400 font-medium text-xs';
      errBanner.textContent = err.message || 'Error updating password';
    }
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="check" class="w-4 h-4"></i><span>Update Password</span>`;
      if (window.lucide) lucide.createIcons();
    }
  }
}

async function loadWatchlists() {
  if (!state.user && !state.isAdmin) return;
  try {
    const res = await fetch('/api/watchlists', { headers: getAuthHeaders() });
    const data = await res.json();
    if (data.success && Array.isArray(data.watchlists)) {
      state.watchlists = data.watchlists;
      document.querySelectorAll('.explore-wl-star-btn[data-wl-sym]').forEach(btn => {
        refreshExploreWatchlistStar(btn.dataset.wlSym);
      });
    }
  } catch (err) {}
}

function openAuthModal(tab = 'login') {
  switchAuthTab(tab);
  document.getElementById('login-error-banner')?.classList.add('hidden');
  document.getElementById('register-error-banner')?.classList.add('hidden');
  document.getElementById('register-success-banner')?.classList.add('hidden');
  
  const modal = document.getElementById('auth-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function closeAuthModal() {
  const modal = document.getElementById('auth-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function switchAuthTab(tab) {
  const tabLogin = document.getElementById('auth-tab-login');
  const tabRegister = document.getElementById('auth-tab-register');
  const formLogin = document.getElementById('login-form');
  const formRegister = document.getElementById('register-form');

  if (tab === 'login') {
    tabLogin?.classList.add('border-b-2', 'border-emerald-500', 'text-emerald-400');
    tabLogin?.classList.remove('text-slate-400');
    tabRegister?.classList.remove('border-b-2', 'border-emerald-500', 'text-emerald-400');
    tabRegister?.classList.add('text-slate-400');

    formLogin?.classList.remove('hidden');
    formRegister?.classList.add('hidden');
  } else {
    tabRegister?.classList.add('border-b-2', 'border-emerald-500', 'text-emerald-400');
    tabRegister?.classList.remove('text-slate-400');
    tabLogin?.classList.remove('border-b-2', 'border-emerald-500', 'text-emerald-400');
    tabLogin?.classList.add('text-slate-400');

    formRegister?.classList.remove('hidden');
    formLogin?.classList.add('hidden');
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-username')?.value.trim();
  const password = document.getElementById('login-password')?.value;
  const banner = document.getElementById('login-error-banner');

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Login failed');

    state.token = data.token;
    localStorage.setItem('authToken', data.token);
    state.user = data.user || { userId: data.userId || data.username, username: data.username, role: data.role };
    state.isAdmin = (state.user && state.user.role === 'admin');

    closeAuthModal();
    updateAuthUI(state.user);
    if (data.indicatorPreferences) {
      applyLoadedIndicatorPreferences(data.indicatorPreferences);
    }
    showToast(`Welcome back, ${state.user.username}!`, 'success');
  } catch (err) {
    if (banner) {
      banner.textContent = err.message;
      banner.classList.remove('hidden');
    }
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('reg-username')?.value.trim();
  const password = document.getElementById('reg-password')?.value;
  const confirmPassword = document.getElementById('reg-confirm-password')?.value;
  const errBanner = document.getElementById('register-error-banner');
  const succBanner = document.getElementById('register-success-banner');

  if (password !== confirmPassword) {
    if (errBanner) {
      errBanner.textContent = 'Passwords do not match';
      errBanner.classList.remove('hidden');
    }
    return;
  }

  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok || !data.success) throw new Error(data.error || 'Registration failed');

    state.token = data.token;
    localStorage.setItem('authToken', data.token);
    state.user = data.user || { userId: data.userId || data.username, username: data.username, role: 'user' };
    state.isAdmin = false;

    if (data.indicatorPreferences) {
      applyLoadedIndicatorPreferences(data.indicatorPreferences);
    }
    closeAuthModal();
    updateAuthUI(state.user);
    showToast(`Account created for ${data.username || (data.user && data.user.username)}!`, 'success');
  } catch (err) {
    if (errBanner) {
      errBanner.textContent = err.message;
      errBanner.classList.remove('hidden');
    }
  }
}

async function handleLogout() {
  try {
    await fetch('/api/auth/logout', { method: 'POST', headers: getAuthHeaders() });
  } catch (e) {}

  state.user = null;
  state.isAdmin = false;
  state.token = null;
  localStorage.removeItem('authToken');
  localStorage.removeItem('adminToken');
  updateAuthUI(null);
  showToast('Logged out successfully', 'info');
}

// -------------------------------------------------------------
// Market Analytics Data Loading & Rendering
// -------------------------------------------------------------

async function loadAnalyticsData() {
  // Progressive parallel loading: render fast pre-computed sections (Breadth, Sub-Sectors) immediately
  // without waiting for heavier endpoints like Explore (5s cold) or Sectoral Breadth (2s).
  const breadthPromise = fetch(`/api/analytics/breadth?sector=${encodeURIComponent(state.activeBreadthSector || 'all')}`)
    .then(r => r.json())
    .then(breadthData => {
      if (breadthData.success) {
        state.breadthData = breadthData;
      }
    })
    .catch(err => console.warn('Breadth load error:', err.message));

  const breadthHistoryPromise = fetchAndRenderBreadthHistory()
    .catch(err => console.warn('Breadth history load error:', err.message));

  const sectorsPromise = fetch('/api/analytics/sectors', { headers: getAuthHeaders() })
    .then(r => r.json())
    .then(sectorsData => {
      if (sectorsData.success) {
        state.subSectors = sectorsData.subSectors || [];
        state.analyticsPreferences = sectorsData.preferences || state.analyticsPreferences;
        renderSubSectorsGrid();
      }
    })
    .catch(err => console.warn('Sectors load error:', err.message));

  const indicesPromise = fetch('/api/analytics/indices')
    .then(r => r.json())
    .then(indicesData => {
      if (indicesData.success) {
        state.indicesData = indicesData.indices || [];
        renderIndicesRibbon(state.indicesData);
      }
    })
    .catch(err => console.warn('Indices load error:', err.message));

  const sectoralBreadthPromise = fetch('/api/analytics/sectoral-breadth')
    .then(r => r.json())
    .then(sectoralBreadthData => {
      if (sectoralBreadthData.success) {
        state.sectoralBreadthData = sectoralBreadthData.sectors || [];
        renderSectoralBreadthGrid();
      }
    })
    .catch(err => console.warn('Sectoral breadth load error:', err.message));

  const feedPromise = fetch('/api/feed/status')
    .then(r => r.json())
    .then(feedData => {
      if (feedData && (feedData.dhanActive || feedData.dhanConfigured)) {
        state.dhanActive = Boolean(feedData.dhanActive || feedData.dhanConfigured);
        updateDhanHeaderBadge();
      }
    })
    .catch(() => {});

  const explorePromise = fetch('/api/analytics/explore')
    .then(r => r.json())
    .then(exploreData => {
      if (exploreData.success) {
        if (!state.dhanActive && exploreData.dhanActive) {
          state.dhanActive = true;
          updateDhanHeaderBadge();
        }
        if (Array.isArray(exploreData.stocks)) {
          state.exploreStocks = exploreData.stocks;
          populateExploreSectorOptions();
          applyExploreFilters();
        }
      }
    })
    .catch(err => console.warn('Explore load error:', err.message));

  await Promise.allSettled([
    breadthPromise,
    breadthHistoryPromise,
    sectorsPromise,
    indicesPromise,
    sectoralBreadthPromise,
    feedPromise,
    explorePromise
  ]);
}

// -------------------------------------------------------------
// Daily Market Breadth History Controller (16 Columns Matrix)
// -------------------------------------------------------------

function formatBreadthDate(dateStr) {
  if (!dateStr) return '--';
  try {
    const s = String(dateStr).trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      return `${iso[3]}-${iso[2]}-${iso[1]}`;
    }
    const dmy = s.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
    if (dmy) {
      return `${dmy[1]}-${dmy[2]}-${dmy[3]}`;
    }
    const dt = new Date(s);
    if (!isNaN(dt.getTime())) {
      const dd = String(dt.getDate()).padStart(2, '0');
      const mm = String(dt.getMonth() + 1).padStart(2, '0');
      const yyyy = dt.getFullYear();
      return `${dd}-${mm}-${yyyy}`;
    }
  } catch (e) {}
  return dateStr;
}

function getDayBadge(day) {
  const d = day || '--';
  let color = 'text-slate-300';
  if (d === 'Mon') color = 'text-blue-400 font-semibold';
  else if (d === 'Fri') color = 'text-purple-400 font-semibold';
  else if (d === 'Wed') color = 'text-amber-400 font-medium';
  return `<span class="${color}">${d}</span>`;
}

function getBreadthPctBadge(val) {
  if (val === undefined || val === null || isNaN(val)) return '<span class="text-slate-500 font-mono text-[10px]">--</span>';
  const num = Number(val);
  let colorClass = 'text-rose-400 bg-rose-500/10 border-rose-500/25';
  if (num >= 60) {
    colorClass = 'text-emerald-400 bg-emerald-500/15 border-emerald-500/30';
  } else if (num >= 40) {
    colorClass = 'text-amber-400 bg-amber-500/15 border-amber-500/30';
  }
  return `<span class="inline-block px-1.5 py-0.5 rounded text-[11px] font-mono font-bold border ${colorClass}">${num.toFixed(1)}%</span>`;
}

async function setBreadthRange(range) {
  state.breadthRange = range;
  state.breadthPage = 1;

  const pillContainer = document.getElementById('breadth-range-pills');
  if (pillContainer) {
    const buttons = pillContainer.querySelectorAll('button');
    buttons.forEach(btn => {
      if (btn.getAttribute('data-range') === range) {
        btn.className = 'px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold shadow-sm transition-all cursor-pointer';
      } else {
        btn.className = 'px-2.5 py-1 rounded-lg text-slate-400 hover:text-white transition-all font-semibold cursor-pointer';
      }
    });
  }

  await fetchAndRenderBreadthHistory();
}

function handleBreadthSearch(query) {
  state.breadthSearch = (query || '').toLowerCase().trim();
  state.breadthPage = 1;
  renderMarketBreadthRows();
}

function handleBreadthPageChange(page) {
  state.breadthPage = page;
  renderMarketBreadthRows();
}

async function syncTodayBreadth() {
  const icon = document.getElementById('icon-sync-breadth');
  if (icon) icon.classList.add('animate-spin');

  try {
    const res = await fetch('/api/analytics/breadth-history/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    const data = await res.json();
    if (data.success) {
      await fetchAndRenderBreadthHistory();
      if (typeof showToast === 'function') {
        showToast('Daily market breadth updated successfully!', 'success');
      }
    }
  } catch (err) {
    console.error('Error syncing today breadth:', err);
  } finally {
    if (icon) icon.classList.remove('animate-spin');
  }
}

function exportBreadthCsv() {
  const range = state.breadthRange || 'all';
  window.open(`/api/analytics/breadth-history/export?range=${encodeURIComponent(range)}`, '_blank');
}

async function fetchAndRenderBreadthHistory() {
  const range = state.breadthRange || '1y';
  try {
    const res = await fetch(`/api/analytics/breadth-history?range=${encodeURIComponent(range)}`);
    const json = await res.json();
    if (json.success && Array.isArray(json.data)) {
      state.breadthHistoryRecords = json.data;
      renderMarketBreadthQuickSummary(json.latest || json.data[0]);
      renderMarketBreadthRows();
    }
  } catch (err) {
    console.error('Error fetching market breadth history:', err);
  }
}

function getRatio52wBadge(ratioVal, high52w = null, low52w = null) {
  let effectiveVal = ratioVal;
  if (typeof high52w === 'number' && typeof low52w === 'number' && !isNaN(high52w) && !isNaN(low52w)) {
    effectiveVal = low52w > 0 ? Number((high52w / low52w).toFixed(2)) : (high52w > 0 ? Number(high52w.toFixed(2)) : 0);
  }
  if (typeof effectiveVal !== 'number' || isNaN(effectiveVal)) {
    return '<span class="text-slate-500">--</span>';
  }
  const val = Number(effectiveVal.toFixed(2));
  let label = 'weak';
  let cls = 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  if (val >= 4.0) {
    label = 'Strong';
    cls = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  } else if (val >= 2.0) {
    label = 'okGood';
    cls = 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  } else if (val >= 0.5) {
    label = 'weakOk';
    cls = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  }
  const ruleTip = `52W R = ${val.toFixed(2)} (${label}) · Rules: >= 4.00 Strong | >= 2.00 okGood | >= 0.50 weakOk | < 0.50 weak`;
  return `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border cursor-help ${cls}" title="${ruleTip}">${val.toFixed(2)}</span>`;
}

function getRatio45Badge(ratioVal, up45 = null, down45 = null) {
  let effectiveVal = ratioVal;
  if (typeof up45 === 'number' && typeof down45 === 'number' && !isNaN(up45) && !isNaN(down45)) {
    effectiveVal = down45 > 0 ? Number((up45 / down45).toFixed(2)) : (up45 > 0 ? Number(up45.toFixed(2)) : 0);
  }
  if (typeof effectiveVal !== 'number' || isNaN(effectiveVal)) {
    return '<span class="text-slate-500">--</span>';
  }
  const val = Number(effectiveVal.toFixed(2));
  let label = 'weak';
  let cls = 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  if (val >= 4.0) {
    label = 'Strong';
    cls = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40';
  } else if (val >= 2.0) {
    label = 'okGood';
    cls = 'bg-sky-500/15 text-sky-300 border-sky-500/30';
  } else if (val >= 0.5) {
    label = 'weakOk';
    cls = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
  }
  const ruleTip = `4.5 R = ${val.toFixed(2)} (${label}) · Rules: >= 4.00 Strong | >= 2.00 okGood | >= 0.50 weakOk | < 0.50 weak`;
  return `<span class="px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border cursor-help ${cls}" title="${ruleTip}">${val.toFixed(2)}</span>`;
}

function renderMarketBreadthQuickSummary(latest) {
  const badgeDate = document.getElementById('badge-breadth-latest-date');
  if (badgeDate && latest) {
    badgeDate.textContent = `Latest: ${formatBreadthDate(latest.date)} (${latest.day})`;
  }

  const container = document.getElementById('breadth-quick-summary');
  if (!container) return;
  if (!latest) {
    container.innerHTML = '';
    return;
  }

  const adRatio = latest.declines > 0 ? (latest.advances / latest.declines).toFixed(2) : (latest.advances > 0 ? '10.0' : '1.0');
  const adColor = Number(adRatio) >= 1.5 ? 'text-emerald-400' : (Number(adRatio) >= 0.8 ? 'text-amber-400' : 'text-rose-400');

  let regimeText = 'Defensive Regime ❄️';
  let regimeClass = 'border-rose-500/30 bg-rose-500/10 text-rose-400';
  if (latest.universe_pctAbove20 >= 60) {
    regimeText = 'Healthy Bullish ⚡';
    regimeClass = 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400';
  } else if (latest.universe_pctAbove20 >= 40) {
    regimeText = 'Neutral Divergence ⚖️';
    regimeClass = 'border-amber-500/30 bg-amber-500/10 text-amber-400';
  }

  container.innerHTML = `
    <!-- Card 1: Advances & Declines -->
    <div class="p-3 rounded-xl bg-dark-bg/60 border border-dark-border flex flex-col gap-1">
      <span class="text-[10px] uppercase font-bold text-slate-400">Advances / Declines</span>
      <div class="flex items-baseline gap-1.5 font-mono">
        <span class="text-base font-bold text-emerald-400">${latest.advances?.toLocaleString()}</span>
        <span class="text-xs text-slate-500">/</span>
        <span class="text-base font-bold text-rose-400">${latest.declines?.toLocaleString()}</span>
      </div>
      <span class="text-[10px] text-slate-400 font-mono">A/D Ratio: <strong class="${adColor}">${adRatio}</strong></span>
    </div>

    <!-- Card 2: 4.5% Thrust & 4.5 R -->
    <div class="p-3 rounded-xl bg-dark-bg/60 border border-dark-border flex flex-col gap-1">
      <span class="text-[10px] uppercase font-bold text-slate-400">4.5%+ Momentum &amp; 4.5 R</span>
      <div class="flex items-baseline gap-1.5 font-mono">
        <span class="text-base font-bold text-emerald-400">+${(latest.up45pct ?? 0).toLocaleString()}</span>
        <span class="text-xs text-slate-500">/</span>
        <span class="text-base font-bold text-rose-400">-${(latest.down45pct ?? 0).toLocaleString()}</span>
      </div>
      <div class="text-[10px] text-slate-400">4.5 R: ${getRatio45Badge(latest.ratio45, latest.up45pct, latest.down45pct)}</div>
    </div>

    <!-- Card 3: Universe 20 & 50 MA -->
    <div class="p-3 rounded-xl bg-dark-bg/60 border border-dark-border flex flex-col gap-1">
      <span class="text-[10px] uppercase font-bold text-slate-400">Universe % &gt; 20 / 50 MA</span>
      <div class="flex items-baseline gap-2 font-mono">
        <span class="text-base font-bold text-slate-100">${latest.universe_pctAbove20}%</span>
        <span class="text-xs text-slate-400">/ ${latest.universe_pctAbove50}%</span>
      </div>
      <span class="text-[10px] text-slate-400">Clean Operating Universe</span>
    </div>

    <!-- Card 4: 52W Highs / Lows -->
    <div class="p-3 rounded-xl bg-dark-bg/60 border border-dark-border flex flex-col gap-1">
      <span class="text-[10px] uppercase font-bold text-slate-400">52WH / 52WL &amp; 52W R</span>
      <div class="flex items-baseline gap-1.5 font-mono">
        <span class="text-base font-bold text-emerald-400">${(latest.high52wCount ?? 0).toLocaleString()}</span>
        <span class="text-xs text-slate-500">/</span>
        <span class="text-base font-bold text-rose-400">${(latest.low52wCount ?? 0).toLocaleString()}</span>
      </div>
      <div class="text-[10px] text-slate-400">52W R: ${getRatio52wBadge(latest.ratio52w, latest.high52wCount, latest.low52wCount)}</div>
    </div>

    <!-- Card 6: Market Regime -->
    <div class="p-3 rounded-xl bg-dark-bg/60 border border-dark-border flex flex-col justify-between gap-1">
      <span class="text-[10px] uppercase font-bold text-slate-400">Institutional Regime</span>
      <span class="px-2 py-0.5 rounded text-[11px] font-bold border text-center ${regimeClass}">
        ${regimeText}
      </span>
      <span class="text-[10px] text-slate-400 text-center font-mono">${latest.universe_pctAbove10}% &gt; 10MA</span>
    </div>
  `;
}

function renderMarketBreadthRows() {
  const tbody = document.getElementById('tbody-market-breadth');
  if (!tbody) return;

  const records = state.breadthHistoryRecords || [];
  const query = state.breadthSearch || '';

  let filtered = records;
  if (query) {
    filtered = filtered.filter(r => 
      (r.date && r.date.toLowerCase().includes(query)) ||
      (r.day && r.day.toLowerCase().includes(query)) ||
      formatBreadthDate(r.date).toLowerCase().includes(query)
    );
  }

  const total = filtered.length;
  const pageSize = state.breadthPageSize || 40;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  if (state.breadthPage > totalPages) state.breadthPage = totalPages;
  const curPage = Math.max(1, state.breadthPage || 1);

  const startIdx = (curPage - 1) * pageSize;
  const pageRows = filtered.slice(startIdx, startIdx + pageSize);

  if (pageRows.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="14" class="px-4 py-8 text-center text-slate-500 font-sans">
          No market breadth records found matching "${query}".
        </td>
      </tr>
    `;
  } else {
    tbody.innerHTML = pageRows.map(r => {
      const formattedDate = formatBreadthDate(r.date);
      const dayBadge = getDayBadge(r.day);

      return `
        <tr class="hover:bg-dark-accent/40 transition-colors">
          <!-- Calendar -->
          <td class="px-3 py-2 text-left sticky left-0 z-10 bg-dark-card/95 border-r border-dark-border/40 font-semibold text-slate-200">
            ${formattedDate}
          </td>
          <td class="px-2.5 py-2 text-center sticky left-[95px] z-10 bg-dark-card/95 border-r border-dark-border/60">
            ${dayBadge}
          </td>

          <!-- Momentum -->
          <td class="px-3 py-2 text-right text-emerald-400 font-semibold">
            ${r.advances?.toLocaleString() ?? '--'}
          </td>
          <td class="px-3 py-2 text-right text-rose-400 font-semibold">
            ${r.declines?.toLocaleString() ?? '--'}
          </td>
          <td class="px-3 py-2 text-right text-emerald-300 font-mono font-semibold">
            ${r.high52wCount?.toLocaleString() ?? '--'}
          </td>
          <td class="px-3 py-2 text-right text-rose-300 font-mono font-semibold">
            ${r.low52wCount?.toLocaleString() ?? '--'}
          </td>
          <td class="px-3 py-2 text-center">
            ${getRatio52wBadge(r.ratio52w, r.high52wCount, r.low52wCount)}
          </td>
          <td class="px-3 py-2 text-right text-emerald-400 font-mono">
            ${r.up45pct?.toLocaleString() ?? '--'}
          </td>
          <td class="px-3 py-2 text-right text-rose-400 font-mono">
            ${r.down45pct?.toLocaleString() ?? '--'}
          </td>
          <td class="px-3 py-2 text-center border-r border-dark-border/50">
            ${getRatio45Badge(r.ratio45, r.up45pct, r.down45pct)}
          </td>

          <!-- Clean Universe Breadth -->
          <td class="px-2.5 py-2 text-center">${getBreadthPctBadge(r.universe_pctAbove10)}</td>
          <td class="px-2.5 py-2 text-center">${getBreadthPctBadge(r.universe_pctAbove20)}</td>
          <td class="px-2.5 py-2 text-center">${getBreadthPctBadge(r.universe_pctAbove50)}</td>
          <td class="px-2.5 py-2 text-center">${getBreadthPctBadge(r.universe_pctAbove150)}</td>
        </tr>
      `;
    }).join('');
  }

  const infoEl = document.getElementById('breadth-pagination-info');
  if (infoEl) {
    const endRow = Math.min(startIdx + pageSize, total);
    infoEl.textContent = total > 0 ? `Showing ${startIdx + 1}–${endRow} of ${total} trading sessions` : 'No trading sessions';
  }

  const paginationEl = document.getElementById('breadth-pagination-controls');
  if (paginationEl) {
    if (totalPages <= 1) {
      paginationEl.innerHTML = '';
    } else {
      let btns = `
        <button onclick="handleBreadthPageChange(${curPage - 1})" ${curPage === 1 ? 'disabled class="px-2 py-1 rounded bg-dark-bg text-slate-600 cursor-not-allowed"' : 'class="px-2 py-1 rounded bg-dark-bg hover:bg-dark-accent text-slate-300 transition cursor-pointer"'}>
          Prev
        </button>
        <span class="px-2 text-slate-400">Page ${curPage} of ${totalPages}</span>
        <button onclick="handleBreadthPageChange(${curPage + 1})" ${curPage === totalPages ? 'disabled class="px-2 py-1 rounded bg-dark-bg text-slate-600 cursor-not-allowed"' : 'class="px-2 py-1 rounded bg-dark-bg hover:bg-dark-accent text-slate-300 transition cursor-pointer"'}>
          Next
        </button>
      `;
      paginationEl.innerHTML = btns;
    }
  }

  if (window.lucide && typeof window.lucide.createIcons === 'function') {
    window.lucide.createIcons();
  }
}

// Backwards compatibility stub if anything calls old renderBreadthDiagnostics
function renderBreadthDiagnostics(data) {
  // Handled by fetchAndRenderBreadthHistory
}
function handleBreadthSectorChange() {}


function renderSectoralBreadthGrid() {
  const container = document.getElementById('sectoral-breadth-grid');
  if (!container) return;
  container.innerHTML = '';

  let sectors = [...(state.sectoralBreadthData || [])];

  // 1. Filter by category
  if (state.activeSectoralCategory && state.activeSectoralCategory !== 'all') {
    sectors = sectors.filter(s => (s.category || '').toLowerCase().includes(state.activeSectoralCategory.toLowerCase()));
  }

  // 2. Filter by search query
  if (state.sectoralSearchQuery) {
    const q = state.sectoralSearchQuery.toLowerCase();
    sectors = sectors.filter(s => 
      s.name.toLowerCase().includes(q) || 
      (s.category && s.category.toLowerCase().includes(q)) ||
      (s.stocks && s.stocks.some(st => st.symbol.toLowerCase().includes(q) || (st.name || '').toLowerCase().includes(q)))
    );
  }

  // Update summary badge
  const badgeSummary = document.getElementById('badge-sectoral-summary');
  if (badgeSummary) {
    const totalAdv = sectors.reduce((acc, s) => acc + (s.advances || 0), 0);
    const totalDec = sectors.reduce((acc, s) => acc + (s.declines || 0), 0);
    badgeSummary.textContent = `${sectors.length} Sectors (${totalAdv}A / ${totalDec}D)`;
  }

  // 3. Sort sectors
  sectors.sort((a, b) => {
    let valA, valB;
    switch (state.sectoralBreadthSortField) {
      case 'change':
        valA = a.changePercent || 0;
        valB = b.changePercent || 0;
        break;
      case 'adRatio':
        valA = a.adRatio || 0;
        valB = b.adRatio || 0;
        break;
      case 'advances':
        valA = a.advances || 0;
        valB = b.advances || 0;
        break;
      case 'name':
        return state.sectoralBreadthSortAsc 
          ? a.name.localeCompare(b.name) 
          : b.name.localeCompare(a.name);
      default:
        valA = a.changePercent || 0;
        valB = b.changePercent || 0;
    }
    return state.sectoralBreadthSortAsc ? (valA - valB) : (valB - valA);
  });

  if (sectors.length === 0) {
    container.innerHTML = `
      <div class="col-span-full p-8 text-center bg-dark-bg/40 border border-dark-border rounded-2xl text-slate-400">
        <i data-lucide="search-x" class="w-8 h-8 mx-auto mb-2 text-slate-500"></i>
        <p class="text-sm font-semibold">No sectoral indices match the selected filter</p>
      </div>
    `;
    lucide.createIcons();
    return;
  }

  sectors.forEach(sec => {
    const card = document.createElement('div');
    card.className = 'group p-3.5 rounded-2xl bg-dark-bg/70 hover:bg-dark-bg/95 border border-dark-border hover:border-emerald-500/40 transition-all duration-200 flex flex-col justify-between gap-2.5 shadow-md';

    const isPositive = (sec.changePercent || 0) >= 0;
    const chgClass = isPositive ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-rose-400 bg-rose-500/10 border-rose-500/20';
    const chgSign = isPositive ? '+' : '';

    const advPct = sec.advancePercent || (sec.totalConstituents ? Math.round((sec.advances / sec.totalConstituents) * 100) : 50);
    const decPct = sec.declinePercent || (sec.totalConstituents ? Math.round((sec.declines / sec.totalConstituents) * 100) : 50);
    const unchCount = sec.unchanged || 0;
    const unchPct = (unchCount > 0 && sec.totalConstituents) ? Number(((unchCount / sec.totalConstituents) * 100).toFixed(1)) : 0;

    const shortCode = sec.name.replace('NIFTY ', '').substring(0, 3).toUpperCase();
    const avatarClass = advPct >= 50 ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-400 border-rose-500/30';

    card.innerHTML = `
      <!-- Row 1: Header (Avatar, Sector Name, Category, LTP & % Change) -->
      <div class="flex items-center justify-between gap-2 cursor-pointer" onclick="openSectoralStocksModal('${sec.id}', 'all')">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-lg ${avatarClass} border font-mono font-bold text-xs flex items-center justify-center shrink-0">
            ${shortCode}
          </div>
          <div class="min-w-0">
            <h4 class="text-xs font-bold text-white group-hover:text-emerald-400 transition-colors truncate font-mono">${sec.name}</h4>
            <span class="text-[10px] text-slate-400 line-clamp-1">${sec.category || 'Sector'} · ${sec.totalConstituents} Stocks</span>
          </div>
        </div>
        <div class="flex flex-col items-end shrink-0 font-mono">
          <span class="text-xs font-bold text-slate-100">${fmt.currency(sec.ltp)}</span>
          <span class="px-1.5 py-0.2 rounded text-[10px] font-bold border ${chgClass}">
            ${chgSign}${Number(sec.changePercent || 0).toFixed(2)}%
          </span>
        </div>
      </div>

      <!-- Row 2: Advance / Decline Counts & 2-Tone Progress Bar -->
      <div class="flex flex-col gap-1.5 font-mono text-[10px]">
        <div class="flex items-center justify-between">
          <!-- Advances Pill (Clickable) -->
          <button onclick="event.stopPropagation(); openSectoralStocksModal('${sec.id}', 'advance')"
            class="flex items-center gap-1 text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer px-1.5 py-0.5 rounded-md hover:bg-emerald-500/10 transition-colors"
            title="Click to view all ${sec.advances} advancing stocks in ${sec.name}">
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span>${sec.advances} Adv (${advPct}%)</span>
          </button>

          <!-- Declines Pill (Clickable) -->
          <button onclick="event.stopPropagation(); openSectoralStocksModal('${sec.id}', 'decline')"
            class="flex items-center gap-1 text-rose-400 hover:text-rose-300 font-semibold cursor-pointer px-1.5 py-0.5 rounded-md hover:bg-rose-500/10 transition-colors"
            title="Click to view all ${sec.declines} declining stocks in ${sec.name}">
            <span>${sec.declines} Dec (${decPct}%)</span>
            <span class="w-1.5 h-1.5 rounded-full bg-rose-400"></span>
          </button>
        </div>

        <!-- 2-Tone Horizontal Progress Bar Strip -->
        <div class="h-2 w-full bg-dark-card rounded-full overflow-hidden flex border border-dark-border/60 cursor-pointer shadow-inner"
             onclick="openSectoralStocksModal('${sec.id}', 'all')"
             title="${sec.advances} Adv (${advPct}%) / ${sec.declines} Dec (${decPct}%) - Click to inspect">
          <div class="h-full bg-emerald-500 hover:bg-emerald-400 transition-all duration-300" style="width: ${advPct}%"></div>
          ${unchPct > 0 ? `<div class="h-full bg-slate-600" style="width: ${unchPct}%"></div>` : ''}
          <div class="h-full bg-rose-500 hover:bg-rose-400 transition-all duration-300" style="width: ${decPct}%"></div>
        </div>
      </div>

      <!-- Row 3: Strength Pill, A/D Ratio & Inspect Button -->
      <div class="flex items-center justify-between text-[10px] text-slate-400 pt-1.5 border-t border-dark-border/40 font-mono">
        <div class="flex items-center gap-1.5">
          <span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-dark-card border border-dark-border ${advPct >= 60 ? 'text-emerald-400 border-emerald-500/20' : advPct <= 40 ? 'text-rose-400 border-rose-500/20' : 'text-slate-300'}">
            ${sec.strength || 'Neutral ⚖️'}
          </span>
          <span>A/D: <strong class="${sec.adRatio >= 1 ? 'text-emerald-400' : 'text-rose-400'}">${sec.adRatio}</strong></span>
        </div>
        <button onclick="openSectoralStocksModal('${sec.id}', 'all')"
          class="text-slate-400 hover:text-emerald-400 flex items-center gap-0.5 transition-colors cursor-pointer px-1 py-0.5 font-sans font-medium"
          title="Inspect all ${sec.totalConstituents} constituent stocks">
          <span>Inspect</span>
          <i data-lucide="chevron-right" class="w-3 h-3"></i>
        </button>
      </div>
    `;

    container.appendChild(card);
  });

  lucide.createIcons();
}

function generateSectorDonutSvg(advances, declines, unchanged, total, sectorId) {
  const tot = total || (advances + declines + unchanged) || 1;
  const radius = 38;
  const circumference = 2 * Math.PI * radius; // ~238.76

  const advRatio = (advances || 0) / tot;
  const decRatio = (declines || 0) / tot;
  const unchRatio = (unchanged || 0) / tot;

  const advDash = advRatio * circumference;
  const decDash = decRatio * circumference;
  const unchDash = unchRatio * circumference;

  const offsetAdv = 0;
  const offsetDec = -advDash;
  const offsetUnch = -(advDash + decDash);

  return `
    <div class="relative w-28 h-28 flex items-center justify-center select-none group/donut">
      <svg class="w-28 h-28 transform -rotate-90" viewBox="0 0 100 100">
        <!-- Background Circle -->
        <circle cx="50" cy="50" r="${radius}" stroke="#1e293b" stroke-width="10" fill="none" />
        
        <!-- Advances (Green) Segment -->
        ${advDash > 0 ? `
          <circle cx="50" cy="50" r="${radius}"
            stroke="#10b981"
            stroke-width="10"
            stroke-dasharray="${advDash} ${circumference}"
            stroke-dashoffset="${offsetAdv}"
            stroke-linecap="butt"
            fill="none"
            class="cursor-pointer transition-all duration-300 hover:stroke-[13] hover:brightness-125"
            onclick="event.stopPropagation(); openSectoralStocksModal('${sectorId}', 'advance')"
          >
            <title>🟢 Advances: ${advances} (${(advRatio * 100).toFixed(1)}%) - Click to view advancing stocks</title>
          </circle>
        ` : ''}

        <!-- Declines (Red) Segment -->
        ${decDash > 0 ? `
          <circle cx="50" cy="50" r="${radius}"
            stroke="#ef4444"
            stroke-width="10"
            stroke-dasharray="${decDash} ${circumference}"
            stroke-dashoffset="${offsetDec}"
            stroke-linecap="butt"
            fill="none"
            class="cursor-pointer transition-all duration-300 hover:stroke-[13] hover:brightness-125"
            onclick="event.stopPropagation(); openSectoralStocksModal('${sectorId}', 'decline')"
          >
            <title>🔴 Declines: ${declines} (${(decRatio * 100).toFixed(1)}%) - Click to view declining stocks</title>
          </circle>
        ` : ''}

        <!-- Unchanged (Gray) Segment -->
        ${unchDash > 0 ? `
          <circle cx="50" cy="50" r="${radius}"
            stroke="#64748b"
            stroke-width="10"
            stroke-dasharray="${unchDash} ${circumference}"
            stroke-dashoffset="${offsetUnch}"
            stroke-linecap="butt"
            fill="none"
            class="cursor-pointer transition-all duration-300 hover:stroke-[13]"
            onclick="event.stopPropagation(); openSectoralStocksModal('${sectorId}', 'unchanged')"
          >
            <title>⚪ Unchanged: ${unchanged} (${(unchRatio * 100).toFixed(1)}%)</title>
          </circle>
        ` : ''}
      </svg>

      <!-- Center Text Badge (Clickable) -->
      <div class="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
        <span class="text-xs font-mono font-bold leading-tight">
          <span class="text-emerald-400">${advances}</span><span class="text-slate-500">/</span><span class="text-rose-400">${declines}</span>
        </span>
        <span class="text-[9px] text-slate-400 font-mono leading-tight">A / D</span>
      </div>
    </div>
  `;
}

function handleSectoralBreadthSort(field) {
  if (state.sectoralBreadthSortField === field) {
    state.sectoralBreadthSortAsc = !state.sectoralBreadthSortAsc;
  } else {
    state.sectoralBreadthSortField = field;
    state.sectoralBreadthSortAsc = (field === 'name');
  }

  document.querySelectorAll('.sec-sort-btn').forEach(btn => {
    btn.classList.remove('active', 'bg-emerald-600', 'text-white');
    btn.classList.add('text-slate-400');
  });
  const mapBtn = {
    change: 'btn-sort-sec-change',
    adRatio: 'btn-sort-sec-ad',
    advances: 'btn-sort-sec-adv',
    name: 'btn-sort-sec-name'
  };
  const activeBtn = document.getElementById(mapBtn[field]);
  if (activeBtn) {
    activeBtn.classList.add('active', 'bg-emerald-600', 'text-white');
    activeBtn.classList.remove('text-slate-400');
  }

  renderSectoralBreadthGrid();
}

function handleSectoralCategoryFilter(cat, btnEl) {
  state.activeSectoralCategory = cat;
  document.querySelectorAll('.sec-cat-pill').forEach(pill => {
    pill.classList.remove('active', 'bg-emerald-600', 'text-white');
    pill.classList.add('bg-dark-bg', 'text-slate-400', 'border', 'border-dark-border');
  });
  if (btnEl) {
    btnEl.classList.add('active', 'bg-emerald-600', 'text-white');
    btnEl.classList.remove('bg-dark-bg', 'text-slate-400', 'border', 'border-dark-border');
  }
  renderSectoralBreadthGrid();
}

function handleSectorSearchInput(query) {
  state.sectoralSearchQuery = (query || '').toLowerCase().trim();
  renderSectoralBreadthGrid();
}

function openSectoralStocksModal(sectorId, filterType = 'all') {
  const sector = (state.sectoralBreadthData || []).find(s => s.id === sectorId);
  if (!sector) return;

  state.activeSectorModalData = sector;
  state.sectoralModalFilter = filterType;
  state.sectoralModalSearch = '';

  const inputSearch = document.getElementById('ssm-stock-search');
  if (inputSearch) inputSearch.value = '';
  const selSector = document.getElementById('select-explore-sector');
  if (selSector) selSector.value = 'all';

  if (filterType === 'advance') {
    state.sectoralModalSortField = 'changePercent';
    state.sectoralModalSortAsc = false;
  } else if (filterType === 'decline') {
    state.sectoralModalSortField = 'changePercent';
    state.sectoralModalSortAsc = true;
  } else {
    state.sectoralModalSortField = 'changePercent';
    state.sectoralModalSortAsc = false;
  }

  const elName = document.getElementById('ssm-sector-name');
  const elLtp = document.getElementById('ssm-sector-ltp');
  const elChg = document.getElementById('ssm-sector-change');
  const elAd = document.getElementById('ssm-sector-ad');
  const elStrength = document.getElementById('ssm-strength-badge');

  if (elName) elName.textContent = sector.name;
  if (elLtp) elLtp.textContent = fmt.currency(secLtp(sector));
  if (elChg) {
    const isPos = (sector.changePercent || 0) >= 0;
    elChg.textContent = `${isPos ? '+' : ''}${Number(sector.changePercent || 0).toFixed(2)}% (${isPos ? '+' : ''}${fmt.currency(sector.pointChange || 0)} pts)`;
    elChg.className = isPos ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold';
  }
  if (elAd) elAd.textContent = sector.adRatio;
  if (elStrength) elStrength.textContent = sector.strength || 'Neutral ⚖️';

  const cntAll = document.getElementById('ssm-count-all');
  const cntAdv = document.getElementById('ssm-count-advance');
  const cntDec = document.getElementById('ssm-count-decline');
  const cntUnch = document.getElementById('ssm-count-unchanged');

  if (cntAll) cntAll.textContent = sector.totalConstituents;
  if (cntAdv) cntAdv.textContent = sector.advances;
  if (cntDec) cntDec.textContent = sector.declines;
  if (cntUnch) cntUnch.textContent = sector.unchanged || 0;

  updateSectoralModalTabStyles();
  renderSectoralStockTable();

  const modal = document.getElementById('sectoral-stocks-modal');
  modal?.classList.remove('hidden');
  modal?.classList.add('flex');
}

function secLtp(sec) {
  return sec?.ltp || 0;
}

function closeSectoralStocksModal() {
  const modal = document.getElementById('sectoral-stocks-modal');
  modal?.classList.add('hidden');
  modal?.classList.remove('flex');
}

function setSectoralStockFilter(filterType, btnEl) {
  state.sectoralModalFilter = filterType;
  updateSectoralModalTabStyles();
  renderSectoralStockTable();
}

function updateSectoralModalTabStyles() {
  const tabs = ['all', 'advance', 'decline', 'unchanged'];
  tabs.forEach(t => {
    const btn = document.getElementById(`ssm-tab-${t}`);
    if (!btn) return;
    if (t === state.sectoralModalFilter) {
      if (t === 'advance') {
        btn.className = 'ssm-filter-tab px-3 py-1.5 rounded-xl font-semibold bg-emerald-600 text-white shadow-sm transition-all cursor-pointer flex items-center gap-1';
      } else if (t === 'decline') {
        btn.className = 'ssm-filter-tab px-3 py-1.5 rounded-xl font-semibold bg-rose-600 text-white shadow-sm transition-all cursor-pointer flex items-center gap-1';
      } else {
        btn.className = 'ssm-filter-tab px-3 py-1.5 rounded-xl font-semibold bg-blue-600 text-white shadow-sm transition-all cursor-pointer flex items-center gap-1';
      }
    } else {
      btn.className = 'ssm-filter-tab px-3 py-1.5 rounded-xl font-semibold bg-dark-bg border border-dark-border text-slate-300 hover:text-white transition-all cursor-pointer flex items-center gap-1';
    }
  });

  const badge = document.getElementById('ssm-filter-badge');
  if (badge && state.activeSectorModalData) {
    const sec = state.activeSectorModalData;
    if (state.sectoralModalFilter === 'advance') {
      badge.textContent = `🟢 Advancing Stocks (${sec.advances})`;
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30';
    } else if (state.sectoralModalFilter === 'decline') {
      badge.textContent = `🔴 Declining Stocks (${sec.declines})`;
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30';
    } else if (state.sectoralModalFilter === 'unchanged') {
      badge.textContent = `⚪ Unchanged Stocks (${sec.unchanged || 0})`;
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-500/20 text-slate-300 border border-slate-500/30';
    } else {
      badge.textContent = `All Constituents (${sec.totalConstituents})`;
      badge.className = 'px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-500/20 text-blue-400 border border-blue-500/30';
    }
  }
}

function filterSectoralStockTable() {
  const input = document.getElementById('ssm-stock-search');
  state.sectoralModalSearch = (input?.value || '').toLowerCase().trim();
  renderSectoralStockTable();
}

function handleSectoralStockSort(field) {
  if (state.sectoralModalSortField === field) {
    state.sectoralModalSortAsc = !state.sectoralModalSortAsc;
  } else {
    state.sectoralModalSortField = field;
    state.sectoralModalSortAsc = (field === 'symbol' || field === 'name');
  }
  renderSectoralStockTable();
}

function renderSectoralStockTable() {
  const tbody = document.getElementById('sectoral-stocks-tbody');
  if (!tbody || !state.activeSectorModalData) return;
  tbody.innerHTML = '';

  let stocks = [...(state.activeSectorModalData.stocks || [])];

  // 1. Filter by status (all / advance / decline / unchanged)
  if (state.sectoralModalFilter && state.sectoralModalFilter !== 'all') {
    stocks = stocks.filter(s => s.status === state.sectoralModalFilter);
  }

  // 2. Filter by search text
  if (state.sectoralModalSearch) {
    const q = state.sectoralModalSearch;
    stocks = stocks.filter(s => s.symbol.toLowerCase().includes(q) || (s.name || '').toLowerCase().includes(q));
  }

  // 3. Sort stocks
  stocks.sort((a, b) => {
    let valA, valB;
    switch (state.sectoralModalSortField) {
      case 'rank':
        valA = a.rank || 0;
        valB = b.rank || 0;
        break;
      case 'symbol':
        return state.sectoralModalSortAsc ? a.symbol.localeCompare(b.symbol) : b.symbol.localeCompare(a.symbol);
      case 'name':
        return state.sectoralModalSortAsc ? (a.name || '').localeCompare(b.name || '') : (b.name || '').localeCompare(a.name || '');
      case 'ltp':
        valA = a.ltp || 0;
        valB = b.ltp || 0;
        break;
      case 'change':
        valA = a.change || 0;
        valB = b.change || 0;
        break;
      case 'changePercent':
        valA = a.changePercent || 0;
        valB = b.changePercent || 0;
        break;
      case 'volume':
        valA = a.volume || 0;
        valB = b.volume || 0;
        break;
      case 'mcap':
        valA = a.mcap || 0;
        valB = b.mcap || 0;
        break;
      default:
        valA = a.changePercent || 0;
        valB = b.changePercent || 0;
    }
    return state.sectoralModalSortAsc ? (valA - valB) : (valB - valA);
  });

  updateSectoralSortIcons();

  if (stocks.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="10" class="py-8 text-center text-slate-500 font-sans">
          <i data-lucide="inbox" class="w-6 h-6 mx-auto mb-1 text-slate-600"></i>
          <span>No stocks found matching the criteria</span>
        </td>
      </tr>
    `;
    lucide.createIcons();
    return;
  }

  stocks.forEach((stk, idx) => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-dark-accent/40 transition-colors group';

    const isPos = (stk.changePercent || 0) >= 0;
    const chgClass = isPos ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-rose-400 bg-rose-500/10 border-rose-500/20';
    const chgSign = isPos ? '+' : '';

    let volStr = '--';
    if (stk.volume) {
      if (stk.volume >= 10000000) volStr = `${(stk.volume / 10000000).toFixed(2)} Cr`;
      else if (stk.volume >= 100000) volStr = `${(stk.volume / 100000).toFixed(2)} L`;
      else volStr = stk.volume.toLocaleString('en-IN');
    }

    tr.innerHTML = `
      <td class="py-2.5 px-3 text-center text-slate-500 font-bold">${idx + 1}</td>
      <td class="py-2.5 px-3 font-bold text-white">
        <div class="flex items-center gap-1.5">
          <span onclick="openStockChartModal('${stk.symbol}', '${(stk.name || stk.symbol).replace(/'/g, "\\'")}', state.activeSectorModalData ? state.activeSectorModalData.stocks : [])" class="px-2 py-0.5 rounded bg-dark-bg border border-dark-border text-blue-400 hover:text-emerald-400 hover:border-emerald-500/30 transition-all cursor-pointer">${stk.symbol}</span>
          ${typeof getStockInfoButtonHtml === 'function' ? getStockInfoButtonHtml(stk.symbol, stk.name) : ''}
          ${getFnoBadgeHtml(stk.symbol)}
          ${getCircuitBadgeHtml(stk)}
        </div>
      </td>
      <td class="py-2.5 px-3 text-slate-300 font-sans font-medium text-xs">${stk.name || stk.symbol}</td>
      <td class="py-2.5 px-3 text-right font-bold text-slate-100">${fmt.currency(stk.ltp)}</td>
      <td class="py-2.5 px-3 text-right font-semibold ${isPos ? 'text-emerald-400' : 'text-rose-400'}">
        ${chgSign}${fmt.currency(stk.change)}
      </td>
      <td class="py-2.5 px-3 text-right">
        <span class="px-2 py-0.5 rounded text-[11px] font-bold border ${chgClass}">
          ${chgSign}${Number(stk.changePercent || 0).toFixed(2)}%
        </span>
      </td>
      <td class="py-2.5 px-3 text-center text-[10px] text-slate-400">
        <span>${fmt.currency(stk.dayLow)}</span> - <span class="text-slate-200">${fmt.currency(stk.dayHigh)}</span>
      </td>
      <td class="py-2.5 px-3 text-right text-slate-300">${volStr}</td>
      <td class="py-2.5 px-3 text-right text-slate-400">${stk.mcap ? Number(stk.mcap).toLocaleString('en-IN') : '--'}</td>
    `;

    tbody.appendChild(tr);
  });

  const footerInfo = document.getElementById('ssm-footer-info');
  if (footerInfo && state.activeSectorModalData) {
    footerInfo.innerHTML = `Showing <strong>${stocks.length}</strong> of <strong>${state.activeSectorModalData.totalConstituents}</strong> stocks in <strong>${state.activeSectorModalData.name}</strong> • Click any stock symbol to view its interactive chart`;
  }

  lucide.createIcons();
}

function updateSectoralSortIcons() {
  const map = {
    rank: 'ssm-sort-rank',
    symbol: 'ssm-sort-sym',
    name: 'ssm-sort-name',
    ltp: 'ssm-sort-ltp',
    change: 'ssm-sort-chg',
    changePercent: 'ssm-sort-pct',
    volume: 'ssm-sort-vol',
    mcap: 'ssm-sort-mcap'
  };

  Object.keys(map).forEach(f => {
    const elIcon = document.getElementById(map[f]);
    if (!elIcon) return;
    if (f === state.sectoralModalSortField) {
      elIcon.textContent = state.sectoralModalSortAsc ? '▲' : '▼';
      elIcon.className = 'text-[10px] text-emerald-400 font-bold';
    } else {
      elIcon.textContent = '⇅';
      elIcon.className = 'text-[10px] text-slate-500';
    }
  });
}

function renderIndicesRibbon(indicesList = state.indicesData) {
  const container = document.getElementById('indices-ribbon-container');
  if (!container) return;
  container.innerHTML = '';

  const pinnedIds = state.analyticsPreferences?.pinnedIndexIds || [];
  
  // 1. Filter by Customize Preferences & Category Tabs
  const visibleIndices = (indicesList || []).filter(idx => {
    // If pinnedIndexIds are specified in Customize modal, respect it
    if (pinnedIds.length > 0 && !pinnedIds.includes(idx.id)) return false;
    // If category pill is selected
    if (state.activeIndicesCategory && state.activeIndicesCategory !== 'all') {
      return idx.category === state.activeIndicesCategory;
    }
    return true;
  });

  // Update summary badge
  const badgeSummary = document.getElementById('badge-indices-summary');
  if (badgeSummary) {
    badgeSummary.textContent = `${visibleIndices.length} Pinned Indices`;
  }

  if (visibleIndices.length === 0) {
    container.innerHTML = '<div class="text-xs text-slate-500 py-3 px-2">No indices match the current category or customize settings.</div>';
    return;
  }

  // 2. 1-Click Sorting
  visibleIndices.sort((a, b) => {
    let vA = a[state.indicesSortField];
    let vB = b[state.indicesSortField];
    if (state.indicesSortField === 'change') {
      vA = a.changePercent ?? 0;
      vB = b.changePercent ?? 0;
    }
    if (vA === undefined || vA === null) vA = 0;
    if (vB === undefined || vB === null) vB = 0;
    if (typeof vA === 'string') {
      return state.indicesSortAsc ? vA.localeCompare(vB) : vB.localeCompare(vA);
    }
    return state.indicesSortAsc ? (vA - vB) : (vB - vA);
  });

  // 3. Render Index Cards
  visibleIndices.forEach(idx => {
    const isPositive = (idx.changePercent || 0) >= 0;
    const bgPill = isPositive ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border-rose-500/20';

    // Build mini SVG sparkline
    let sparklineSvg = '';
    if (Array.isArray(idx.sparkline) && idx.sparkline.length >= 2) {
      const min = Math.min(...idx.sparkline);
      const max = Math.max(...idx.sparkline);
      const range = max - min || 1;
      const w = 56, h = 20;
      const pts = idx.sparkline.map((val, i) => {
        const x = (i / (idx.sparkline.length - 1)) * w;
        const y = h - ((val - min) / range) * (h - 4) - 2;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      }).join(' ');
      const strokeColor = isPositive ? '#10b981' : '#f43f5e';
      sparklineSvg = `<svg class="w-14 h-5 overflow-visible" viewBox="0 0 56 20"><polyline fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-linecap="round" points="${pts}" /></svg>`;
    }

    const card = document.createElement('div');
    card.className = 'flex-shrink-0 min-w-[175px] p-3 rounded-xl bg-dark-bg/60 border border-dark-border hover:border-slate-700 transition-all flex flex-col gap-2 cursor-pointer shadow-sm';
    card.title = `Click to view ${idx.name} chart`;
    card.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-bold text-slate-200 line-clamp-1">${idx.name}</span>
        <span class="px-1.5 py-0.2 text-[9px] font-mono font-semibold rounded border ${bgPill}">
          ${isPositive ? '+' : ''}${idx.changePercent}%
        </span>
      </div>
      <div class="flex items-end justify-between gap-2 font-mono">
        <div>
          <div class="text-sm font-bold text-white">₹${Number(idx.ltp || 0).toLocaleString('en-IN')}</div>
          <div class="text-[10px] text-slate-500">${idx.category || 'Index'}</div>
        </div>
        <div>${sparklineSvg}</div>
      </div>
    `;

    card.addEventListener('click', () => {
      openAnalyticsStockChart(idx.symbol.replace(/\.NS$/, ''), idx.name);
    });

    container.appendChild(card);
  });
}

function handleIndicesCategoryChange(category, btn) {
  state.activeIndicesCategory = category;
  document.querySelectorAll('.idx-cat-pill').forEach(p => {
    p.classList.remove('active', 'bg-blue-600', 'text-white');
    p.classList.add('bg-dark-bg', 'text-slate-400', 'border', 'border-dark-border');
  });
  if (btn) {
    btn.classList.add('active', 'bg-blue-600', 'text-white');
    btn.classList.remove('bg-dark-bg', 'text-slate-400', 'border', 'border-dark-border');
  }
  renderIndicesRibbon();
}

function handleIndicesSort(field) {
  if (state.indicesSortField === field) {
    state.indicesSortAsc = !state.indicesSortAsc;
  } else {
    state.indicesSortField = field;
    state.indicesSortAsc = (field === 'name');
  }

  document.querySelectorAll('.indices-sort-btn').forEach(btn => {
    btn.classList.remove('active', 'bg-blue-600', 'text-white');
    btn.classList.add('text-slate-400');
  });

  const activeBtn = document.getElementById(`btn-sort-idx-${field}`);
  if (activeBtn) {
    activeBtn.classList.add('active', 'bg-blue-600', 'text-white');
    activeBtn.classList.remove('text-slate-400');
    if (field === 'change') {
      activeBtn.textContent = state.indicesSortAsc ? 'Change ▴' : 'Change ▾';
    } else if (field === 'name') {
      activeBtn.textContent = state.indicesSortAsc ? 'A-Z ▴' : 'Z-A ▾';
    } else if (field === 'ltp') {
      activeBtn.textContent = state.indicesSortAsc ? 'Price ▴' : 'Price ▾';
    }
  }

  renderIndicesRibbon();
}

function renderSubSectorsGrid() {
  const container = document.getElementById('sub-sectors-grid');
  if (!container) return;
  container.innerHTML = '';

  const visibleSectorIds = state.analyticsPreferences?.visibleSectorIds || [];
  const filtered = (state.subSectors || []).filter(sub => {
    if (visibleSectorIds.length > 0 && !visibleSectorIds.includes(sub.id)) return false;
    if (state.activeSectorCategory && state.activeSectorCategory !== 'all') {
      return sub.category === state.activeSectorCategory;
    }
    return true;
  });

  // Update summary badge
  const badgeSummary = document.getElementById('badge-subsectors-summary');
  if (badgeSummary) {
    badgeSummary.textContent = `${filtered.length} Sub-Sectors Ranked`;
  }

  if (filtered.length === 0) {
    container.innerHTML = '<div class="col-span-full py-12 text-center text-slate-500 text-xs">No sub-sectors found for this category.</div>';
    return;
  }

  // 1-Click Sorting
  filtered.sort((a, b) => {
    let vA = a[state.subSectorSortField];
    let vB = b[state.subSectorSortField];
    if (vA === undefined || vA === null) vA = 0;
    if (vB === undefined || vB === null) vB = 0;
    if (typeof vA === 'string') {
      return state.subSectorSortAsc ? vA.localeCompare(vB) : vB.localeCompare(vA);
    }
    return state.subSectorSortAsc ? (vA - vB) : (vB - vA);
  });

  filtered.forEach(sub => {
    const card = document.createElement('div');
    
    // Thermal status color theme
    let thermalBadge = 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    let thermalBorder = 'hover:border-amber-500/40 shadow-amber-950/5';
    if (sub.thermalStatus === 'hot') {
      thermalBadge = 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      thermalBorder = 'hover:border-amber-500/50 shadow-amber-950/10';
    } else if (sub.thermalStatus === 'warm') {
      thermalBadge = 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
      thermalBorder = 'hover:border-emerald-500/50 shadow-emerald-950/10';
    } else if (sub.thermalStatus === 'cooling') {
      thermalBadge = 'bg-blue-500/15 text-blue-400 border-blue-500/30';
      thermalBorder = 'hover:border-blue-500/50 shadow-blue-950/10';
    } else {
      thermalBadge = 'bg-slate-700/40 text-slate-400 border-slate-600/30';
      thermalBorder = 'hover:border-slate-700';
    }

    card.className = `p-3.5 rounded-2xl bg-dark-bg/70 hover:bg-dark-bg/95 border border-dark-border ${thermalBorder} transition-all duration-200 flex flex-col justify-between gap-2.5 shadow-md cursor-pointer group`;
    card.title = `Click to inspect all constituent stocks of ${sub.name}`;

    // Top 3 Constituent ticker pills
    const topTickers = (sub.stocks || []).slice(0, 3).map(stk => `
      <span class="px-1.5 py-0.2 rounded bg-dark-card border border-dark-border text-[10px] font-mono text-slate-300">
        ${stk.symbol}
      </span>
    `).join('');

    card.innerHTML = `
      <!-- Row 1: Rank, Sub-Sector Title, Key Fundamentals & Thermal Badge -->
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-2 min-w-0">
          <div class="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold text-xs flex items-center justify-center shrink-0">
            #${sub.rank}
          </div>
          <div class="min-w-0">
            <h4 class="text-xs font-bold text-white group-hover:text-blue-400 transition-colors truncate font-sans">${sub.name}</h4>
            <div class="text-[10px] text-slate-400 truncate flex items-center gap-1.5 font-mono">
              <span>${(sub.stocks || []).length} stocks</span>
              <span>·</span>
              <span>P/E <strong class="text-slate-200">${sub.pe}</strong></span>
              <span>·</span>
              <span>ROCE <strong class="text-slate-200">${sub.roce}%</strong></span>
            </div>
          </div>
        </div>
        <span class="px-2 py-0.5 rounded text-[10px] font-bold border ${thermalBadge} shrink-0">
          ${sub.thermalLabel || 'Hot'}
        </span>
      </div>

      <!-- Row 2: % Growing Label, 20/50 SMA & Horizontal Progress Bar -->
      <div class="flex flex-col gap-1.5">
        <div class="flex items-center justify-between text-[10px] font-mono text-slate-400">
          <span class="text-emerald-400 font-semibold">${sub.pctGrowing}% Growing</span>
          <div class="flex items-center gap-1.5">
            <span class="${sub.breadth20Sma >= 70 ? 'text-blue-400' : 'text-slate-400'}">${sub.breadth20Sma || 80}% &gt; 20SMA</span>
            <span>·</span>
            <span class="${sub.breadth50Sma >= 70 ? 'text-emerald-400' : 'text-slate-400'}">${sub.breadth50Sma || 90}% &gt; 50SMA</span>
          </div>
        </div>
        <div class="h-1.5 w-full bg-dark-card rounded-full overflow-hidden border border-dark-border/40 shadow-inner">
          <div class="h-full bg-gradient-to-r from-blue-500 to-emerald-400 rounded-full transition-all duration-300" style="width: ${sub.pctGrowing}%"></div>
        </div>
      </div>

      <!-- Row 3: Top 3 Ticker Pills & Inspect Action -->
      <div class="flex items-center justify-between text-[10px] text-slate-400 pt-1.5 border-t border-dark-border/40 font-mono">
        <div class="flex items-center gap-1 truncate max-w-[70%]">
          ${topTickers}
        </div>
        <div class="text-slate-400 group-hover:text-blue-400 flex items-center gap-0.5 transition-colors font-sans font-medium">
          <span>Inspect</span>
          <i data-lucide="chevron-right" class="w-3 h-3"></i>
        </div>
      </div>
    `;

    card.addEventListener('click', () => {
      openSectorDrilldownModal(sub.id);
    });

    container.appendChild(card);
  });

  lucide.createIcons();
}

function handleSubSectorSort(field) {
  if (state.subSectorSortField === field) {
    state.subSectorSortAsc = !state.subSectorSortAsc;
  } else {
    state.subSectorSortField = field;
    state.subSectorSortAsc = (field === 'rank' || field === 'pe'); // Rank & PE default ascending, rest descending
  }

  // Update button active styling
  document.querySelectorAll('.subsector-sort-btn').forEach(btn => {
    btn.classList.remove('active', 'bg-blue-600', 'text-white');
    btn.classList.add('text-slate-400');
  });
  const activeBtn = document.getElementById(`btn-sort-${field}`);
  if (activeBtn) {
    activeBtn.classList.add('active', 'bg-blue-600', 'text-white');
    activeBtn.classList.remove('text-slate-400');
    const labelMap = { rank: 'Rank', pctGrowing: '% Growing', pe: 'P/E', roce: 'ROCE', breadth50Sma: '50 SMA' };
    const arrow = state.subSectorSortAsc ? '▴' : '▾';
    activeBtn.textContent = `${labelMap[field] || field} ${arrow}`;
  }

  renderSubSectorsGrid();
}

function openSectorDrilldownModal(sectorId) {
  const sub = (state.subSectors || []).find(s => s.id === sectorId);
  if (!sub) return;

  state.activeSubSectorId = sectorId;

  const modal = document.getElementById('sector-drilldown-modal');
  const elRank = document.getElementById('modal-sector-rank');
  const elName = document.getElementById('modal-sector-name');
  const elPe = document.getElementById('modal-sector-pe');
  const elRoce = document.getElementById('modal-sector-roce');
  const elThermal = document.getElementById('modal-sector-thermal');
  const tbody = document.getElementById('modal-sector-tbody');

  if (elRank) elRank.textContent = `#${sub.rank}`;
  if (elName) elName.textContent = sub.name;
  if (elPe) elPe.textContent = `P/E: ${sub.pe}`;
  if (elRoce) elRoce.textContent = `ROCE: ${sub.roce}%`;
  if (elThermal) {
    elThermal.textContent = sub.thermalLabel || 'Hot';
    elThermal.className = `px-2 py-0.2 rounded text-[10px] font-bold border ${
      sub.thermalStatus === 'hot' ? 'bg-amber-500/10 text-amber-400 border-amber-500/20' :
      sub.thermalStatus === 'warm' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' :
      'bg-blue-500/10 text-blue-400 border-blue-500/20'
    }`;
  }

  if (tbody) {
    tbody.innerHTML = '';
    const stocks = [...(sub.stocks || [])];

    // Sort constituent stocks
    stocks.sort((a, b) => {
      let vA = a[state.constituentSortField];
      let vB = b[state.constituentSortField];
      if (typeof vA === 'boolean') vA = vA ? 1 : 0;
      if (typeof vB === 'boolean') vB = vB ? 1 : 0;
      if (vA === undefined || vA === null) vA = 0;
      if (vB === undefined || vB === null) vB = 0;
      if (typeof vA === 'string') {
        return state.constituentSortAsc ? vA.localeCompare(vB) : vB.localeCompare(vA);
      }
      return state.constituentSortAsc ? (vA - vB) : (vB - vA);
    });

    stocks.forEach(stk => {
      const tr = document.createElement('tr');
      tr.className = 'hover:bg-dark-accent/40 transition-colors group cursor-pointer';

      const renderYesNoBadge = (val) => {
        if (val === true) {
          return '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/20">YES</span>';
        }
        return '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/20">NO</span>';
      };

      const opmQoQFormatted = stk.opmQoQ !== undefined ? `${stk.opmQoQ}%` : '--';
      const opmYoYFormatted = stk.opmYoY !== undefined ? `${stk.opmYoY}%` : '--';

      tr.innerHTML = `
        <td class="py-3 px-3 font-bold text-white whitespace-nowrap">
          <div class="flex items-center gap-1.5">
            <span onclick="openStockChartModal('${stk.symbol}', '${(stk.name || stk.symbol).replace(/'/g, "\\'")}', (state.subSectors.find(s => s.id === state.activeSubSectorId)?.stocks) || [])" class="cursor-pointer text-blue-400 hover:text-emerald-400 font-mono tracking-tight transition-colors">${stk.symbol}</span>
            ${typeof getStockInfoButtonHtml === 'function' ? getStockInfoButtonHtml(stk.symbol, stk.name) : ''}
            ${getFnoBadgeHtml(stk.symbol)}
            ${getCircuitBadgeHtml(stk)}
          </div>
        </td>
        <td class="py-3 px-3 font-sans text-slate-300 whitespace-nowrap">${stk.name || stk.symbol}</td>
        <td class="py-3 px-2 text-right whitespace-nowrap font-mono">₹${Number(stk.mcap || 0).toLocaleString('en-IN')}</td>
        <td class="py-3 px-2 text-right text-slate-400 whitespace-nowrap font-mono">${stk.pe || '--'}</td>
        <td class="py-3 px-2 text-center whitespace-nowrap">${renderYesNoBadge(stk.salesIncQoQ)}</td>
        <td class="py-3 px-2 text-center whitespace-nowrap">${renderYesNoBadge(stk.salesIncYoY)}</td>
        <td class="py-3 px-2 text-center whitespace-nowrap">${renderYesNoBadge(stk.epsIncQoQ)}</td>
        <td class="py-3 px-2 text-center whitespace-nowrap">${renderYesNoBadge(stk.epsIncYoY)}</td>
        <td class="py-3 px-2 text-right font-bold text-slate-200 whitespace-nowrap font-mono">${opmQoQFormatted}</td>
        <td class="py-3 px-2 text-right font-bold text-slate-200 whitespace-nowrap font-mono">${opmYoYFormatted}</td>
      `;

      tbody.appendChild(tr);
    });
    lucide.createIcons();
  }

  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function handleConstituentSort(field) {
  if (state.constituentSortField === field) {
    state.constituentSortAsc = !state.constituentSortAsc;
  } else {
    state.constituentSortField = field;
    state.constituentSortAsc = (field === 'symbol' || field === 'name' || field === 'pe');
  }

  // Update header sort icons
  const iconMap = {
    symbol: 'sort-sym-icon',
    name: 'sort-name-icon',
    mcap: 'sort-mcap-icon',
    pe: 'sort-pe-icon',
    salesIncQoQ: 'sort-sqoq-icon',
    salesIncYoY: 'sort-syoy-icon',
    epsIncQoQ: 'sort-eqoq-icon',
    epsIncYoY: 'sort-eyoy-icon',
    opmQoQ: 'sort-oqoq-icon',
    opmYoY: 'sort-oyoy-icon'
  };

  Object.entries(iconMap).forEach(([f, id]) => {
    const el = document.getElementById(id);
    if (el) {
      if (f === field) {
        el.textContent = state.constituentSortAsc ? '▲' : '▼';
        el.className = 'text-[10px] text-blue-400 font-bold';
      } else {
        el.textContent = '⇅';
        el.className = 'text-[10px] text-slate-500';
      }
    }
  });

  if (state.activeSubSectorId) {
    openSectorDrilldownModal(state.activeSubSectorId);
  }
}

function closeSectorDrilldownModal() {
  const modal = document.getElementById('sector-drilldown-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

// -------------------------------------------------------------
// Native Lightweight Charts Engine (Price + Bottom Volume Overlay & RSI Sub-Pane)
// -------------------------------------------------------------

const CHART_THEME_CONFIGS = {
  'dark': {
    name: 'Dark',
    bg: '#0b0f19',
    text: '#94a3b8',
    grid: 'rgba(255, 255, 255, 0.04)',
    border: '#1f293d',
    candleUp: '#10b981',
    candleDown: '#ef4444'
  },
  'light': {
    name: 'Light',
    bg: '#ffffff',
    text: '#334155',
    grid: 'rgba(0, 0, 0, 0.05)',
    border: '#e2e8f0',
    candleUp: '#16a34a',
    candleDown: '#dc2626'
  },
  'tv-dark': {
    name: 'TradingView Dark',
    bg: '#131722',
    text: '#d1d4dc',
    grid: 'rgba(42, 46, 57, 0.6)',
    border: '#2a2e39',
    candleUp: '#089981',
    candleDown: '#f23645'
  },
  'midnight': {
    name: 'Midnight',
    bg: '#000000',
    text: '#a3a3a3',
    grid: 'rgba(255, 255, 255, 0.05)',
    border: '#262626',
    candleUp: '#00e676',
    candleDown: '#ff1744'
  },
  'paper': {
    name: 'Paper',
    bg: '#fbf7ee',
    text: '#44403c',
    grid: 'rgba(120, 113, 108, 0.08)',
    border: '#e7e0d3',
    candleUp: '#059669',
    candleDown: '#b91c1c'
  },
  'high-contrast': {
    name: 'High Contrast',
    bg: '#000000',
    text: '#ffffff',
    grid: 'rgba(255, 255, 255, 0.15)',
    border: '#525252',
    candleUp: '#00ff66',
    candleDown: '#ff0055'
  }
};

function getThemeConfig(themeKey) {
  if (themeKey === 'custom') {
    return {
      name: 'Custom',
      bg: state.customThemeColors?.bg || '#0b0f19',
      text: state.customThemeColors?.text || '#94a3b8',
      grid: state.customThemeColors?.grid || 'rgba(255, 255, 255, 0.04)',
      border: state.customThemeColors?.border || '#1f293d',
      candleUp: state.customThemeColors?.candleUp || '#10b981',
      candleDown: state.customThemeColors?.candleDown || '#ef4444'
    };
  }
  return CHART_THEME_CONFIGS[themeKey] || CHART_THEME_CONFIGS['dark'];
}

function applyChartTheme(themeName) {
  themeName = themeName || state.chartTheme || 'dark';
  state.chartTheme = themeName;
  localStorage.setItem('chart_theme', themeName);

  const cfg = getThemeConfig(themeName);

  const selectChartTheme = document.getElementById('select-chart-theme');
  if (selectChartTheme && selectChartTheme.value !== themeName) {
    selectChartTheme.value = themeName;
  }
  const modalSelectTheme = document.getElementById('modal-select-chart-theme');
  if (modalSelectTheme && modalSelectTheme.value !== themeName) {
    modalSelectTheme.value = themeName;
  }

  const customPalette = document.getElementById('custom-theme-palette');
  if (customPalette) {
    if (themeName === 'custom') {
      customPalette.classList.remove('hidden');
      customPalette.classList.add('grid');
    } else {
      customPalette.classList.add('hidden');
      customPalette.classList.remove('grid');
    }
  }

  const chartMainContainer = document.getElementById('chart-main-container');
  if (chartMainContainer) chartMainContainer.style.backgroundColor = cfg.bg;
  const tvRsiContainer = document.getElementById('tv_rsi_container');
  if (tvRsiContainer) tvRsiContainer.style.backgroundColor = cfg.bg;

  const themeOpts = {
    layout: {
      background: { color: cfg.bg },
      textColor: cfg.text
    },
    grid: {
      vertLines: { color: cfg.grid },
      horzLines: { color: cfg.grid }
    },
    rightPriceScale: {
      borderColor: cfg.border
    },
    timeScale: {
      borderColor: cfg.border
    }
  };

  if (state.charts?.main) {
    state.charts.main.applyOptions(themeOpts);
  }
  if (state.charts?.rsi) {
    state.charts.rsi.applyOptions(themeOpts);
  }

  if (state.charts?.series?.candles) {
    state.charts.series.candles.applyOptions({
      upColor: cfg.candleUp,
      downColor: cfg.candleDown,
      wickUpColor: cfg.candleUp,
      wickDownColor: cfg.candleDown
    });
  }
}

function handleChartThemeChange(themeName) {
  applyChartTheme(themeName);
  saveIndicatorPreferences();
  const themeLabel = getThemeConfig(themeName).name || themeName;
  showToast(`Chart theme set to ${themeLabel}`, 'info');
}

function handleModalThemeChange(themeName) {
  applyChartTheme(themeName);
  saveIndicatorPreferences();
}

function handleCustomColorChange() {
  const bg = document.getElementById('picker-custom-bg')?.value || '#0b0f19';
  const text = document.getElementById('picker-custom-text')?.value || '#94a3b8';
  const grid = document.getElementById('picker-custom-grid')?.value || '#1f293d';
  const border = document.getElementById('picker-custom-border')?.value || '#1f293d';
  const candleUp = document.getElementById('picker-custom-up')?.value || '#10b981';
  const candleDown = document.getElementById('picker-custom-down')?.value || '#ef4444';

  state.customThemeColors = { bg, text, grid, border, candleUp, candleDown };

  if (state.chartTheme === 'custom') {
    applyChartTheme('custom');
  }
  saveIndicatorPreferences();
}

function applyLineWidths(widths) {
  if (widths) {
    state.lineWidths = { ...state.lineWidths, ...widths };
  }

  const w = state.lineWidths;
  const widthSelectMap = {
    ema10: 'setting-width-ema10',
    ema20: 'setting-width-ema20',
    ema50: 'setting-width-ema50',
    ema150: 'setting-width-ema150',
    ema200: 'setting-width-ema200',
    vwap: 'setting-width-vwap',
    darvasTop: 'setting-width-darvas-top',
    darvasBottom: 'setting-width-darvas-bottom',
    volAvg: 'setting-width-vol-avg',
    rsi: 'setting-width-rsi',
    rsiSma: 'setting-width-rsi-sma',
    avwap: 'setting-width-avwap',
    pivots: 'setting-width-pivots',
    crosshair: 'setting-width-crosshair',
    closeLine: 'setting-width-close-line',
    volIntelMa: 'setting-width-vol-avg'
  };

  Object.entries(widthSelectMap).forEach(([key, elementId]) => {
    const elSel = document.getElementById(elementId);
    if (elSel && w[key] !== undefined) {
      elSel.value = String(w[key]);
    }
  });

  if (state.charts?.series) {
    const s = state.charts.series;
    if (s.candles) {
      s.candles.applyOptions({
        priceLineVisible: true,
        priceLineColor: state.colors.closeLine || '#10b981',
        priceLineWidth: Number(w.closeLine || 1),
        priceLineStyle: 2,
        lastValueVisible: true
      });
    }
    if (s.ema10) s.ema10.applyOptions({ lineWidth: Number(w.ema10 || 1.5) });
    if (s.ema20) s.ema20.applyOptions({ lineWidth: Number(w.ema20 || 1.5) });
    if (s.ema50) s.ema50.applyOptions({ lineWidth: Number(w.ema50 || 1.5) });
    if (s.ema150) s.ema150.applyOptions({ lineWidth: Number(w.ema150 || 2) });
    if (s.ema200) s.ema200.applyOptions({ lineWidth: Number(w.ema200 || 2) });
    if (s.vwap) s.vwap.applyOptions({ lineWidth: Number(w.vwap || 1.8) });
    if (s.darvasTop) s.darvasTop.applyOptions({ lineWidth: Number(w.darvasTop || 2.5) });
    if (s.darvasBottom) s.darvasBottom.applyOptions({ lineWidth: Number(w.darvasBottom || 2.5) });
    if (s.volAvg) s.volAvg.applyOptions({ lineWidth: Number(w.volAvg || 1.5) });
    if (s.rsi) s.rsi.applyOptions({ lineWidth: Number(w.rsi || 2) });
    if (s.rsiSma) s.rsiSma.applyOptions({ lineWidth: Number(w.rsiSma || 1.5) });
    if (s.volIntelMa) s.volIntelMa.applyOptions({ lineWidth: Number(w.volIntelMa || w.volAvg || 1.5) });
  }

  const crosshairOpts = {
    crosshair: {
      vertLine: {
        color: state.colors.crosshair || '#3b82f6',
        width: Number(w.crosshair || 1),
        style: 2
      },
      horzLine: {
        color: state.colors.crosshair || '#3b82f6',
        width: Number(w.crosshair || 1),
        style: 2
      }
    }
  };
  if (state.charts?.main) state.charts.main.applyOptions(crosshairOpts);
  if (state.charts?.rsi) state.charts.rsi.applyOptions(crosshairOpts);

  if (state.activeDrawingSeries?.avwaps && state.activeDrawingSeries.avwaps.length > 0) {
    state.activeDrawingSeries.avwaps.forEach(av => {
      try { av.applyOptions({ lineWidth: Number(w.avwap || 2) }); } catch(e) {}
    });
  }

  updatePivotLines();
}

function updateLineStyle(indicatorKey) {
  const colorMap = {
    ema10: ['setting-color-ema10', 'color-ema10'],
    ema20: ['setting-color-ema20', 'color-ema20'],
    ema50: ['setting-color-ema50', 'color-ema50'],
    ema150: ['setting-color-ema150', 'color-ema150'],
    ema200: ['setting-color-ema200', 'color-ema200'],
    vwap: ['setting-color-vwap', 'color-vwap'],
    darvasTop: ['setting-color-darvas-top', 'color-darvas-top'],
    darvasBottom: ['setting-color-darvas-bottom', 'color-darvas-bottom'],
    volAvg: ['setting-color-vol-avg', 'color-vol-avg'],
    rsi: ['setting-color-rsi', 'color-rsi'],
    rsiSma: ['setting-color-rsi-sma', 'color-rsi-sma'],
    avwap: ['setting-color-avwap', 'color-avwap'],
    crosshair: ['setting-color-crosshair', null],
    closeLine: ['setting-color-close-line', null],
    viBs: ['setting-color-vi-bs', null],
    viPp: ['setting-color-vi-pp', null],
    viPv: ['setting-color-vi-pv', null],
    viDv: ['setting-color-vi-dv', null],
    viSup: ['setting-color-vi-sup', null],
    viSdn: ['setting-color-vi-sdn', null],
    volIntelMa: ['setting-color-vi-volma', null]
  };

  const widthMap = {
    ema10: 'setting-width-ema10',
    ema20: 'setting-width-ema20',
    ema50: 'setting-width-ema50',
    ema150: 'setting-width-ema150',
    ema200: 'setting-width-ema200',
    vwap: 'setting-width-vwap',
    darvasTop: 'setting-width-darvas-top',
    darvasBottom: 'setting-width-darvas-bottom',
    volAvg: 'setting-width-vol-avg',
    rsi: 'setting-width-rsi',
    rsiSma: 'setting-width-rsi-sma',
    avwap: 'setting-width-avwap',
    pivots: 'setting-width-pivots',
    crosshair: 'setting-width-crosshair',
    closeLine: 'setting-width-close-line',
    volIntelMa: 'setting-width-vi-volma'
  };

  if (colorMap[indicatorKey]) {
    const [modalColId, barColId] = colorMap[indicatorKey];
    const modalCol = document.getElementById(modalColId);
    const barCol = barColId ? document.getElementById(barColId) : null;
    let chosenColor = null;

    if (modalCol && document.activeElement === modalCol) {
      chosenColor = modalCol.value;
      if (barCol) barCol.value = chosenColor;
    } else if (barCol && document.activeElement === barCol) {
      chosenColor = barCol.value;
      if (modalCol) modalCol.value = chosenColor;
    } else if (modalCol) {
      chosenColor = modalCol.value;
    } else if (barCol) {
      chosenColor = barCol.value;
    }

    if (chosenColor) {
      state.colors[indicatorKey] = chosenColor;
    }
  }

  if (widthMap[indicatorKey]) {
    const widthEl = document.getElementById(widthMap[indicatorKey]);
    if (widthEl) {
      state.lineWidths[indicatorKey] = Number(widthEl.value);
    }
  }

  const s = state.charts?.series;
  if (s) {
    const opts = {};
    if (state.colors[indicatorKey]) opts.color = state.colors[indicatorKey];
    if (state.lineWidths[indicatorKey]) opts.lineWidth = Number(state.lineWidths[indicatorKey]);

    if (indicatorKey === 'ema10' && s.ema10) s.ema10.applyOptions(opts);
    if (indicatorKey === 'ema20' && s.ema20) s.ema20.applyOptions(opts);
    if (indicatorKey === 'ema50' && s.ema50) s.ema50.applyOptions(opts);
    if (indicatorKey === 'ema150' && s.ema150) s.ema150.applyOptions(opts);
    if (indicatorKey === 'ema200' && s.ema200) s.ema200.applyOptions(opts);
    if (indicatorKey === 'vwap' && s.vwap) s.vwap.applyOptions(opts);
    if (indicatorKey === 'darvasTop' && s.darvasTop) s.darvasTop.applyOptions(opts);
    if (indicatorKey === 'darvasBottom' && s.darvasBottom) s.darvasBottom.applyOptions(opts);
    if (indicatorKey === 'volAvg' && s.volAvg) s.volAvg.applyOptions(opts);
    if (indicatorKey === 'rsi' && s.rsi) s.rsi.applyOptions(opts);
    if (indicatorKey === 'rsiSma' && s.rsiSma) s.rsiSma.applyOptions(opts);
    if (indicatorKey === 'volIntelMa' && s.volIntelMa) s.volIntelMa.applyOptions(opts);
    if (indicatorKey === 'closeLine' && s.candles) {
      s.candles.applyOptions({
        priceLineVisible: true,
        priceLineColor: state.colors.closeLine || '#10b981',
        priceLineWidth: Number(state.lineWidths.closeLine || 1),
        priceLineStyle: 2,
        lastValueVisible: true
      });
    }
  }

  if (['viBs', 'viPp', 'viPv', 'viDv', 'viSup', 'viSdn', 'volIntelMa'].includes(indicatorKey)) {
    renderVolumeIntelligence();
  }

  if (indicatorKey === 'crosshair') {
    const crosshairOpts = {
      crosshair: {
        vertLine: {
          color: state.colors.crosshair || '#3b82f6',
          width: Number(state.lineWidths.crosshair || 1),
          style: 2
        },
        horzLine: {
          color: state.colors.crosshair || '#3b82f6',
          width: Number(state.lineWidths.crosshair || 1),
          style: 2
        }
      }
    };
    if (state.charts?.main) state.charts.main.applyOptions(crosshairOpts);
    if (state.charts?.rsi) state.charts.rsi.applyOptions(crosshairOpts);
  }

  if (indicatorKey === 'avwap') {
    renderPersistedDrawings();
  } else if (indicatorKey === 'pivots') {
    updatePivotLines();
  }

  saveIndicatorPreferences();
}

/**
 * Volume Intelligence Indicator Mathematical Engine
 */
function calculateVolumeIntelligence(candles, options = {}, customColors = {}) {
  if (!candles || !Array.isArray(candles) || candles.length === 0) {
    return { histogram: [], volMaSeries: [], markers: [], paintedCandles: [], stats: {} };
  }

  const volMaPeriod = parseInt(options.volMaPeriod, 10) || 50;
  const ppLookback = parseInt(options.ppLookback, 10) || 10;
  const bsMult = parseFloat(options.bsMult) || 3.0;
  const dryThresh = parseFloat(options.dryThresh) || 0.20;
  const paintBars = Boolean(options.paintBars);

  const colors = {
    viBs: customColors.viBs || '#a855f7',
    viPp: customColors.viPp || '#0ea5e9',
    viPv: customColors.viPv || '#06b6d4',
    viDv: customColors.viDv || '#f59e0b',
    viSup: customColors.viSup || '#10b981',
    viSdn: customColors.viSdn || '#ef4444',
    viNup: customColors.viNup || '#34d399',
    viNdn: customColors.viNdn || '#f87171'
  };

  const n = candles.length;
  const volValues = candles.map(c => Number(c.volume || 0));

  // Calculate Volume MA (SMA)
  const volMa = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += volValues[i];
    if (i >= volMaPeriod) {
      sum -= volValues[i - volMaPeriod];
      volMa.push(sum / volMaPeriod);
    } else {
      volMa.push(sum / (i + 1));
    }
  }

  const histogram = [];
  const volMaSeries = [];
  const markers = [];
  const paintedCandles = [];
  const barSignals = [];

  let ppCount = 0;
  let bsCount = 0;

  for (let i = 0; i < n; i++) {
    const c = candles[i];
    const prevC = i > 0 ? candles[i - 1] : c;
    const vol = volValues[i];
    const ma = volMa[i] || 1;
    const isUp = i > 0 ? c.close > prevC.close : c.close >= c.open;
    const isDown = i > 0 ? c.close < prevC.close : c.close < c.open;
    const range = c.high - c.low;
    const clv = range > 0 ? (c.close - c.low) / range : 0.5;
    const pctChg = (i > 0 && prevC.close > 0) ? ((c.close - prevC.close) / prevC.close) * 100 : 0;
    const rvol = ma > 0 ? (vol / ma) : 1.0;

    const signals = [];

    // 1. Dry Volume (DV): Volume <= dryThresh * VolMA
    const isDry = i >= 5 && vol <= (dryThresh * ma);
    if (isDry) signals.push('DV');

    // 2. Bull Snort (BS): Volume >= bsMult * VolMA && Close in upper 35% of bar range && Up bar
    const isBullSnort = i >= 5 && (vol >= bsMult * ma) && (clv >= 0.65) && isUp;
    if (isBullSnort) {
      signals.push('BS');
      bsCount++;
    }

    // 3. Pocket Pivot (PP): Up bar with Volume > max qualifying Down bar volume in lookback
    let isPocketPivot = false;
    if (i >= 5 && isUp) {
      const startIdx = Math.max(0, i - ppLookback);
      let maxDownVol = 0;
      let hasDownBar = false;
      for (let k = startIdx; k < i; k++) {
        const kPrev = k > 0 ? candles[k - 1] : candles[k];
        const kIsDown = k > 0 ? (candles[k].close < kPrev.close) : (candles[k].close < candles[k].open);
        if (kIsDown) {
          hasDownBar = true;
          if (volValues[k] > maxDownVol) maxDownVol = volValues[k];
        }
      }
      if (hasDownBar && vol > maxDownVol) {
        isPocketPivot = true;
        signals.push('PP');
        ppCount++;
      }
    }

    // 4. Highest Volume Events (HV)
    let isHVE = false;
    let isHVY = false;
    let isHVQ = false;
    if (i >= 10) {
      const allPrevMax = Math.max(...volValues.slice(0, i));
      if (vol >= allPrevMax) {
        isHVE = true;
        signals.push('HVE');
      }
      if (i >= 20) {
        const yStart = Math.max(0, i - 251);
        const yMax = Math.max(...volValues.slice(yStart, i));
        if (vol >= yMax) {
          isHVY = true;
          signals.push('HVY');
        }
      }
      const qStart = Math.max(0, i - 62);
      const qMax = Math.max(...volValues.slice(qStart, i));
      if (vol >= qMax) {
        isHVQ = true;
        signals.push('HVQ');
      }
    }

    // 5. Lowest Volume Events (LV)
    if (i >= 10) {
      const qStart = Math.max(0, i - 62);
      const qMin = Math.min(...volValues.slice(qStart, i));
      if (vol <= qMin) signals.push('LVQ');
      if (i >= 20) {
        const yStart = Math.max(0, i - 251);
        const yMin = Math.min(...volValues.slice(yStart, i));
        if (vol <= yMin) signals.push('LVY');
      }
    }

    // 6. Power Volume (PV): Volume >= 2.5x VolMA (or >500k) & |pctChg| >= 5%
    const isPowerVol = (vol >= 2.5 * ma || vol >= 500000) && Math.abs(pctChg) >= 5.0;
    if (isPowerVol) signals.push('PV');

    // Hierarchy Priority: Bull Snort > Pocket Pivot > Power Volume > HVE/HVY > Dry Volume > Strong Up > Strong Down > Normal Up > Normal Down
    let barColor = colors.viNup;
    if (isBullSnort) {
      barColor = colors.viBs;
    } else if (isPocketPivot) {
      barColor = colors.viPp;
    } else if (isPowerVol) {
      barColor = colors.viPv;
    } else if (isHVE || isHVY) {
      barColor = '#d946ef';
    } else if (isDry) {
      barColor = colors.viDv;
    } else if (isUp && vol > ma) {
      barColor = colors.viSup;
    } else if (isDown && vol > ma) {
      barColor = colors.viSdn;
    } else if (isUp) {
      barColor = colors.viNup;
    } else if (isDown) {
      barColor = colors.viNdn;
    } else {
      barColor = '#64748b';
    }

    histogram.push({
      time: c.time,
      value: vol,
      color: barColor
    });

    volMaSeries.push({
      time: c.time,
      value: Number(ma.toFixed(0))
    });

    // Markers on Vol Intel Chart (Omitted PP/BS text markers per user preference; color coding on bars is used)

    // Paint Bars formatting
    paintedCandles.push({
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      ...(paintBars ? {
        color: barColor,
        borderColor: barColor,
        wickColor: barColor
      } : {})
    });

    barSignals.push({
      time: c.time,
      rvol: Number(rvol.toFixed(2)),
      vol,
      ma: Number(ma.toFixed(0)),
      signals,
      isBullSnort,
      isPocketPivot,
      isDry,
      isPowerVol,
      barColor
    });
  }

  // Calculate latest U/D Volume Ratio over past 20 bars
  const udLookback = Math.min(20, n);
  let sumUp = 0;
  let sumDown = 0;
  for (let i = n - udLookback; i < n; i++) {
    if (i < 0) continue;
    const c = candles[i];
    const prevC = i > 0 ? candles[i - 1] : c;
    const isUp = i > 0 ? c.close > prevC.close : c.close >= c.open;
    const isDown = i > 0 ? c.close < prevC.close : c.close < c.open;
    if (isUp) sumUp += volValues[i];
    if (isDown) sumDown += volValues[i];
  }
  const udRatio = sumDown > 0 ? Number((sumUp / sumDown).toFixed(2)) : (sumUp > 0 ? 9.99 : 1.0);
  const udStatus = udRatio > 1.2 ? 'Bullish' : (udRatio < 0.8 ? 'Bearish' : 'Neutral');

  const latestSignal = barSignals[barSignals.length - 1] || {};

  return {
    histogram,
    volMaSeries,
    markers,
    paintedCandles,
    barSignals,
    stats: {
      ppCount,
      bsCount,
      latestRVol: latestSignal.rvol || 1.0,
      latestUD: udRatio,
      udStatus,
      signals: latestSignal.signals || []
    }
  };
}

function renderVolumeIntelligence() {
  if (!state.currentStockData?.candles) return;
  const candles = state.currentStockData.candles;
  const mode = state.volOverlayMode || 'volintel';

  if (mode === 'off') {
    if (state.charts?.series?.volume) {
      state.charts.series.volume.applyOptions({ visible: false });
    }
    if (state.charts?.series?.volAvg) {
      state.charts.series.volAvg.applyOptions({ visible: false });
    }
    if (state.charts?.series?.candles) {
      state.charts.series.candles.setData(candles);
    }
    updateDefaultVolumeBadges();
    updateEarningsVolumeMarkers();
    return;
  }

  if (mode === 'simple') {
    if (state.charts?.series?.volume) {
      state.charts.series.volume.applyOptions({
        visible: true,
        color: '#26a69a'
      });
      if (state.currentStockData.volumeSeries) {
        state.charts.series.volume.setData(state.currentStockData.volumeSeries);
      }
    }
    if (state.charts?.series?.volAvg) {
      state.charts.series.volAvg.applyOptions({
        visible: Boolean(state.toggles.volAvg !== false),
        color: state.colors.volAvg || '#fbbf24',
        lineWidth: Number(state.lineWidths?.volAvg || 1.5)
      });
      if (state.currentStockData.volAvg9) {
        state.charts.series.volAvg.setData(state.currentStockData.volAvg9);
      }
    }
    if (state.charts?.series?.candles) {
      state.charts.series.candles.setData(candles);
    }
    updateDefaultVolumeBadges();
    updateEarningsVolumeMarkers();
    return;
  }

  // mode === 'volintel' (Default primary volume indicator overlay)
  const viData = calculateVolumeIntelligence(candles, state.volIntelSettings, state.colors);
  state.currentStockData.volIntel = viData;

  if (state.charts?.series?.volume && viData.histogram) {
    state.charts.series.volume.applyOptions({ visible: true });
    state.charts.series.volume.setData(viData.histogram);
  }

  const showVolMa = state.volIntelSettings?.showVolMa !== false;
  if (state.charts?.series?.volAvg) {
    if (showVolMa && viData.volMaSeries) {
      state.charts.series.volAvg.applyOptions({
        visible: true,
        color: state.colors.volIntelMa || state.colors.volAvg || '#fbbf24',
        lineWidth: Number(state.lineWidths?.volAvg || 1.5)
      });
      state.charts.series.volAvg.setData(viData.volMaSeries);
    } else {
      state.charts.series.volAvg.applyOptions({ visible: false });
      state.charts.series.volAvg.setData([]);
    }
  }

  // Paint Bars on Main Candlesticks when toggled on
  if (state.charts?.series?.candles) {
    if (state.volIntelSettings?.paintBars && viData.paintedCandles) {
      state.charts.series.candles.setData(viData.paintedCandles);
    } else {
      state.charts.series.candles.setData(candles);
    }
  }

  updateDefaultVolumeBadges();
  updateEarningsVolumeMarkers();
}

function setVolumeOverlayMode(mode) {
  if (!['off', 'simple', 'volintel'].includes(mode)) mode = 'volintel';
  state.volOverlayMode = mode;
  state.toggles.volIntel = (mode === 'volintel');
  state.toggles.volume = (mode === 'simple');

  const radios = document.querySelectorAll('input[name="setting-vol-mode"], input[name="vol-overlay-mode"]');
  radios.forEach(r => {
    r.checked = (r.value === mode);
  });

  const sel = document.getElementById('select-vol-mode');
  if (sel) sel.value = mode;

  renderVolumeIntelligence();
  saveIndicatorPreferences();
}
window.setVolumeOverlayMode = setVolumeOverlayMode;

function updateVolIntelSetting(key, val) {
  if (!state.volIntelSettings) {
    state.volIntelSettings = { showVolMa: true, volMaPeriod: 50, ppLookback: 10, bsMult: 3.0, dryThresh: 0.20, paintBars: false };
  }
  state.volIntelSettings[key] = (key === 'paintBars' || key === 'showVolMa') ? Boolean(val) : (typeof val === 'string' && !isNaN(val) ? Number(val) : val);
  saveIndicatorPreferences();

  if (state.currentStockData?.candles) {
    renderVolumeIntelligence();
  }
}
window.updateVolIntelSetting = updateVolIntelSetting;

function updateSimpleVolSetting(type, checked) {
  if (type === 'vol' || type === 'volume') {
    state.toggles.volume = Boolean(checked);
    if (state.volOverlayMode === 'simple') {
      if (state.charts?.series?.volume) {
        state.charts.series.volume.applyOptions({ visible: Boolean(checked) });
      }
    }
  } else if (type === 'volAvg') {
    state.toggles.volAvg = Boolean(checked);
    if (state.charts?.series?.volAvg) {
      state.charts.series.volAvg.applyOptions({ visible: Boolean(checked) });
    }
  }
  saveIndicatorPreferences();
}
window.updateSimpleVolSetting = updateSimpleVolSetting;

function openLineSettingsModal() {
  const modal = document.getElementById('line-settings-modal');
  if (!modal) return;

  // Sync Volume Overlay Mode Radio Buttons
  const volMode = state.volOverlayMode || (state.toggles.volIntel ? 'volintel' : (state.toggles.volume ? 'simple' : 'off'));
  const radios = document.querySelectorAll('input[name="setting-vol-mode"], input[name="vol-overlay-mode"]');
  radios.forEach(r => {
    r.checked = (r.value === volMode);
  });

  const colorMap = {
    ema10: 'setting-color-ema10',
    ema20: 'setting-color-ema20',
    ema50: 'setting-color-ema50',
    ema150: 'setting-color-ema150',
    ema200: 'setting-color-ema200',
    vwap: 'setting-color-vwap',
    darvasTop: 'setting-color-darvas-top',
    darvasBottom: 'setting-color-darvas-bottom',
    volAvg: 'setting-color-vol-avg',
    rsi: 'setting-color-rsi',
    rsiSma: 'setting-color-rsi-sma',
    avwap: 'setting-color-avwap',
    crosshair: 'setting-color-crosshair',
    closeLine: 'setting-color-close-line',
    viBs: 'setting-color-vi-bs',
    viPp: 'setting-color-vi-pp',
    viPv: 'setting-color-vi-pv',
    viDv: 'setting-color-vi-dv',
    viSup: 'setting-color-vi-sup',
    viSdn: 'setting-color-vi-sdn',
    volIntelMa: 'setting-color-vol-avg'
  };
  Object.entries(colorMap).forEach(([key, id]) => {
    const colInput = document.getElementById(id);
    if (colInput && state.colors[key]) colInput.value = state.colors[key];
  });

  const widthSelectMap = {
    ema10: 'setting-width-ema10',
    ema20: 'setting-width-ema20',
    ema50: 'setting-width-ema50',
    ema150: 'setting-width-ema150',
    ema200: 'setting-width-ema200',
    vwap: 'setting-width-vwap',
    darvasTop: 'setting-width-darvas-top',
    darvasBottom: 'setting-width-darvas-bottom',
    volAvg: 'setting-width-vol-avg',
    rsi: 'setting-width-rsi',
    rsiSma: 'setting-width-rsi-sma',
    avwap: 'setting-width-avwap',
    pivots: 'setting-width-pivots',
    crosshair: 'setting-width-crosshair',
    closeLine: 'setting-width-close-line',
    volIntelMa: 'setting-width-vol-avg'
  };
  Object.entries(widthSelectMap).forEach(([key, id]) => {
    const sel = document.getElementById(id);
    if (sel && state.lineWidths[key] !== undefined) sel.value = String(state.lineWidths[key]);
  });

  // Sync Volume Intelligence Parameters
  const vi = state.volIntelSettings || {};
  const chkVolMa = document.getElementById('setting-vi-show-volma');
  if (chkVolMa) chkVolMa.checked = (vi.showVolMa !== false);

  const chkPaint = document.getElementById('setting-vi-paint-bars');
  if (chkPaint) chkPaint.checked = Boolean(vi.paintBars);

  const selVolMa = document.getElementById('setting-vi-volma-period');
  if (selVolMa && vi.volMaPeriod) selVolMa.value = String(vi.volMaPeriod);

  const selPp = document.getElementById('setting-vi-pp-lookback');
  if (selPp && vi.ppLookback) selPp.value = String(vi.ppLookback);

  const selBs = document.getElementById('setting-vi-bs-mult');
  if (selBs && vi.bsMult) selBs.value = String(vi.bsMult);

  const selDry = document.getElementById('setting-vi-dry-thresh');
  if (selDry && vi.dryThresh) selDry.value = String(vi.dryThresh);

  const modalTheme = document.getElementById('modal-select-chart-theme');
  if (modalTheme) modalTheme.value = state.chartTheme || 'dark';

  const customPalette = document.getElementById('custom-theme-palette');
  if (customPalette) {
    if (state.chartTheme === 'custom') {
      customPalette.classList.remove('hidden');
      customPalette.classList.add('grid');
    } else {
      customPalette.classList.add('hidden');
      customPalette.classList.remove('grid');
    }
  }

  const c = state.customThemeColors;
  if (document.getElementById('picker-custom-bg') && c.bg) document.getElementById('picker-custom-bg').value = c.bg;
  if (document.getElementById('picker-custom-text') && c.text) document.getElementById('picker-custom-text').value = c.text;
  if (document.getElementById('picker-custom-grid') && c.grid) document.getElementById('picker-custom-grid').value = c.grid;
  if (document.getElementById('picker-custom-border') && c.border) document.getElementById('picker-custom-border').value = c.border;
  if (document.getElementById('picker-custom-up') && c.candleUp) document.getElementById('picker-custom-up').value = c.candleUp;
  if (document.getElementById('picker-custom-down') && c.candleDown) document.getElementById('picker-custom-down').value = c.candleDown;

  modal.classList.remove('hidden');
  modal.classList.add('flex');
  if (window.lucide) lucide.createIcons();
}

function closeLineSettingsModal() {
  const modal = document.getElementById('line-settings-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function resetLineStylesToDefaults() {
  state.colors = {
    ema10: '#0284c7',
    ema20: '#2563eb',
    ema50: '#f59e0b',
    ema150: '#9333ea',
    ema200: '#e11d48',
    volAvg: '#fbbf24',
    vwap: '#eab308',
    darvasTop: '#10b981',
    darvasBottom: '#ef4444',
    rsi: '#60a5fa',
    rsiSma: '#fbbf24',
    avwap: '#a855f7',
    crosshair: '#3b82f6',
    closeLine: '#10b981',
    viBs: '#a855f7',
    viPp: '#0ea5e9',
    viPv: '#06b6d4',
    viDv: '#f59e0b',
    viSup: '#10b981',
    viSdn: '#ef4444',
    viNup: '#34d399',
    viNdn: '#f87171',
    volIntelMa: '#fbbf24'
  };
  state.lineWidths = {
    ema10: 1.5,
    ema20: 1.5,
    ema50: 1.5,
    ema150: 2,
    ema200: 2,
    vwap: 1.8,
    darvasTop: 2.5,
    darvasBottom: 2.5,
    volAvg: 1.5,
    rsi: 2,
    rsiSma: 1.5,
    avwap: 2,
    pivots: 1.2,
    crosshair: 1,
    closeLine: 1,
    volIntelMa: 1.5
  };
  state.volIntelSettings = {
    showVolMa: true,
    volMaPeriod: 50,
    ppLookback: 10,
    bsMult: 3.0,
    dryThresh: 0.20,
    paintBars: false
  };
  state.volOverlayMode = 'volintel';
  state.customThemeColors = {
    bg: '#0b0f19',
    text: '#94a3b8',
    grid: '#1f293d',
    border: '#1f293d',
    candleUp: '#10b981',
    candleDown: '#ef4444'
  };

  openLineSettingsModal();
  applyLoadedIndicatorPreferences({
    toggles: state.toggles,
    colors: state.colors,
    lineWidths: state.lineWidths,
    volOverlayMode: state.volOverlayMode,
    volIntelSettings: state.volIntelSettings,
    chartTheme: state.chartTheme,
    customThemeColors: state.customThemeColors,
    pivotType: state.pivotType
  });
  saveIndicatorPreferences();
  renderVolumeIntelligence();
  showToast('Line styles and thicknesses reset to default', 'info');
}

let savePrefsTimeout = null;
function saveIndicatorPreferences() {
  const prefs = {
    volOverlayMode: state.volOverlayMode || (state.toggles.volIntel ? 'volintel' : (state.toggles.volume ? 'simple' : 'off')),
    toggles: { ...state.toggles },
    colors: { ...state.colors },
    pivotType: state.pivotType || document.getElementById('select-pivot-type')?.value || 'Traditional (Auto)',
    chartTheme: state.chartTheme || 'dark',
    customThemeColors: { ...state.customThemeColors },
    lineWidths: { ...state.lineWidths },
    volIntelSettings: state.volIntelSettings ? { ...state.volIntelSettings } : undefined
  };

  try {
    localStorage.setItem('user_indicator_prefs', JSON.stringify(prefs));
    localStorage.setItem('chart_theme', state.chartTheme || 'dark');
  } catch (e) {}

  const hasAuth = state.user || state.isAdmin || state.token || localStorage.getItem('authToken') || localStorage.getItem('adminToken');
  if (hasAuth) {
    if (savePrefsTimeout) clearTimeout(savePrefsTimeout);
    savePrefsTimeout = setTimeout(async () => {
      try {
        await fetch('/api/user/indicators', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...getAuthHeaders()
          },
          body: JSON.stringify(prefs)
        });
      } catch (e) {
        console.warn('Failed to save indicator preferences to server:', e);
      }
    }, 400);
  }
}

function applyLoadedIndicatorPreferences(prefs) {
  if (!prefs) return;

  if (prefs.volOverlayMode) {
    state.volOverlayMode = prefs.volOverlayMode;
    state.toggles.volIntel = (prefs.volOverlayMode === 'volintel');
    state.toggles.volume = (prefs.volOverlayMode === 'simple');
  } else if (prefs.toggles) {
    if (prefs.toggles.volIntel) state.volOverlayMode = 'volintel';
    else if (prefs.toggles.vol || prefs.toggles.volume) state.volOverlayMode = 'simple';
    else state.volOverlayMode = 'off';
  }

  if (prefs.volIntelSettings) {
    state.volIntelSettings = { ...state.volIntelSettings, ...prefs.volIntelSettings };
  }
  if (prefs.toggles) {
    state.toggles = { ...state.toggles, ...prefs.toggles };
  }
  if (prefs.colors) {
    state.colors = { ...state.colors, ...prefs.colors };
  }
  if (prefs.lineWidths) {
    state.lineWidths = { ...state.lineWidths, ...prefs.lineWidths };
  }
  if (prefs.customThemeColors) {
    state.customThemeColors = { ...state.customThemeColors, ...prefs.customThemeColors };
  }
  if (prefs.chartTheme) {
    state.chartTheme = prefs.chartTheme;
  }
  if (prefs.pivotType) {
    state.pivotType = prefs.pivotType;
  }

  try {
    localStorage.setItem('user_indicator_prefs', JSON.stringify({
      volOverlayMode: state.volOverlayMode,
      toggles: state.toggles,
      colors: state.colors,
      lineWidths: state.lineWidths,
      pivotType: state.pivotType,
      chartTheme: state.chartTheme,
      customThemeColors: state.customThemeColors,
      volIntelSettings: state.volIntelSettings
    }));
  } catch (e) {}

  applyChartTheme(state.chartTheme);
  applyLineWidths(state.lineWidths);

  // Sync Checkboxes
  const checkboxMap = {
    ema10: 'chk-ema10',
    ema20: 'chk-ema20',
    ema50: 'chk-ema50',
    ema150: 'chk-ema150',
    ema200: 'chk-ema200',
    vwap: 'chk-vwap',
    vol: 'chk-vol',
    volAvg: 'chk-vol-avg',
    darvas: 'chk-darvas',
    rsi: 'chk-rsi',
    volIntel: 'chk-vol-intel',
    pivots: 'chk-pivots'
  };
  Object.entries(checkboxMap).forEach(([key, elementId]) => {
    const elCheck = document.getElementById(elementId);
    if (elCheck && state.toggles[key] !== undefined) {
      elCheck.checked = Boolean(state.toggles[key]);
    }
  });

  const toggleVol = document.getElementById('setting-toggle-vol');
  if (toggleVol) toggleVol.checked = Boolean(state.toggles.vol || state.toggles.volume);
  const toggleVolAvg = document.getElementById('setting-toggle-vol-avg');
  if (toggleVolAvg) toggleVolAvg.checked = Boolean(state.toggles.volAvg);

  const volRadios = document.querySelectorAll('input[name="setting-vol-mode"], input[name="vol-overlay-mode"]');
  volRadios.forEach(r => {
    r.checked = (r.value === state.volOverlayMode);
  });

  // Sync Color Inputs
  const colorMap = {
    ema10: ['setting-color-ema10', 'color-ema10'],
    ema20: ['setting-color-ema20', 'color-ema20'],
    ema50: ['setting-color-ema50', 'color-ema50'],
    ema150: ['setting-color-ema150', 'color-ema150'],
    ema200: ['setting-color-ema200', 'color-ema200'],
    vwap: ['setting-color-vwap', 'color-vwap'],
    darvasTop: ['setting-color-darvas-top', 'color-darvas-top'],
    darvasBottom: ['setting-color-darvas-bottom', 'color-darvas-bottom'],
    volAvg: ['setting-color-vol-avg', 'color-vol-avg'],
    rsi: ['setting-color-rsi', 'color-rsi'],
    rsiSma: ['setting-color-rsi-sma', 'color-rsi-sma'],
    avwap: ['setting-color-avwap', 'color-avwap'],
    crosshair: ['setting-color-crosshair', null],
    closeLine: ['setting-color-close-line', null],
    viBs: ['setting-color-vi-bs', null],
    viPp: ['setting-color-vi-pp', null],
    viPv: ['setting-color-vi-pv', null],
    viDv: ['setting-color-vi-dv', null],
    viSup: ['setting-color-vi-sup', null],
    viSdn: ['setting-color-vi-sdn', null],
    volIntelMa: ['setting-color-vi-volma', null]
  };
  Object.entries(colorMap).forEach(([k, ids]) => {
    const col = state.colors[k];
    if (col) {
      ids.forEach(id => {
        if (!id) return;
        const input = document.getElementById(id);
        if (input) input.value = col;
      });
    }
  });

  // Apply Series Colors, Visibility & Line Widths
  if (state.charts?.series) {
    const s = state.charts.series;
    if (s.candles) {
      s.candles.applyOptions({
        priceLineVisible: true,
        priceLineColor: state.colors.closeLine || '#10b981',
        priceLineWidth: Number(state.lineWidths.closeLine || 1),
        priceLineStyle: 2,
        lastValueVisible: true
      });
    }
    if (s.ema10) s.ema10.applyOptions({ visible: Boolean(state.toggles.ema10), color: state.colors.ema10, lineWidth: Number(state.lineWidths.ema10 || 1.5) });
    if (s.ema20) s.ema20.applyOptions({ visible: Boolean(state.toggles.ema20), color: state.colors.ema20, lineWidth: Number(state.lineWidths.ema20 || 1.5) });
    if (s.ema50) s.ema50.applyOptions({ visible: Boolean(state.toggles.ema50), color: state.colors.ema50, lineWidth: Number(state.lineWidths.ema50 || 1.5) });
    if (s.ema150) s.ema150.applyOptions({ visible: Boolean(state.toggles.ema150), color: state.colors.ema150, lineWidth: Number(state.lineWidths.ema150 || 2) });
    if (s.ema200) s.ema200.applyOptions({ visible: Boolean(state.toggles.ema200), color: state.colors.ema200, lineWidth: Number(state.lineWidths.ema200 || 2) });
    if (s.vwap) s.vwap.applyOptions({ visible: Boolean(state.toggles.vwap), color: state.colors.vwap, lineWidth: Number(state.lineWidths.vwap || 1.8) });
    if (s.darvasTop) s.darvasTop.applyOptions({ visible: Boolean(state.toggles.darvas), color: state.colors.darvasTop, lineWidth: Number(state.lineWidths.darvasTop || 2.5) });
    if (s.darvasBottom) s.darvasBottom.applyOptions({ visible: Boolean(state.toggles.darvas), color: state.colors.darvasBottom, lineWidth: Number(state.lineWidths.darvasBottom || 2.5) });
    if (s.volAvg) s.volAvg.applyOptions({ visible: Boolean(state.toggles.volAvg), color: state.colors.volAvg, lineWidth: Number(state.lineWidths.volAvg || 1.5) });
    if (s.rsi) s.rsi.applyOptions({ visible: Boolean(state.toggles.rsi), color: state.colors.rsi, lineWidth: Number(state.lineWidths.rsi || 2) });
    if (s.rsiSma) s.rsiSma.applyOptions({ visible: Boolean(state.toggles.rsi), color: state.colors.rsiSma, lineWidth: Number(state.lineWidths.rsiSma || 1.5) });
  }

  const rsiCont = document.getElementById('tv_rsi_container');
  const rsiResizer = document.getElementById('resizer-price-rsi');
  const rsiBottomResizer = document.getElementById('resizer-rsi-bottom');
  if (rsiCont) rsiCont.style.display = state.toggles.rsi ? '' : 'none';
  if (rsiResizer) rsiResizer.style.display = state.toggles.rsi ? '' : 'none';
  if (rsiBottomResizer) rsiBottomResizer.style.display = state.toggles.rsi ? '' : 'none';

  const selectPivot = document.getElementById('select-pivot-type');
  if (selectPivot && state.pivotType) selectPivot.value = state.pivotType;

  renderPersistedDrawings();
  renderVolumeIntelligence();
  updateTimeScalesVisibility();
  handleResize();
  updatePivotLines();
}

function loadSavedIndicatorPreferences() {
  try {
    const raw = localStorage.getItem('user_indicator_prefs');
    if (raw) {
      const prefs = JSON.parse(raw);
      applyLoadedIndicatorPreferences(prefs);
    }
  } catch (e) {}
}

function updateDefaultVolumeBadges() {
  const volArr = state.currentStockData?.volumeSeries;
  const volAvgArr = state.currentStockData?.volAvg9;
  const volBadge = document.getElementById('vol-live-badge');
  const volAvgBadge = document.getElementById('vol-avg-live-badge');
  const candleChgBadge = document.getElementById('candle-chg-badge');
  const rsiBadge = document.getElementById('rsi-live-badge');
  const rsiSmaBadge = document.getElementById('rsi-sma-live-badge');

  const mode = state.volOverlayMode || 'volintel';
  const viData = state.currentStockData?.volIntel;
  const badgeDivider = document.getElementById('badge-vi-divider');
  const ppWrap = document.getElementById('badge-vi-pp-wrap');
  const bsWrap = document.getElementById('badge-vi-bs-wrap');
  const udWrap = document.getElementById('badge-vi-ud-wrap');
  const rvolWrap = document.getElementById('badge-vi-rvol-wrap');
  const maLabel = document.getElementById('badge-vol-ma-label');
  const viPpBadge = document.getElementById('vi-pp-badge');
  const viBsBadge = document.getElementById('vi-bs-badge');
  const viUdBadge = document.getElementById('vi-ud-badge');
  const viRvolBadge = document.getElementById('vi-rvol-badge');
  const viSignalsBadge = document.getElementById('vi-signals-badge');

  if (mode === 'volintel' && viData?.stats) {
    const viPeriod = state.volIntelSettings?.volMaPeriod || 50;
    const viTitle = `Average Volume: ${viPeriod}-period Volume SMA (${viPeriod} days on daily chart). Customizable in ⚙️ Indicators > Volume Intelligence.`;
    if (maLabel) {
      maLabel.textContent = `${viPeriod}-SMA:`;
      maLabel.title = viTitle;
    }
    if (volBadge && volArr && volArr.length > 0) {
      volBadge.textContent = fmt.volume(volArr[volArr.length - 1]?.value || 0);
      volBadge.title = 'Volume of current / hovered candle';
    }
    if (volAvgBadge && viData.volMaSeries && viData.volMaSeries.length > 0) {
      volAvgBadge.textContent = fmt.volume(viData.volMaSeries[viData.volMaSeries.length - 1]?.value || 0);
      volAvgBadge.title = viTitle;
    }
    if (viPpBadge) viPpBadge.textContent = viData.stats.ppCount || 0;
    if (viBsBadge) viBsBadge.textContent = viData.stats.bsCount || 0;
    if (viUdBadge) viUdBadge.textContent = `${viData.stats.latestUD || '--'} (${viData.stats.udStatus || ''})`;
    if (viRvolBadge) viRvolBadge.textContent = `${viData.stats.latestRVol || 1.0}x`;

    if (badgeDivider) badgeDivider.classList.remove('hidden');
    if (ppWrap) ppWrap.classList.remove('hidden');
    if (bsWrap) bsWrap.classList.remove('hidden');
    if (udWrap) udWrap.classList.remove('hidden');
    if (rvolWrap) rvolWrap.classList.remove('hidden');
    if (viSignalsBadge) {
      if (viData.stats.signals && viData.stats.signals.length > 0) {
        viSignalsBadge.textContent = viData.stats.signals.join(' · ');
        viSignalsBadge.classList.remove('hidden');
      } else {
        viSignalsBadge.classList.add('hidden');
      }
    }
  } else {
    const simpleTitle = 'Average Volume: 9-period Volume SMA (9 days on daily chart).';
    if (maLabel) {
      maLabel.textContent = 'Avg:';
      maLabel.title = simpleTitle;
    }
    if (volArr && volArr.length > 0 && volBadge) {
      volBadge.textContent = fmt.volume(volArr[volArr.length - 1]?.value || 0);
      volBadge.title = 'Volume of current / hovered candle';
    }
    if (volAvgArr && volAvgArr.length > 0 && volAvgBadge) {
      volAvgBadge.textContent = fmt.volume(volAvgArr[volAvgArr.length - 1]?.value || 0);
      volAvgBadge.title = simpleTitle;
    }
    if (badgeDivider) badgeDivider.classList.add('hidden');
    if (ppWrap) ppWrap.classList.add('hidden');
    if (bsWrap) bsWrap.classList.add('hidden');
    if (udWrap) udWrap.classList.add('hidden');
    if (rvolWrap) rvolWrap.classList.add('hidden');
    if (viSignalsBadge) viSignalsBadge.classList.add('hidden');
  }

  const candles = state.currentStockData?.candles;
  if (candles && candles.length > 0 && candleChgBadge) {
    const lastIdx = candles.length - 1;
    const lastCandle = candles[lastIdx];
    let chgPercent = 0;
    if (lastIdx > 0 && candles[lastIdx - 1]?.close) {
      const prevClose = candles[lastIdx - 1].close;
      chgPercent = Number((((lastCandle.close - prevClose) / prevClose) * 100).toFixed(2));
    } else if (lastCandle.open) {
      chgPercent = Number((((lastCandle.close - lastCandle.open) / lastCandle.open) * 100).toFixed(2));
    }
    const isUp = chgPercent >= 0;
    candleChgBadge.textContent = (isUp ? '+' : '') + chgPercent.toFixed(2) + '%';
    candleChgBadge.className = isUp ? 'font-bold text-emerald-400' : 'font-bold text-rose-400';
  }
  const rsiArr = state.currentStockData?.rsi14;
  const rsiSmaArr = state.currentStockData?.rsiSma14;
  if (rsiArr && rsiArr.length > 0 && rsiBadge) {
    const lastRsi = rsiArr[rsiArr.length - 1];
    rsiBadge.textContent = lastRsi?.value ?? '--';
  }
  if (rsiSmaArr && rsiSmaArr.length > 0 && rsiSmaBadge) {
    const lastRsiSma = rsiSmaArr[rsiSmaArr.length - 1];
    rsiSmaBadge.textContent = lastRsiSma?.value ?? '--';
  }
}

function updateEarningsVolumeMarkers() {
  const data = state.currentStockData;
  if (!data?.candles || !Array.isArray(data.candles) || data.candles.length === 0) return;

  // Ensure price candles stay clean with no circle/e markers below price
  if (state.charts?.series?.candles && typeof state.charts.series.candles.setMarkers === 'function') {
    state.charts.series.candles.setMarkers([]);
  }

  const earningsDates = data.earningsDates || [];
  if (!Array.isArray(earningsDates) || earningsDates.length === 0) {
    if (state.charts?.series?.volume && typeof state.charts.series.volume.setMarkers === 'function') {
      state.charts.series.volume.setMarkers([]);
    }
    return;
  }

  const candleTimes = data.candles.map(c => {
    if (typeof c.time === 'string') return c.time;
    if (c.time?.year) return `${c.time.year}-${String(c.time.month).padStart(2, '0')}-${String(c.time.day).padStart(2, '0')}`;
    return String(c.time);
  });

  const markers = [];
  earningsDates.forEach(eDate => {
    if (typeof eDate !== 'string' || eDate < '2026-01-01') return;

    let matchedCandleTime = null;
    const exactIdx = candleTimes.indexOf(eDate);
    if (exactIdx !== -1) {
      matchedCandleTime = data.candles[exactIdx].time;
    } else {
      const nextIdx = candleTimes.findIndex(t => t >= eDate);
      if (nextIdx !== -1) {
        matchedCandleTime = data.candles[nextIdx].time;
      }
    }

    if (matchedCandleTime) {
      markers.push({
        time: matchedCandleTime,
        position: 'aboveBar',
        color: '#f59e0b',
        size: 0,
        text: 'e'
      });
    }
  });

  markers.sort((a, b) => {
    const timeA = typeof a.time === 'string' ? a.time : (a.time?.year ? `${a.time.year}-${a.time.month}-${a.time.day}` : a.time);
    const timeB = typeof b.time === 'string' ? b.time : (b.time?.year ? `${b.time.year}-${b.time.month}-${b.time.day}` : b.time);
    return timeA > timeB ? 1 : (timeA < timeB ? -1 : 0);
  });

  const uniqueMarkers = [];
  const seenTimes = new Set();
  markers.forEach(m => {
    const key = typeof m.time === 'string' ? m.time : JSON.stringify(m.time);
    if (!seenTimes.has(key)) {
      seenTimes.add(key);
      uniqueMarkers.push(m);
    }
  });

  if (state.charts?.series?.volume && typeof state.charts.series.volume.setMarkers === 'function') {
    state.charts.series.volume.setMarkers(uniqueMarkers);
  }
}

function initNativeCharts() {
  if (typeof LightweightCharts === 'undefined') {
    console.error('LightweightCharts library not loaded');
    return;
  }

  const elTvMainChart = document.getElementById('tv_main_chart');
  const elTvRsiChart = document.getElementById('tv_rsi_chart');
  if (!elTvMainChart || !elTvRsiChart) return;

  const themeCfg = getThemeConfig(state.chartTheme || 'dark');
  const bgColor = themeCfg.bg;
  const textColor = themeCfg.text;
  const gridColor = themeCfg.grid;
  const borderColor = themeCfg.border;

  const formatIstTime = (businessDayOrTimestamp) => {
    if (!businessDayOrTimestamp) return '';

    // 1. BusinessDay object: { year: 2026, month: 11, day: 5 }
    if (typeof businessDayOrTimestamp === 'object') {
      if (businessDayOrTimestamp.year && businessDayOrTimestamp.month && businessDayOrTimestamp.day) {
        const y = businessDayOrTimestamp.year;
        const m = businessDayOrTimestamp.month;
        const d = businessDayOrTimestamp.day;
        const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
        return dt.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        });
      }
      if (businessDayOrTimestamp instanceof Date) {
        return businessDayOrTimestamp.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short',
          year: 'numeric'
        });
      }
    }

    // 2. UNIX timestamp in seconds or milliseconds
    if (typeof businessDayOrTimestamp === 'number') {
      const ms = businessDayOrTimestamp > 1e11 ? businessDayOrTimestamp : businessDayOrTimestamp * 1000;
      const d = new Date(ms);
      const dateStr = d.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
      if (typeof state !== 'undefined' && state.activeInterval && state.activeInterval !== '1d' && state.activeInterval !== '1w' && state.activeInterval !== '1M') {
        const timeStr = d.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        });
        return `${dateStr} ${timeStr}`;
      }
      return dateStr;
    }

    // 3. Date string 'YYYY-MM-DD'
    if (typeof businessDayOrTimestamp === 'string') {
      const parts = businessDayOrTimestamp.split('-');
      if (parts.length === 3) {
        const dt = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0));
        if (!isNaN(dt.getTime())) {
          return dt.toLocaleDateString('en-IN', {
            timeZone: 'Asia/Kolkata',
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          });
        }
      }
      return businessDayOrTimestamp;
    }

    return String(businessDayOrTimestamp);
  };

  const istTickMarkFormatter = (time, tickMarkType, locale) => {
    let d = null;
    if (typeof time === 'number') {
      const ms = time > 1e11 ? time : time * 1000;
      d = new Date(ms);
    } else if (typeof time === 'object' && time && time.year && time.month && time.day) {
      d = new Date(Date.UTC(time.year, time.month - 1, time.day, 12, 0, 0));
    } else if (typeof time === 'string') {
      const parts = time.split('-');
      if (parts.length === 3) {
        d = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), 12, 0, 0));
      }
    }

    if (d && !isNaN(d.getTime())) {
      if (tickMarkType === 3 || tickMarkType === 4) {
        return d.toLocaleTimeString('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        });
      }
      if (tickMarkType === 2) {
        return d.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          day: '2-digit',
          month: 'short'
        });
      }
      if (tickMarkType === 1) {
        return d.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          month: 'short',
          year: '2-digit'
        });
      }
      if (tickMarkType === 0) {
        return d.toLocaleDateString('en-IN', {
          timeZone: 'Asia/Kolkata',
          year: 'numeric'
        });
      }
      return d.toLocaleDateString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short'
      });
    }
    return null;
  };

  const baseChartOptions = {
    localization: {
      locale: 'en-IN',
      dateFormat: 'yyyy-MM-dd',
      timeFormatter: formatIstTime
    },
    layout: {
      background: { color: bgColor },
      textColor: textColor,
      fontFamily: 'Inter, system-ui, sans-serif'
    },
    grid: {
      vertLines: { color: gridColor },
      horzLines: { color: gridColor }
    },
    crosshair: {
      mode: LightweightCharts.CrosshairMode.Normal,
      vertLine: {
        color: state.colors.crosshair || '#3b82f6',
        width: Number(state.lineWidths?.crosshair || 1),
        style: 2
      },
      horzLine: {
        color: state.colors.crosshair || '#3b82f6',
        width: Number(state.lineWidths?.crosshair || 1),
        style: 2
      }
    }
  };

  // PANE 1: Main Price Chart
  elTvMainChart.innerHTML = '';
  const mainRect = elTvMainChart.getBoundingClientRect();
  const mainChart = LightweightCharts.createChart(elTvMainChart, {
    ...baseChartOptions,
    width: mainRect.width || 600,
    height: mainRect.height || 420,
    rightPriceScale: {
      borderColor: borderColor,
      autoScale: true,
      minimumWidth: 75,
      scaleMargins: { top: 0.08, bottom: 0.25 }
    },
    timeScale: {
      borderColor: borderColor,
      tickMarkFormatter: istTickMarkFormatter,
      visible: true,
      timeVisible: false,
      secondsVisible: false,
      fixLeftEdge: false,
      fixRightEdge: false,
      rightOffset: 6,
      barSpacing: 8,
      minBarSpacing: 1
    }
  });

  const candlestickSeries = mainChart.addCandlestickSeries({
    upColor: themeCfg.candleUp || '#10b981',
    downColor: themeCfg.candleDown || '#ef4444',
    borderVisible: false,
    wickUpColor: themeCfg.candleUp || '#10b981',
    wickDownColor: themeCfg.candleDown || '#ef4444',
    priceLineVisible: true,
    priceLineColor: state.colors.closeLine || '#10b981',
    priceLineWidth: Number(state.lineWidths?.closeLine || 1),
    priceLineStyle: 2,
    lastValueVisible: true
  });

  const volumeSeries = mainChart.addHistogramSeries({
    color: '#26a69a',
    priceFormat: { type: 'volume' },
    priceScaleId: '',
    visible: Boolean(state.toggles.vol)
  });
  volumeSeries.priceScale().applyOptions({
    scaleMargins: { top: 0.75, bottom: 0 }
  });

  const volAvgSeries = mainChart.addLineSeries({
    color: state.colors.volAvg || '#fbbf24',
    lineWidth: Number(state.lineWidths?.volAvg || 1.5),
    priceFormat: { type: 'volume' },
    priceScaleId: '',
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false,
    visible: Boolean(state.toggles.volAvg)
  });

  const ema10Series = mainChart.addLineSeries({
    color: state.colors.ema10 || '#0284c7',
    lineWidth: Number(state.lineWidths?.ema10 || 1.5),
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  const ema20Series = mainChart.addLineSeries({
    color: state.colors.ema20 || '#2563eb',
    lineWidth: Number(state.lineWidths?.ema20 || 1.5),
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  const ema50Series = mainChart.addLineSeries({
    color: state.colors.ema50 || '#f59e0b',
    lineWidth: Number(state.lineWidths?.ema50 || 1.5),
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  const ema150Series = mainChart.addLineSeries({
    color: state.colors.ema150 || '#9333ea',
    lineWidth: Number(state.lineWidths?.ema150 || 2),
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  const ema200Series = mainChart.addLineSeries({
    color: state.colors.ema200 || '#e11d48',
    lineWidth: Number(state.lineWidths?.ema200 || 2),
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  const vwapSeries = mainChart.addLineSeries({
    color: state.colors.vwap || '#eab308',
    lineWidth: Number(state.lineWidths?.vwap || 1.8),
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  const darvasTopSeries = mainChart.addLineSeries({
    color: state.colors.darvasTop || '#10b981',
    lineWidth: Number(state.lineWidths?.darvasTop || 2.5),
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  const darvasBottomSeries = mainChart.addLineSeries({
    color: state.colors.darvasBottom || '#ef4444',
    lineWidth: Number(state.lineWidths?.darvasBottom || 2.5),
    title: '',
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  // PANE 2: Dedicated RSI (14) + RSI SMA (14) Sub-Pane
  elTvRsiChart.innerHTML = '';
  const rsiRect = elTvRsiChart.getBoundingClientRect();
  const rsiChart = LightweightCharts.createChart(elTvRsiChart, {
    ...baseChartOptions,
    width: rsiRect.width || 600,
    height: rsiRect.height || 100,
    rightPriceScale: {
      borderColor: borderColor,
      autoScale: true,
      minimumWidth: 75,
      scaleMargins: { top: 0.15, bottom: 0.15 }
    },
    timeScale: {
      borderColor: borderColor,
      tickMarkFormatter: istTickMarkFormatter,
      visible: true,
      timeVisible: false,
      secondsVisible: false,
      fixLeftEdge: false,
      fixRightEdge: false,
      rightOffset: 6,
      barSpacing: 8,
      minBarSpacing: 1
    }
  });

  const rsiSeries = rsiChart.addLineSeries({
    color: state.colors.rsi || '#60a5fa',
    lineWidth: Number(state.lineWidths?.rsi || 2),
    priceFormat: {
      type: 'custom',
      formatter: price => Number(price).toFixed(1)
    },
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  const rsiSmaSeries = rsiChart.addLineSeries({
    color: state.colors.rsiSma || '#fbbf24',
    lineWidth: Number(state.lineWidths?.rsiSma || 1.5),
    priceFormat: {
      type: 'custom',
      formatter: price => Number(price).toFixed(1)
    },
    priceLineVisible: false,
    lastValueVisible: false,
    crosshairMarkerVisible: false
  });

  rsiSeries.createPriceLine({ price: 70, color: 'rgba(239, 68, 68, 0.75)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '70' });
  rsiSeries.createPriceLine({ price: 50, color: 'rgba(148, 163, 184, 0.4)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '50' });
  rsiSeries.createPriceLine({ price: 30, color: 'rgba(16, 185, 129, 0.75)', lineWidth: 1, lineStyle: 2, axisLabelVisible: false, title: '30' });

  // Synchronize TimeScales between Main and RSI charts
  const allCharts = [mainChart, rsiChart].filter(Boolean);
  let isSyncing = false;
  allCharts.forEach(source => {
    source.timeScale().subscribeVisibleLogicalRangeChange(range => {
      if (isSyncing || !range) return;
      isSyncing = true;
      allCharts.forEach(target => {
        if (target && target !== source) {
          target.timeScale().setVisibleLogicalRange(range);
        }
      });
      isSyncing = false;
    });
  });

  function handleCrosshairUpdate(param) {
    if (!param.time) {
      updateDefaultVolumeBadges();
      return;
    }

    if (param.point && candlestickSeries) {
      const p = candlestickSeries.coordinateToPrice(param.point.y);
      if (typeof p === 'number' && !isNaN(p)) {
        state.lastCrosshairPrice = Number(p.toFixed(2));
      }
    }

    const vol = param.seriesData.get(volumeSeries) || state.currentStockData?.volumeSeries?.find(v => v.time === param.time);
    const volAvg = param.seriesData.get(volAvgSeries) || state.currentStockData?.volAvg9?.find(v => v.time === param.time);
    const rsiVal = state.currentStockData?.rsi14?.find(r => r.time === param.time)?.value;
    const rsiSmaVal = state.currentStockData?.rsiSma14?.find(r => r.time === param.time)?.value;

    const volBadge = document.getElementById('vol-live-badge');
    const volAvgBadge = document.getElementById('vol-avg-live-badge');
    const candleChgBadge = document.getElementById('candle-chg-badge');
    const rsiBadge = document.getElementById('rsi-live-badge');
    const rsiSmaBadge = document.getElementById('rsi-sma-live-badge');

    if (vol && volBadge) volBadge.textContent = fmt.volume(vol.value);
    if (volAvg && volAvgBadge) volAvgBadge.textContent = fmt.volume(volAvg.value);
    if (candleChgBadge && state.currentStockData?.candles) {
      const candles = state.currentStockData.candles;
      const candleIdx = candles.findIndex(c => c.time === param.time);
      if (candleIdx !== -1) {
        const c = candles[candleIdx];
        let chgPercent = 0;
        if (candleIdx > 0 && candles[candleIdx - 1]?.close) {
          const prevClose = candles[candleIdx - 1].close;
          chgPercent = Number((((c.close - prevClose) / prevClose) * 100).toFixed(2));
        } else if (c.open) {
          chgPercent = Number((((c.close - c.open) / c.open) * 100).toFixed(2));
        }
        const isUp = chgPercent >= 0;
        candleChgBadge.textContent = (isUp ? '+' : '') + chgPercent.toFixed(2) + '%';
        candleChgBadge.className = isUp ? 'font-bold text-emerald-400' : 'font-bold text-rose-400';
      }
    }
    if (rsiVal !== undefined && rsiBadge) rsiBadge.textContent = rsiVal;
    if (rsiSmaVal !== undefined && rsiSmaBadge) rsiSmaBadge.textContent = rsiSmaVal;

    // Volume Intelligence Badges
    const viData = state.currentStockData?.volIntel;
    if (viData) {
      const viBar = viData.barSignals?.find(b => b.time === param.time);
      const viRvolEl = document.getElementById('vi-rvol-badge');
      const viVolEl = document.getElementById('vi-vol-badge');
      const viSmaEl = document.getElementById('vi-sma-badge');
      const viSigEl = document.getElementById('vi-signals-badge');
      const viPpEl = document.getElementById('vi-pp-badge');
      const viBsEl = document.getElementById('vi-bs-badge');
      const viUdEl = document.getElementById('vi-ud-badge');

      if (viBar) {
        if (viRvolEl) viRvolEl.textContent = `${viBar.rvol}x`;
        if (viVolEl) viVolEl.textContent = fmt.volume(viBar.vol);
        if (viSmaEl) viSmaEl.textContent = fmt.volume(viBar.ma);
        if (viSigEl) {
          if (viBar.signals && viBar.signals.length > 0) {
            viSigEl.textContent = viBar.signals.join(' | ');
            viSigEl.classList.remove('hidden');
          } else {
            viSigEl.classList.add('hidden');
          }
        }
      }
      if (viPpEl) viPpEl.textContent = viData.stats?.ppCount || '0';
      if (viBsEl) viBsEl.textContent = viData.stats?.bsCount || '0';
      if (viUdEl) viUdEl.textContent = `${viData.stats?.latestUD || '1.0'} (${viData.stats?.udStatus || 'Neutral'})`;
    }
  }

  // Synchronize Crosshairs between Main Chart and RSI Chart
  let isCrosshairSyncing = false;

  mainChart.subscribeCrosshairMove(param => {
    handleCrosshairUpdate(param);
    if (isCrosshairSyncing) return;
    isCrosshairSyncing = true;
    try {
      if (!param.time || !param.point) {
        if (rsiChart && typeof rsiChart.clearCrosshairPosition === 'function') rsiChart.clearCrosshairPosition();
      } else {
        if (rsiChart && rsiSeries && typeof rsiChart.setCrosshairPosition === 'function') {
          const rsiItem = state.currentStockData?.rsi14?.find(r => r.time === param.time);
          const rsiVal = (rsiItem && typeof rsiItem.value === 'number') ? rsiItem.value : 50;
          rsiChart.setCrosshairPosition(rsiVal, param.time, rsiSeries);
        }
      }
    } catch (e) {}
    isCrosshairSyncing = false;
  });

  if (rsiChart && rsiSeries) {
    rsiChart.subscribeCrosshairMove(param => {
      handleCrosshairUpdate(param);
      if (isCrosshairSyncing) return;
      isCrosshairSyncing = true;
      try {
        if (!param.time || !param.point) {
          if (mainChart && typeof mainChart.clearCrosshairPosition === 'function') mainChart.clearCrosshairPosition();
        } else {
          if (mainChart && candlestickSeries && typeof mainChart.setCrosshairPosition === 'function') {
            const candle = state.currentStockData?.candles?.find(c => c.time === param.time);
            const price = candle ? (candle.close ?? candle.value) : (state.lastCrosshairPrice || 0);
            if (price) mainChart.setCrosshairPosition(price, param.time, candlestickSeries);
          }
        }
      } catch (e) {}
      isCrosshairSyncing = false;
    });
  }

  // Clear crosshairs when mouse leaves the chart container
  const chartMainContainer = document.getElementById('tv_chart_container') || elTvMainChart.parentElement;
  if (chartMainContainer && !chartMainContainer._hasCrosshairLeaveBound) {
    chartMainContainer._hasCrosshairLeaveBound = true;
    chartMainContainer.addEventListener('mouseleave', () => {
      try {
        if (mainChart && typeof mainChart.clearCrosshairPosition === 'function') mainChart.clearCrosshairPosition();
        if (rsiChart && typeof rsiChart.clearCrosshairPosition === 'function') rsiChart.clearCrosshairPosition();
        updateDefaultVolumeBadges();
      } catch (e) {}
    });
  }

  mainChart.subscribeClick(handleChartClick);

  state.charts.main = mainChart;
  state.charts.rsi = rsiChart;
  state.charts.volIntel = null;
  state.charts.series = {
    candles: candlestickSeries,
    ema10: ema10Series,
    ema20: ema20Series,
    ema50: ema50Series,
    ema150: ema150Series,
    ema200: ema200Series,
    vwap: vwapSeries,
    darvasTop: darvasTopSeries,
    darvasBottom: darvasBottomSeries,
    volume: volumeSeries,
    volAvg: volAvgSeries,
    rsi: rsiSeries,
    rsiSma: rsiSmaSeries
  };

  updateTimeScalesVisibility();
  handleResize();
}

function updateTimeScalesVisibility() {
  const tvRsiCont = document.getElementById('tv_rsi_container');
  const isRsiVisible = tvRsiCont && tvRsiCont.style.display !== 'none';
  const isIntraday = state.currentStockData?.isIntraday || false;

  if (state.charts?.rsi) {
    state.charts.rsi.applyOptions({
      timeScale: { visible: isRsiVisible, timeVisible: isIntraday, secondsVisible: false, fixLeftEdge: false, fixRightEdge: false }
    });
  }

  if (state.charts?.main) {
    state.charts.main.applyOptions({
      timeScale: { visible: true, timeVisible: isIntraday, secondsVisible: false, fixLeftEdge: false, fixRightEdge: false }
    });
  }
}

function syncChartPriceScales() {
  if (!state.charts.main) return;
  try {
    const mainScale = state.charts.main.priceScale('right');
    const rsiScale = state.charts.rsi?.priceScale('right');
    const mainW = (mainScale && typeof mainScale.width === 'function') ? mainScale.width() : 0;
    const rsiW = (rsiScale && typeof rsiScale.width === 'function') ? rsiScale.width() : 0;
    const targetW = Math.max(mainW, rsiW, 75);
    if (mainScale) mainScale.applyOptions({ minimumWidth: targetW });
    if (rsiScale) rsiScale.applyOptions({ minimumWidth: targetW });
  } catch (e) {}
}

function handleResize() {
  if (!state.charts.main) return;
  
  const chartMainContainer = document.getElementById('chart-main-container') || document.getElementById('tv_price_pane')?.parentElement;
  const pricePane = document.getElementById('tv_price_pane');
  const rsiContainer = document.getElementById('tv_rsi_container');
  const rsiChartEl = document.getElementById('tv_rsi_chart');
  const tvMainChart = document.getElementById('tv_main_chart');
  
  const containerWidth = chartMainContainer ? chartMainContainer.clientWidth : (pricePane ? pricePane.clientWidth : 600);
  const commonWidth = Math.round(containerWidth || 600);

  if (pricePane && tvMainChart) {
    const pRect = pricePane.getBoundingClientRect();
    const h = Math.round(Math.max(80, pRect.height));
    state.charts.main.applyOptions({ width: commonWidth, height: h });
  }

  if (state.charts.rsi && rsiContainer && rsiChartEl && rsiContainer.style.display !== 'none') {
    const rRect = rsiChartEl.getBoundingClientRect();
    const h = Math.round(Math.max(30, rRect.height));
    state.charts.rsi.applyOptions({ width: commonWidth, height: h });
  }

  syncChartPriceScales();
}

function applyActiveRangeZoom() {
  const totalCandles = state.currentStockData?.candles?.length || 0;
  if (totalCandles === 0 || !state.charts.main) return;

  let barCount = 250;
  const isWeekly = state.activeInterval === '1wk';
  const is5m = state.activeInterval === '5m';
  const is15m = state.activeInterval === '15m';
  const is60m = state.activeInterval === '60m' || state.activeInterval === '1h';

  if (is5m) {
    barCount = state.activeRange === '3mo' ? 75 : (state.activeRange === '6mo' ? 225 : 375);
  } else if (is15m) {
    barCount = state.activeRange === '3mo' ? 50 : (state.activeRange === '6mo' ? 125 : 250);
  } else if (is60m) {
    barCount = state.activeRange === '3mo' ? 40 : (state.activeRange === '6mo' ? 100 : 200);
  } else if (state.activeRange === '3mo') {
    barCount = isWeekly ? 13 : 65;
  } else if (state.activeRange === '6mo') {
    barCount = isWeekly ? 26 : 130;
  } else {
    barCount = isWeekly ? 52 : 250;
  }

  const fromIndex = Math.max(0, totalCandles - barCount);
  const toIndex = totalCandles + 3;

  state.charts.main.timeScale().setVisibleLogicalRange({
    from: fromIndex,
    to: toIndex
  });

  if (state.charts.rsi) {
    state.charts.rsi.timeScale().setVisibleLogicalRange({ from: fromIndex, to: toIndex });
  }
}

function setupPaneResizers() {
  const resizerPriceRsi = document.getElementById('resizer-price-rsi');
  const resizerRsiBottom = document.getElementById('resizer-rsi-bottom');
  const resizerChartBottom = document.getElementById('resizer-chart-bottom');
  const chartMainContainer = document.getElementById('chart-main-container');
  const pricePane = document.getElementById('tv_price_pane');
  const rsiContainer = document.getElementById('tv_rsi_container');
  const tvMainChart = document.getElementById('tv_main_chart');
  const tvRsiChart = document.getElementById('tv_rsi_chart');

  if (!chartMainContainer || !pricePane) return;

  const savedRsiH = localStorage.getItem('sangam_rsi_height');
  if (savedRsiH && rsiContainer) {
    const parsedRsiH = parseInt(savedRsiH, 10);
    if (parsedRsiH >= 35 && parsedRsiH <= 400) {
      rsiContainer.style.height = `${parsedRsiH}px`;
    }
  }

  const savedChartH = localStorage.getItem('sangam_chart_height');
  if (savedChartH) {
    const parsedChartH = parseInt(savedChartH, 10);
    if (parsedChartH >= 300 && parsedChartH <= 950) {
      chartMainContainer.style.height = `${parsedChartH}px`;
    }
  }

  // 1. Resizer: Price & RSI divider
  if (resizerPriceRsi && rsiContainer) {
    let isDraggingRsi = false;
    let startY = 0;
    let startPriceH = 0;
    let startRsiH = 0;
    let combinedH = 0;

    const onRsiStart = (e) => {
      e.preventDefault();
      isDraggingRsi = true;
      startY = e.touches ? e.touches[0].clientY : e.clientY;
      startPriceH = pricePane.getBoundingClientRect().height;
      startRsiH = rsiContainer.getBoundingClientRect().height;
      combinedH = startPriceH + startRsiH;

      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';
      if (tvMainChart) tvMainChart.style.pointerEvents = 'none';
      if (tvRsiChart) tvRsiChart.style.pointerEvents = 'none';

      window.addEventListener('mousemove', onRsiMove, { passive: false });
      window.addEventListener('mouseup', onRsiEnd);
      window.addEventListener('touchmove', onRsiMove, { passive: false });
      window.addEventListener('touchend', onRsiEnd);
    };

    const onRsiMove = (e) => {
      if (!isDraggingRsi) return;
      if (e.cancelable) e.preventDefault();

      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const deltaY = clientY - startY;

      const maxRsi = Math.max(35, combinedH - 80);
      const newRsiH = Math.round(Math.max(35, Math.min(maxRsi, startRsiH - deltaY)));
      const newPriceH = Math.round(combinedH - newRsiH);

      pricePane.style.flex = 'none';
      pricePane.style.height = `${newPriceH}px`;
      rsiContainer.style.height = `${newRsiH}px`;

      localStorage.setItem('sangam_rsi_height', newRsiH);
      handleResize();
    };

    const onRsiEnd = () => {
      if (!isDraggingRsi) return;
      isDraggingRsi = false;

      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (tvMainChart) tvMainChart.style.pointerEvents = '';
      if (tvRsiChart) tvRsiChart.style.pointerEvents = '';

      window.removeEventListener('mousemove', onRsiMove);
      window.removeEventListener('mouseup', onRsiEnd);
      window.removeEventListener('touchmove', onRsiMove);
      window.removeEventListener('touchend', onRsiEnd);
      handleResize();
    };

    resizerPriceRsi.addEventListener('mousedown', onRsiStart);
    resizerPriceRsi.addEventListener('touchstart', onRsiStart, { passive: false });
    resizerPriceRsi.addEventListener('dblclick', () => {
      const defaultRsi = 105;
      rsiContainer.style.height = `${defaultRsi}px`;
      pricePane.style.flex = '1';
      pricePane.style.height = '';
      localStorage.setItem('sangam_rsi_height', defaultRsi);
      handleResize();
    });
  }

  // 2. Resizer: Dedicated RSI Bottom Drag Handle
  if (resizerRsiBottom && rsiContainer) {
    let isDraggingRsiBottom = false;
    let startY = 0;
    let startRsiH = 0;

    const onRsiBottomStart = (e) => {
      e.preventDefault();
      isDraggingRsiBottom = true;
      startY = e.touches ? e.touches[0].clientY : e.clientY;
      startRsiH = rsiContainer.getBoundingClientRect().height;

      document.body.style.cursor = 'row-resize';
      document.body.style.userSelect = 'none';
      if (tvMainChart) tvMainChart.style.pointerEvents = 'none';
      if (tvRsiChart) tvRsiChart.style.pointerEvents = 'none';

      window.addEventListener('mousemove', onRsiBottomMove, { passive: false });
      window.addEventListener('mouseup', onRsiBottomEnd);
      window.addEventListener('touchmove', onRsiBottomMove, { passive: false });
      window.addEventListener('touchend', onRsiBottomEnd);
    };

    const onRsiBottomMove = (e) => {
      if (!isDraggingRsiBottom) return;
      if (e.cancelable) e.preventDefault();

      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const deltaY = clientY - startY;

      const newRsiH = Math.round(Math.max(35, Math.min(400, startRsiH + deltaY)));
      rsiContainer.style.height = `${newRsiH}px`;

      localStorage.setItem('sangam_rsi_height', newRsiH);
      handleResize();
    };

    const onRsiBottomEnd = () => {
      if (!isDraggingRsiBottom) return;
      isDraggingRsiBottom = false;

      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (tvMainChart) tvMainChart.style.pointerEvents = '';
      if (tvRsiChart) tvRsiChart.style.pointerEvents = '';

      window.removeEventListener('mousemove', onRsiBottomMove);
      window.removeEventListener('mouseup', onRsiBottomEnd);
      window.removeEventListener('touchmove', onRsiBottomMove);
      window.removeEventListener('touchend', onRsiBottomEnd);
      handleResize();
    };

    resizerRsiBottom.addEventListener('mousedown', onRsiBottomStart);
    resizerRsiBottom.addEventListener('touchstart', onRsiBottomStart, { passive: false });
    resizerRsiBottom.addEventListener('dblclick', () => {
      const defaultRsi = 105;
      rsiContainer.style.height = `${defaultRsi}px`;
      localStorage.setItem('sangam_rsi_height', defaultRsi);
      handleResize();
    });
  }

  // 3. Resizer: Overall Chart Card Bottom Handle
  if (resizerChartBottom) {
    let isDraggingChart = false;
    let startY = 0;
    let startChartH = 0;

    const onChartStart = (e) => {
      e.preventDefault();
      isDraggingChart = true;
      startY = e.touches ? e.touches[0].clientY : e.clientY;
      startChartH = chartMainContainer.getBoundingClientRect().height;

      document.body.style.cursor = 'ns-resize';
      document.body.style.userSelect = 'none';
      if (tvMainChart) tvMainChart.style.pointerEvents = 'none';
      if (tvRsiChart) tvRsiChart.style.pointerEvents = 'none';

      window.addEventListener('mousemove', onChartMove, { passive: false });
      window.addEventListener('mouseup', onChartEnd);
      window.addEventListener('touchmove', onChartMove, { passive: false });
      window.addEventListener('touchend', onChartEnd);
    };

    const onChartMove = (e) => {
      if (!isDraggingChart) return;
      if (e.cancelable) e.preventDefault();

      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      const deltaY = clientY - startY;
      const newChartH = Math.round(Math.max(300, Math.min(950, startChartH + deltaY)));

      chartMainContainer.style.height = `${newChartH}px`;
      pricePane.style.flex = '1';
      pricePane.style.height = '';

      localStorage.setItem('sangam_chart_height', newChartH);
      handleResize();
    };

    const onChartEnd = () => {
      if (!isDraggingChart) return;
      isDraggingChart = false;

      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      if (tvMainChart) tvMainChart.style.pointerEvents = '';
      if (tvRsiChart) tvRsiChart.style.pointerEvents = '';

      window.removeEventListener('mousemove', onChartMove);
      window.removeEventListener('mouseup', onChartEnd);
      window.removeEventListener('touchmove', onChartMove);
      window.removeEventListener('touchend', onChartEnd);
      handleResize();
    };

    resizerChartBottom.addEventListener('mousedown', onChartStart);
    resizerChartBottom.addEventListener('touchstart', onChartStart, { passive: false });
    resizerChartBottom.addEventListener('dblclick', () => {
      const defaultH = 430;
      chartMainContainer.style.height = `${defaultH}px`;
      pricePane.style.flex = '1';
      pricePane.style.height = '';
      localStorage.setItem('sangam_chart_height', defaultH);
      handleResize();
    });
  }
}

// ==========================================
// MODAL CHART SIZING & RESIZING SYSTEM
// ==========================================

const CHART_MODAL_PRESETS = {
  compact: { width: '68vw', height: '62vh' },
  standard: { width: '80vw', height: '75vh' },
  large: { width: '92vw', height: '86vh' },
  maximized: { width: '98vw', height: '96vh' }
};

let previousModalPresetBeforeMax = null;

function setChartModalSizePreset(presetKey, save = true) {
  const chartPane = document.getElementById('chart-pane');
  if (!chartPane) return;

  const preset = CHART_MODAL_PRESETS[presetKey] || CHART_MODAL_PRESETS.standard;
  chartPane.style.width = preset.width;
  chartPane.style.height = preset.height;
  chartPane.dataset.sizePreset = presetKey;

  // Update preset button active highlights
  ['compact', 'standard', 'large'].forEach(key => {
    const btn = document.getElementById(`btn-chart-preset-${key}`);
    if (btn) {
      if (key === presetKey) {
        btn.className = 'px-2 py-1 rounded-lg bg-blue-600 text-white font-semibold shadow transition-colors cursor-pointer';
      } else {
        btn.className = 'px-2 py-1 rounded-lg hover:text-white transition-colors cursor-pointer text-slate-400';
      }
    }
  });

  const maxBtn = document.getElementById('btn-chart-maximize');
  if (maxBtn) {
    if (presetKey === 'maximized') {
      maxBtn.innerHTML = '<i data-lucide="minimize-2" class="w-3.5 h-3.5 text-blue-400"></i>';
      maxBtn.title = 'Restore Window Size';
    } else {
      maxBtn.innerHTML = '<i data-lucide="maximize" class="w-3.5 h-3.5"></i>';
      maxBtn.title = 'Maximize to Fullscreen';
    }
    if (window.lucide) window.lucide.createIcons();
  }

  if (save) {
    localStorage.setItem('sangam_chart_modal_preset', presetKey);
    localStorage.removeItem('sangam_chart_modal_w');
    localStorage.removeItem('sangam_chart_modal_h');
  }

  handleResize();
  setTimeout(handleResize, 60);
  setTimeout(handleResize, 160);
}

function toggleChartModalMaximize() {
  const chartPane = document.getElementById('chart-pane');
  if (!chartPane) return;

  const currentPreset = chartPane.dataset.sizePreset;
  if (currentPreset === 'maximized') {
    const restorePreset = previousModalPresetBeforeMax || localStorage.getItem('sangam_chart_modal_prev_preset') || 'standard';
    setChartModalSizePreset(restorePreset);
  } else {
    previousModalPresetBeforeMax = currentPreset || 'standard';
    localStorage.setItem('sangam_chart_modal_prev_preset', previousModalPresetBeforeMax);
    setChartModalSizePreset('maximized');
  }
}

function restoreChartModalSize() {
  const chartPane = document.getElementById('chart-pane');
  if (!chartPane) return;

  const savedPreset = localStorage.getItem('sangam_chart_modal_preset');
  const savedW = localStorage.getItem('sangam_chart_modal_w');
  const savedH = localStorage.getItem('sangam_chart_modal_h');

  if (savedW && savedH) {
    const w = parseInt(savedW, 10);
    const h = parseInt(savedH, 10);
    if (w >= 380 && h >= 320 && w <= window.innerWidth && h <= window.innerHeight) {
      chartPane.style.width = `${w}px`;
      chartPane.style.height = `${h}px`;
      chartPane.dataset.sizePreset = 'custom';
      return;
    }
  }

  if (savedPreset && CHART_MODAL_PRESETS[savedPreset]) {
    setChartModalSizePreset(savedPreset, false);
  } else {
    setChartModalSizePreset('standard', false);
  }
}

function initChartModalResizer() {
  const chartPane = document.getElementById('chart-pane');
  const handleCorner = document.getElementById('chart-modal-resize-handle');
  const handleRight = document.getElementById('chart-modal-resize-right');
  const tvMainChart = document.getElementById('tv_main_chart');
  const tvRsiChart = document.getElementById('tv_rsi_chart');

  if (!chartPane) return;

  let isDragging = false;
  let dragMode = null;
  let startX = 0, startY = 0;
  let startW = 0, startH = 0;
  let rafId = null;

  const startDrag = (e, mode) => {
    e.preventDefault();
    e.stopPropagation();
    isDragging = true;
    dragMode = mode;

    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    startX = clientX;
    startY = clientY;

    const rect = chartPane.getBoundingClientRect();
    startW = rect.width;
    startH = rect.height;

    chartPane.classList.remove('transition-all');
    document.body.style.userSelect = 'none';
    if (mode === 'corner') document.body.style.cursor = 'nwse-resize';
    else if (mode === 'right') document.body.style.cursor = 'ew-resize';

    if (tvMainChart) tvMainChart.style.pointerEvents = 'none';
    if (tvRsiChart) tvRsiChart.style.pointerEvents = 'none';

    window.addEventListener('mousemove', onDragMove, { passive: false });
    window.addEventListener('mouseup', onDragEnd);
    window.addEventListener('touchmove', onDragMove, { passive: false });
    window.addEventListener('touchend', onDragEnd);
  };

  const onDragMove = (e) => {
    if (!isDragging) return;
    if (e.cancelable) e.preventDefault();

    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;

    const deltaX = clientX - startX;
    const deltaY = clientY - startY;

    if (dragMode === 'corner' || dragMode === 'right') {
      const newW = Math.round(Math.max(380, Math.min(window.innerWidth * 0.98, startW + deltaX * 2)));
      chartPane.style.width = `${newW}px`;
    }

    if (dragMode === 'corner') {
      const newH = Math.round(Math.max(320, Math.min(window.innerHeight * 0.96, startH + deltaY * 2)));
      chartPane.style.height = `${newH}px`;
    }

    chartPane.dataset.sizePreset = 'custom';

    if (!rafId) {
      rafId = requestAnimationFrame(() => {
        handleResize();
        rafId = null;
      });
    }
  };

  const onDragEnd = () => {
    if (!isDragging) return;
    isDragging = false;
    dragMode = null;

    chartPane.classList.add('transition-all');
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
    if (tvMainChart) tvMainChart.style.pointerEvents = '';
    if (tvRsiChart) tvRsiChart.style.pointerEvents = '';

    window.removeEventListener('mousemove', onDragMove);
    window.removeEventListener('mouseup', onDragEnd);
    window.removeEventListener('touchmove', onDragMove);
    window.removeEventListener('touchend', onDragEnd);

    const rect = chartPane.getBoundingClientRect();
    const finalW = Math.round(rect.width);
    const finalH = Math.round(rect.height);

    localStorage.setItem('sangam_chart_modal_w', finalW);
    localStorage.setItem('sangam_chart_modal_h', finalH);
    localStorage.setItem('sangam_chart_modal_preset', 'custom');

    handleResize();
  };

  if (handleCorner) {
    handleCorner.addEventListener('mousedown', (e) => startDrag(e, 'corner'));
    handleCorner.addEventListener('touchstart', (e) => startDrag(e, 'corner'), { passive: false });
    handleCorner.addEventListener('dblclick', () => setChartModalSizePreset('standard'));
  }

  if (handleRight) {
    handleRight.addEventListener('mousedown', (e) => startDrag(e, 'right'));
    handleRight.addEventListener('touchstart', (e) => startDrag(e, 'right'), { passive: false });
    handleRight.addEventListener('dblclick', () => setChartModalSizePreset('standard'));
  }
}

function setupPredictiveSearch() {
  const input = document.getElementById('manual-stock-input');
  const dropdown = document.getElementById('stock-autocomplete-dropdown');
  const btnSearch = document.getElementById('btn-manual-stock-search');
  if (!input || !dropdown) return;

  let activeIndex = -1;
  let currentSuggestions = [];
  let debounceTimer = null;

  const closeDropdown = () => {
    dropdown.classList.add('hidden');
    dropdown.innerHTML = '';
    activeIndex = -1;
    currentSuggestions = [];
  };

  const renderDropdown = (items) => {
    currentSuggestions = items;
    activeIndex = -1;
    if (!items || items.length === 0) {
      closeDropdown();
      return;
    }

    dropdown.innerHTML = items.map((item, idx) => `
      <div class="stock-suggestion-item px-3.5 py-2.5 cursor-pointer hover:bg-blue-600/20 transition-colors flex items-center justify-between gap-2 text-left select-none" data-index="${idx}">
        <div class="min-w-0 flex-1">
          <div class="flex items-center gap-2">
            <span class="font-bold font-mono text-slate-100 text-xs tracking-tight">${item.symbol}</span>
            ${typeof getStockInfoButtonHtml === 'function' ? getStockInfoButtonHtml(item.symbol, item.name) : ''}
            ${item.exchange && item.exchange !== 'NSE' ? `<span class="text-[9px] px-1 py-0.2 rounded bg-blue-500/15 text-blue-400 font-mono font-semibold">${item.exchange}</span>` : ''}
            ${getFnoBadgeHtml(item.symbol)}
            ${getCircuitBadgeHtml(item.symbol)}
          </div>
          <div class="text-[11px] text-slate-400 truncate mt-0.5">${item.name || item.symbol}</div>
        </div>
        <i data-lucide="arrow-up-right" class="w-3.5 h-3.5 text-slate-500 shrink-0"></i>
      </div>
    `).join('');

    lucide.createIcons();
    dropdown.classList.remove('hidden');

    dropdown.querySelectorAll('.stock-suggestion-item').forEach(itemEl => {
      itemEl.addEventListener('mousedown', (e) => {
        e.preventDefault();
        const idx = parseInt(itemEl.dataset.index, 10);
        const chosen = currentSuggestions[idx];
        if (chosen) {
          input.value = chosen.symbol;
          closeDropdown();
          selectStock({ symbol: chosen.symbol, name: chosen.name });
        }
      });
    });
  };

  const highlightActive = () => {
    const itemEls = dropdown.querySelectorAll('.stock-suggestion-item');
    itemEls.forEach((itemEl, idx) => {
      if (idx === activeIndex) {
        itemEl.classList.add('bg-blue-600/30', 'border-l-2', 'border-blue-500');
        itemEl.scrollIntoView({ block: 'nearest' });
      } else {
        itemEl.classList.remove('bg-blue-600/30', 'border-l-2', 'border-blue-500');
      }
    });
  };

  const fetchSuggestions = async (query) => {
    const q = (query || '').trim().toUpperCase();
    if (!q) {
      closeDropdown();
      return;
    }

    const localMatches = (state.exploreStocks || [])
      .filter(s => (s.symbol || '').toUpperCase().includes(q) || (s.name || '').toUpperCase().includes(q))
      .slice(0, 6)
      .map(s => ({ symbol: s.symbol, name: s.name, exchange: 'NSE' }));

    if (localMatches.length > 0) {
      renderDropdown(localMatches);
    }

    try {
      const res = await fetch(`/api/stocks/search?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.results) && data.results.length > 0) {
        const combined = [...data.results];
        localMatches.forEach(lm => {
          if (!combined.some(c => c.symbol === lm.symbol)) {
            combined.push(lm);
          }
        });
        renderDropdown(combined.slice(0, 8));
      } else if (localMatches.length === 0) {
        closeDropdown();
      }
    } catch (err) {
      console.warn('Autocomplete fetch error:', err);
    }
  };

  input.addEventListener('input', (e) => {
    const val = e.target.value;
    clearTimeout(debounceTimer);
    if (!val.trim()) {
      closeDropdown();
      return;
    }
    debounceTimer = setTimeout(() => {
      fetchSuggestions(val);
    }, 120);
  });

  // Focus event: show suggestions if input already has text & auto-select all text
  input.addEventListener('focus', () => {
    try { input.select(); } catch (err) {}
    if (input.value.trim().length >= 1) {
      fetchSuggestions(input.value);
    }
  });

  // Click event: always select the entire stock text so user can immediately type to replace it
  input.addEventListener('click', () => {
    try { input.select(); } catch (err) {}
  });

  input.addEventListener('keydown', (e) => {
    if (dropdown.classList.contains('hidden') || currentSuggestions.length === 0) {
      if (e.key === 'Enter') {
        const raw = input.value.trim().toUpperCase();
        if (raw) {
          closeDropdown();
          selectStock({ symbol: raw, name: raw });
        }
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activeIndex = (activeIndex + 1) % currentSuggestions.length;
      highlightActive();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activeIndex = (activeIndex - 1 + currentSuggestions.length) % currentSuggestions.length;
      highlightActive();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < currentSuggestions.length) {
        const chosen = currentSuggestions[activeIndex];
        input.value = chosen.symbol;
        closeDropdown();
        selectStock({ symbol: chosen.symbol, name: chosen.name });
      } else {
        const raw = input.value.trim().toUpperCase();
        if (raw) {
          closeDropdown();
          selectStock({ symbol: raw, name: raw });
        }
      }
    } else if (e.key === 'Escape') {
      closeDropdown();
    }
  });

  if (btnSearch) {
    btnSearch.addEventListener('click', () => {
      const raw = input.value.trim().toUpperCase();
      if (raw) {
        closeDropdown();
        selectStock({ symbol: raw, name: raw });
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (!document.getElementById('manual-search-wrapper')?.contains(e.target)) {
      closeDropdown();
    }
  });
}

function updatePivotLines() {
  const { candles } = state.charts.series;
  if (!candles) return;

  if (state.charts.pivotLines && state.charts.pivotLines.length > 0) {
    state.charts.pivotLines.forEach(line => {
      try { candles.removePriceLine(line); } catch (e) {}
    });
    state.charts.pivotLines = [];
  }

  if (!state.toggles.pivots || !state.currentStockData?.pivotPoints) return;

  const { p, r1, s1 } = state.currentStockData.pivotPoints;
  const pWidth = Number(state.lineWidths?.pivots || 1.2);

  state.charts.pivotLines = [
    candles.createPriceLine({ price: p, color: '#06b6d4', lineWidth: pWidth, lineStyle: 2, axisLabelVisible: true, title: `P ${p}` }),
    candles.createPriceLine({ price: r1, color: '#f97316', lineWidth: pWidth, lineStyle: 2, axisLabelVisible: true, title: `R1 ${r1}` }),
    candles.createPriceLine({ price: s1, color: '#10b981', lineWidth: pWidth, lineStyle: 2, axisLabelVisible: true, title: `S1 ${s1}` })
  ];
}

function calculateAnchoredVwap(candles, anchorTime) {
  if (!Array.isArray(candles) || candles.length === 0 || !anchorTime) return [];

  const startIndex = candles.findIndex(c => {
    if (typeof c.time === 'number' && typeof anchorTime === 'number') return c.time >= anchorTime;
    if (typeof c.time === 'string' && typeof anchorTime === 'string') return c.time >= anchorTime;
    if (typeof c.time === 'object' && typeof anchorTime === 'object') {
      return (c.time.year > anchorTime.year) ||
             (c.time.year === anchorTime.year && c.time.month > anchorTime.month) ||
             (c.time.year === anchorTime.year && c.time.month === anchorTime.month && c.time.day >= anchorTime.day);
    }
    return String(c.time) >= String(anchorTime);
  });

  if (startIndex === -1) return [];

  let cumVolume = 0;
  let cumVolPrice = 0;
  const result = [];

  for (let i = startIndex; i < candles.length; i++) {
    const c = candles[i];
    const typicalPrice = (c.high + c.low + c.close) / 3;
    const vol = (typeof c.volume === 'number' && c.volume > 0) ? c.volume : 1000;
    cumVolume += vol;
    cumVolPrice += (typicalPrice * vol);
    const vwapVal = cumVolume > 0 ? Number((cumVolPrice / cumVolume).toFixed(2)) : c.close;
    result.push({ time: c.time, value: vwapVal });
  }

  return result;
}

let saveDrawingsTimeout = null;
function saveDrawingsToServer() {
  if (!state.token && !state.user) return;
  if (saveDrawingsTimeout) clearTimeout(saveDrawingsTimeout);
  saveDrawingsTimeout = setTimeout(async () => {
    try {
      await fetch('/api/user/drawings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify({ drawings: state.drawings || {} })
      });
    } catch (e) {}
  }, 400);
}

function handleChartClick(param) {
  const currentSymbol = state.selectedStock?.symbol;
  if (!currentSymbol || !state.currentStockData?.candles) return;

  if (!state.drawings[currentSymbol]) {
    state.drawings[currentSymbol] = { avwaps: [], hlines: [] };
  }
  if (!Array.isArray(state.drawings[currentSymbol].avwaps)) {
    state.drawings[currentSymbol].avwaps = [];
  }
  if (!Array.isArray(state.drawings[currentSymbol].hlines)) {
    state.drawings[currentSymbol].hlines = [];
  }

  if (state.activeDrawingTool === 'avwap') {
    if (!param.time) return;
    const anchorTime = param.time;
    
    const exists = state.drawings[currentSymbol].avwaps.some(t => {
      if (typeof t === 'object' && typeof anchorTime === 'object') {
        return t.year === anchorTime.year && t.month === anchorTime.month && t.day === anchorTime.day;
      }
      return String(t) === String(anchorTime);
    });

    if (!exists) {
      state.drawings[currentSymbol].avwaps.push(anchorTime);
    }

    renderPersistedDrawings();
    saveDrawingsToServer();
    
    let dateStr = anchorTime;
    if (typeof anchorTime === 'number') {
      const d = new Date(anchorTime * 1000);
      dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
    } else if (typeof anchorTime === 'object' && anchorTime.year) {
      dateStr = `${anchorTime.day}/${anchorTime.month}/${anchorTime.year}`;
    }
    showToast(`⚓ Anchored VWAP added from ${dateStr}!`, 'success');
    state.activeDrawingTool = null;
    updateAvwapWidgetUI();
    return;
  }

  if (!state.activeDrawingTool && param.point && state.charts.series?.candles) {
    const { candles } = state.charts.series;

    if (param.time && state.drawings[currentSymbol].avwaps.length > 0) {
      const avwaps = state.drawings[currentSymbol].avwaps;
      for (let i = avwaps.length - 1; i >= 0; i--) {
        const anchorTime = avwaps[i];
        const avwapData = calculateAnchoredVwap(state.currentStockData.candles, anchorTime);
        const matchPt = avwapData.find(d => {
          if (typeof d.time === 'object' && typeof param.time === 'object') {
            return d.time.year === param.time.year && d.time.month === param.time.month && d.time.day === param.time.day;
          }
          return String(d.time) === String(param.time);
        });

        if (matchPt && typeof matchPt.value === 'number') {
          const lineY = candles.priceToCoordinate(matchPt.value);
          if (lineY !== null && Math.abs(param.point.y - lineY) <= 14) {
            const removedAnchor = avwaps.splice(i, 1)[0];
            renderPersistedDrawings();
            saveDrawingsToServer();
            
            let dateStr = removedAnchor;
            if (typeof removedAnchor === 'number') {
              const d = new Date(removedAnchor * 1000);
              dateStr = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
            } else if (typeof removedAnchor === 'object' && removedAnchor.year) {
              dateStr = `${removedAnchor.day}/${removedAnchor.month}/${removedAnchor.year}`;
            }
            showToast(`🗑️ Anchored VWAP from ${dateStr} deleted`, 'info');
            return;
          }
        }
      }
    }

    if (state.drawings[currentSymbol].hlines.length > 0) {
      const hlines = state.drawings[currentSymbol].hlines;
      for (let i = hlines.length - 1; i >= 0; i--) {
        const price = hlines[i];
        const lineY = candles.priceToCoordinate(price);
        if (lineY !== null && Math.abs(param.point.y - lineY) <= 10) {
          hlines.splice(i, 1);
          renderPersistedDrawings();
          saveDrawingsToServer();
          showToast(`🗑️ Horizontal Line at ₹${price.toLocaleString('en-IN')} deleted`, 'info');
          return;
        }
      }
    }
  }
}

function handleAltHShortcut() {
  const currentSymbol = state.selectedStock?.symbol;
  if (!currentSymbol || !state.charts.series.candles) return;

  const price = state.lastCrosshairPrice || state.currentStockData?.ltp;
  if (!price || isNaN(price)) {
    showToast('Hover over chart to position Horizontal Line', 'info');
    return;
  }

  if (!state.drawings[currentSymbol]) {
    state.drawings[currentSymbol] = { avwaps: [], hlines: [] };
  }
  if (!state.drawings[currentSymbol].hlines) {
    state.drawings[currentSymbol].hlines = [];
  }

  state.drawings[currentSymbol].hlines.push(price);
  renderPersistedDrawings();
  saveDrawingsToServer();
  showToast(`─ Horizontal Line placed at ₹${price.toLocaleString('en-IN')}`, 'success');
}

function toggleAvwapAnchorMode() {
  state.activeDrawingTool = (state.activeDrawingTool === 'avwap') ? null : 'avwap';
  updateAvwapWidgetUI();
  if (state.activeDrawingTool === 'avwap') {
    showToast('Click on any candle to anchor VWAP', 'info');
  }
}

function updateAvwapWidgetUI() {
  const currentSymbol = state.selectedStock?.symbol;
  const stockDrawings = (currentSymbol && state.drawings[currentSymbol]) ? state.drawings[currentSymbol] : { avwaps: [], hlines: [] };
  const avwapCount = (stockDrawings.avwaps && Array.isArray(stockDrawings.avwaps)) ? stockDrawings.avwaps.length : 0;

  const btnFloatingAvwap = document.getElementById('btn-floating-avwap');
  const floatingAvwapDivider = document.getElementById('floating-avwap-divider');
  const floatingAvwapStatus = document.getElementById('floating-avwap-status');
  const btnFloatingAvwapClear = document.getElementById('btn-floating-avwap-clear');

  if (state.activeDrawingTool === 'avwap') {
    if (btnFloatingAvwap) btnFloatingAvwap.classList.add('text-purple-400', 'animate-pulse');
  } else {
    if (btnFloatingAvwap) btnFloatingAvwap.classList.remove('text-purple-400', 'animate-pulse');
  }

  if (avwapCount > 0) {
    let anchorText = '';
    if (avwapCount === 1) {
      const firstAnchor = stockDrawings.avwaps[0];
      if (typeof firstAnchor === 'number') {
        const d = new Date(firstAnchor * 1000);
        anchorText = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
      } else if (typeof firstAnchor === 'object' && firstAnchor.year) {
        anchorText = `${firstAnchor.day}/${firstAnchor.month}`;
      } else {
        anchorText = String(firstAnchor);
      }
    } else {
      anchorText = `(${avwapCount})`;
    }

    if (floatingAvwapDivider) floatingAvwapDivider.classList.remove('hidden');
    if (floatingAvwapStatus) {
      floatingAvwapStatus.classList.remove('hidden');
      floatingAvwapStatus.textContent = anchorText;
      floatingAvwapStatus.title = avwapCount > 1 ? `${avwapCount} Anchored VWAPs plotted` : `Anchored from ${anchorText}`;
    }
    if (btnFloatingAvwapClear) {
      btnFloatingAvwapClear.classList.remove('hidden');
      btnFloatingAvwapClear.title = avwapCount > 1 ? `Clear all ${avwapCount} Anchored VWAPs` : 'Remove Anchored VWAP';
    }
  } else {
    if (floatingAvwapDivider) floatingAvwapDivider.classList.add('hidden');
    if (floatingAvwapStatus) floatingAvwapStatus.classList.add('hidden');
    if (btnFloatingAvwapClear) btnFloatingAvwapClear.classList.add('hidden');
  }

  if (typeof lucide !== 'undefined') {
    try { lucide.createIcons(); } catch (e) {}
  }
}

function clearStockAvwaps() {
  const currentSymbol = state.selectedStock?.symbol;
  if (currentSymbol && state.drawings[currentSymbol]) {
    state.drawings[currentSymbol].avwaps = [];
  }
  renderPersistedDrawings();
  saveDrawingsToServer();
  updateAvwapWidgetUI();
  showToast('All Anchored VWAPs removed', 'info');
}

function renderPersistedDrawings() {
  const currentSymbol = state.selectedStock?.symbol;
  const { candles } = state.charts.series;
  if (!candles || !state.currentStockData?.candles || !state.charts.main) return;

  if (state.activeDrawingSeries.avwaps && state.activeDrawingSeries.avwaps.length > 0) {
    state.activeDrawingSeries.avwaps.forEach(series => {
      try { state.charts.main.removeSeries(series); } catch (e) {}
    });
    state.activeDrawingSeries.avwaps = [];
  }

  if (state.activeDrawingSeries.hlines && state.activeDrawingSeries.hlines.length > 0) {
    state.activeDrawingSeries.hlines.forEach(line => {
      try { candles.removePriceLine(line); } catch (e) {}
    });
    state.activeDrawingSeries.hlines = [];
  }

  const stockDrawings = state.drawings[currentSymbol] || { avwaps: [], hlines: [] };
  const avwapColors = ['#a855f7', '#ec4899', '#06b6d4', '#10b981', '#f59e0b'];

  (stockDrawings.avwaps || []).forEach((anchorTime, idx) => {
    const avwapData = calculateAnchoredVwap(state.currentStockData.candles, anchorTime);
    if (avwapData.length > 0) {
      const color = state.colors.avwap || avwapColors[idx % avwapColors.length];
      const avSeries = state.charts.main.addLineSeries({
        color: color,
        lineWidth: Number(state.lineWidths?.avwap || 2),
        title: '',
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false
      });
      avSeries.setData(avwapData);
      state.activeDrawingSeries.avwaps.push(avSeries);
    }
  });

  (stockDrawings.hlines || []).forEach(price => {
    const pLine = candles.createPriceLine({
      price: price,
      color: '#f59e0b',
      lineWidth: 1.5,
      lineStyle: 2,
      axisLabelVisible: true,
      title: `H ${price}`
    });
    state.activeDrawingSeries.hlines.push(pLine);
  });

  updateAvwapWidgetUI();
}

function cancelActiveDrawingTool() {
  state.activeDrawingTool = null;
  updateAvwapWidgetUI();
}

function adjustStockInputWidth() {
  const input = document.getElementById('manual-stock-input');
  if (!input) return;
  const val = (input.value || '').trim();
  const len = Math.max(val.length + 3, 11);
  const clamped = Math.min(len, 32);
  input.style.width = `${clamped}ch`;
}

function getActiveModalStocksList() {
  if (state.activeModalStockList && state.activeModalStockList.length > 0) {
    return state.activeModalStockList;
  }
  if (state.exploreFilteredStocks && state.exploreFilteredStocks.length > 0) {
    return state.exploreFilteredStocks;
  }
  if (state.activeSectorModalData?.stocks && state.activeSectorModalData.stocks.length > 0) {
    return state.activeSectorModalData.stocks;
  }
  return [];
}

function navigateStock(direction) {
  const list = getActiveModalStocksList();
  if (!list || list.length === 0) {
    showToast('No stocks in current list to navigate', 'warning');
    return;
  }

  const currentSym = state.selectedStock?.symbol;
  const currentIndex = list.findIndex(s => s.symbol === currentSym);

  let targetIndex = 0;
  if (direction > 0) {
    targetIndex = currentIndex === -1 ? 0 : (currentIndex + 1 >= list.length ? 0 : currentIndex + 1);
  } else {
    targetIndex = currentIndex === -1 ? 0 : (currentIndex - 1 < 0 ? list.length - 1 : currentIndex - 1);
  }

  if (targetIndex >= 0 && targetIndex < list.length) {
    const nextStock = list[targetIndex];
    selectStock(nextStock);
  }
}

function setupKeyboardNavigation() {
  window.addEventListener('keydown', (e) => {
    const modal = document.getElementById('stock-chart-modal');
    if (!modal || modal.classList.contains('hidden')) return;

    const tag = document.activeElement?.tagName?.toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select') {
      if (e.key === 'Escape') {
        document.activeElement.blur();
        cancelActiveDrawingTool();
      }
      return;
    }

    if (e.key === 'Escape') {
      if (state.activeDrawingTool) {
        cancelActiveDrawingTool();
      } else {
        closeStockChartModal();
      }
      return;
    }

    if (e.altKey && (e.key === 'h' || e.key === 'H')) {
      e.preventDefault();
      handleAltHShortcut();
      return;
    }

    if (e.key === 'ArrowDown' || e.key === 'j') {
      e.preventDefault();
      navigateStock(1);
    } else if (e.key === 'ArrowUp' || e.key === 'k') {
      e.preventDefault();
      navigateStock(-1);
    }
  });
}

function updateDefaultLegend() {
  const legend = document.getElementById('chart-ohlcv-legend');
  if (!legend) return;
  if (!state.currentStockData || !state.currentStockData.candles) {
    legend.innerHTML = '<span>Select a stock to view candlestick chart</span>';
    return;
  }
  const last = state.currentStockData.candles[state.currentStockData.candles.length - 1];
  if (last) {
    const isUp = last.close >= last.open;
    const chgColor = isUp ? 'text-emerald-400' : 'text-rose-400';
    
    let formattedTime = last.time;
    if (typeof last.time === 'number') {
      const d = new Date(last.time * 1000);
      const dateStr = d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
      const timeStr = d.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
      formattedTime = `${dateStr} ${timeStr}`;
    }

    legend.innerHTML = `
      <span class="text-slate-400 font-semibold">${formattedTime}</span>
      <span>O: <strong class="text-slate-200">${last.open?.toFixed(2)}</strong></span>
      <span>H: <strong class="text-slate-200">${last.high?.toFixed(2)}</strong></span>
      <span>L: <strong class="text-slate-200">${last.low?.toFixed(2)}</strong></span>
      <span>C: <strong class="${chgColor}">${last.close?.toFixed(2)}</strong></span>
      <span>Vol: <strong class="text-slate-300">${fmt.volume(last.volume)}</strong></span>
      ${state.currentStockData.latestVWAP ? `<span>VWAP: <strong class="text-yellow-400">₹${state.currentStockData.latestVWAP}</strong></span>` : ''}
      <span>RSI: <strong class="text-blue-400">${state.currentStockData.latestRSI || '--'}</strong></span>
      ${state.currentStockData.latestRsiSMA ? `<span>RSI-SMA: <strong class="text-amber-400">${state.currentStockData.latestRsiSMA}</strong></span>` : ''}
    `;

    const volBadge = document.getElementById('vol-live-badge');
    const volAvgBadge = document.getElementById('vol-avg-live-badge');
    const candleChgBadge = document.getElementById('candle-chg-badge');
    const rsiBadge = document.getElementById('rsi-live-badge');
    const rsiSmaBadge = document.getElementById('rsi-sma-live-badge');

    if (volBadge) volBadge.textContent = fmt.volume(last.volume);
    const lastVolAvg = state.currentStockData.volAvg9?.[state.currentStockData.volAvg9.length - 1]?.value;
    if (volAvgBadge) volAvgBadge.textContent = lastVolAvg ? fmt.volume(lastVolAvg) : '--';
    if (candleChgBadge) {
      const candles = state.currentStockData.candles;
      const lastIdx = candles.length - 1;
      let chgPercent = 0;
      if (lastIdx > 0 && candles[lastIdx - 1]?.close) {
        const prevClose = candles[lastIdx - 1].close;
        chgPercent = Number((((last.close - prevClose) / prevClose) * 100).toFixed(2));
      } else if (last.open) {
        chgPercent = Number((((last.close - last.open) / last.open) * 100).toFixed(2));
      }
      const isUp = chgPercent >= 0;
      candleChgBadge.textContent = (isUp ? '+' : '') + chgPercent.toFixed(2) + '%';
      candleChgBadge.className = isUp ? 'font-bold text-emerald-400' : 'font-bold text-rose-400';
    }
    if (rsiBadge) rsiBadge.textContent = state.currentStockData.latestRSI || '--';
    if (rsiSmaBadge) rsiSmaBadge.textContent = state.currentStockData.latestRsiSMA || '--';
  }
}

let chartAbortController = null;

function applyChartPayload(data, cleanSymbol) {
  if (Array.isArray(data.candles)) {
    data.candles = data.candles.filter(c => {
      if (!c) return false;
      if ((!state.activeInterval || state.activeInterval === '1d') && isNSEHolidayDate(c.time)) return false;
      return !(c.volume === 0 && (c.high === c.low || Math.abs(c.high - c.low) < 0.001));
    });
  }

  state.currentStockData = data;

  // Direct synchronization: Ensure Explore table row and in-memory universe match chart modal 100%
  const expTarget = (state.exploreStocks || []).find(s => (s.symbol || '').toUpperCase() === cleanSymbol);
  if (expTarget && data) {
    if (typeof data.latestRSI === 'number') expTarget.rsi = Number(data.latestRSI.toFixed(1));
    if (typeof data.latestEMA10 === 'number') expTarget.ema10 = Number(data.latestEMA10.toFixed(2));
    if (typeof data.latestEMA20 === 'number') expTarget.ema20 = Number(data.latestEMA20.toFixed(2));
    if (typeof data.latestEMA50 === 'number') expTarget.ema50 = Number(data.latestEMA50.toFixed(2));
    if (typeof data.latestEMA150 === 'number') expTarget.ema150 = Number(data.latestEMA150.toFixed(2));
    if (typeof data.latestEMA200 === 'number') expTarget.ema200 = Number(data.latestEMA200.toFixed(2));
    if (data.ltp) {
      expTarget.ltp = data.ltp;
      expTarget.price = data.ltp;
    }
    expTarget.aboveEma10 = expTarget.ema10 != null && expTarget.ltp != null ? (expTarget.ltp >= expTarget.ema10) : null;
    expTarget.aboveEma20 = expTarget.ema20 != null && expTarget.ltp != null ? (expTarget.ltp >= expTarget.ema20) : null;
    expTarget.aboveEma50 = expTarget.ema50 != null && expTarget.ltp != null ? (expTarget.ltp >= expTarget.ema50) : null;
    expTarget.aboveEma150 = expTarget.ema150 != null && expTarget.ltp != null ? (expTarget.ltp >= expTarget.ema150) : null;
    if (typeof updateExploreTableRowDirectly === 'function') {
      updateExploreTableRowDirectly(cleanSymbol, expTarget);
    }
  }

  const elAvatar = document.getElementById('chart-symbol-avatar');
  const elManualInput = document.getElementById('manual-stock-input');
  const elOnchartSym = document.getElementById('onchart-stock-symbol');
  const elStockLtp = document.getElementById('chart-stock-ltp');
  const elStockExchange = document.getElementById('chart-stock-exchange');
  const elStockChange = document.getElementById('chart-stock-change');
  const elStockName = document.getElementById('chart-stock-name');
  const elLinkTv = document.getElementById('link-tradingview');
  const elLinkCi = document.getElementById('link-chartink');

  if (elAvatar) elAvatar.textContent = cleanSymbol.substring(0, 3);
  if (elManualInput) elManualInput.value = cleanSymbol;
  if (elOnchartSym) elOnchartSym.textContent = cleanSymbol;
  if (elStockLtp) elStockLtp.textContent = fmt.currency(data.ltp);
  if (elStockExchange) {
    const exchHtml = (data.exchange && data.exchange !== 'NSE') ? `<span class="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-dark-bg text-slate-400 rounded border border-dark-border mr-1">${data.exchange}</span>` : '';
    elStockExchange.innerHTML = `${exchHtml}${typeof getStockInfoButtonHtml === 'function' ? getStockInfoButtonHtml(cleanSymbol, data.name, 'ml-1') : ''}${getFnoBadgeHtml(cleanSymbol, 'ml-1')}`;
  }
  
  if (elStockChange) {
    const isBull = (data.changePercent || 0) >= 0;
    elStockChange.className = `px-2 py-0.5 text-xs font-semibold rounded-md ${
      isBull ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
    }`;
    elStockChange.textContent = fmt.percent(data.changePercent);
  }

  if (elLinkTv) elLinkTv.href = `https://in.tradingview.com/chart/?symbol=${data.exchange || 'NSE'}:${cleanSymbol}`;
  if (elLinkCi) elLinkCi.href = `https://chartink.com/stocks/${cleanSymbol.toLowerCase()}.html`;

  const el52wHigh = document.getElementById('val-52w-high');
  const elAth = document.getElementById('val-ath');
  if (el52wHigh) {
    const dist52w = data.pctFrom52wHigh !== undefined ? ` (${data.pctFrom52wHigh >= 0 ? '+' : ''}${data.pctFrom52wHigh}%)` : '';
    el52wHigh.textContent = data.high52w ? `₹${data.high52w.toLocaleString('en-IN')}${dist52w}` : '--';
  }
  if (elAth) {
    const distAth = data.pctFromAth !== undefined ? ` (${data.pctFromAth >= 0 ? '+' : ''}${data.pctFromAth}%)` : '';
    elAth.textContent = data.allTimeHigh ? `₹${data.allTimeHigh.toLocaleString('en-IN')}${distAth}` : '--';
  }
  if (elStockName) elStockName.textContent = data.name || cleanSymbol;
  updateOnChartCircuitBadge(data);

  updateTimeScalesVisibility();

  if (state.charts.series.candles && data.candles) {
    state.charts.series.candles.setData(data.candles);
  }
  if (state.charts.series.ema10 && data.ema10) state.charts.series.ema10.setData(data.ema10);
  if (state.charts.series.ema20 && data.ema20) state.charts.series.ema20.setData(data.ema20);
  if (state.charts.series.ema50 && data.ema50) state.charts.series.ema50.setData(data.ema50);
  if (state.charts.series.ema150 && data.ema150) state.charts.series.ema150.setData(data.ema150);
  if (state.charts.series.ema200 && data.ema200) state.charts.series.ema200.setData(data.ema200);
  if (state.charts.series.vwap && data.vwapSeries) state.charts.series.vwap.setData(data.vwapSeries);

  if (state.charts.series.darvasTop && data.darvasBox?.topBox) {
    state.charts.series.darvasTop.setData(data.darvasBox.topBox);
  }
  if (state.charts.series.darvasBottom && data.darvasBox?.bottomBox) {
    state.charts.series.darvasBottom.setData(data.darvasBox.bottomBox);
  }

  updatePivotLines();

  if (state.charts.series.volume && data.volumeSeries) {
    state.charts.series.volume.setData(data.volumeSeries);
  }
  if (state.charts.series.volAvg && data.volAvg9) {
    state.charts.series.volAvg.setData(data.volAvg9);
  }
  updateEarningsVolumeMarkers();

  if (state.charts.series.rsi && data.rsi14) {
    state.charts.series.rsi.setData(data.rsi14);
    const rsiBadge = document.getElementById('rsi-live-badge');
    if (rsiBadge) rsiBadge.textContent = data.latestRSI || '--';
  }
  if (state.charts.series.rsiSma && data.rsiSma14) {
    state.charts.series.rsiSma.setData(data.rsiSma14);
    const rsiSmaBadge = document.getElementById('rsi-sma-live-badge');
    if (rsiSmaBadge) rsiSmaBadge.textContent = data.latestRsiSMA || '--';
  }

  renderVolumeIntelligence();
  syncChartIndicatorsWithPermissions();
  renderPersistedDrawings();

  applyActiveRangeZoom();
  syncChartPriceScales();
  setTimeout(syncChartPriceScales, 50);

  if (elManualInput) {
    elManualInput.value = cleanSymbol;
    adjustStockInputWidth();
  }
  
  updateDefaultVolumeBadges();
}

async function triggerBackgroundHistoryLoading(cleanSymbol, currentData, signal) {
  try {
    const oldestCandle = currentData.candles ? currentData.candles[0] : null;
    if (!oldestCandle || !oldestCandle.time) return;

    const bgRes = await fetch(`/api/stocks/${encodeURIComponent(cleanSymbol)}/history?interval=1d&range=2y&before=${encodeURIComponent(oldestCandle.time)}`, { signal });
    const bgData = await bgRes.json();

    if (!bgRes.ok || !bgData.success || !Array.isArray(bgData.candles) || bgData.candles.length === 0) {
      return;
    }

    // Verify user hasn't switched stocks
    const activeSym = (state.selectedStock?.symbol || state.currentStockData?.symbol || '').toUpperCase();
    if (activeSym !== cleanSymbol) return;

    // Merge older candles with current dataset
    const mergedCandles = window.CandleCache 
      ? CandleCache.mergeCandles(currentData.candles, bgData.candles)
      : [...bgData.candles, ...currentData.candles];

    const addedBars = Math.max(0, mergedCandles.length - (currentData.candles ? currentData.candles.length : 0));

    const indicators = window.CandleCache
      ? CandleCache.computeIndicators(mergedCandles)
      : {};

    const fullData = {
      ...currentData,
      candles: mergedCandles,
      candlesCount: mergedCandles.length,
      ...indicators
    };

    // Capture user's viewport state: check if they manually scrolled back into history
    const timeScale = state.charts.main ? state.charts.main.timeScale() : (state.charts.chart ? state.charts.chart.timeScale() : null);
    const visibleRange = timeScale ? timeScale.getVisibleLogicalRange() : null;
    const isAtRightEdge = !visibleRange || (visibleRange.to >= (currentData.candles ? currentData.candles.length - 8 : 0));

    // Seamlessly apply complete 3-year data payload: updates series, volume intelligence, markers, and preserves viewport
    applyChartPayload(fullData, cleanSymbol);

    // If user was actively viewing an older historical section, preserve their exact view window
    if (timeScale && visibleRange && !isAtRightEdge && addedBars > 0) {
      try {
        timeScale.setVisibleLogicalRange({
          from: visibleRange.from + addedBars,
          to: visibleRange.to + addedBars
        });
        if (state.charts.rsi) {
          state.charts.rsi.timeScale().setVisibleLogicalRange({
            from: visibleRange.from + addedBars,
            to: visibleRange.to + addedBars
          });
        }
      } catch (_) {}
    }

    // Persist complete 3-year dataset to browser IndexedDB
    if (window.CandleCache) {
      CandleCache.set(cleanSymbol, '1d', fullData);
    }
  } catch (err) {
    if (err.name === 'AbortError') return;
    console.warn('[Chart] Background history sync notice:', err.message);
  }
}

async function loadStockChart(rawSymbol) {
  if (!rawSymbol) return;
  const cleanSymbol = rawSymbol.trim().toUpperCase();

  // Cancel prior in-flight chart request
  if (chartAbortController) {
    try { chartAbortController.abort(); } catch (_) {}
  }
  chartAbortController = new AbortController();
  const signal = chartAbortController.signal;

  // Clear prior measurement on stock switch
  

  // 1. Instant Cache Check (<15ms)
  let renderedFromCache = false;
  let cachedPayload = null;
  if (window.CandleCache) {
    try {
      const cached = await CandleCache.get(cleanSymbol, state.activeInterval);
      if (cached && cached.candles && cached.candles.length > 0) {
        cachedPayload = cached;
        applyChartPayload(cached, cleanSymbol);
        renderedFromCache = true;
        pollActiveStockLiveQuote();

        // If we already have the full dataset in cache (>= 450 candles for 1d, or intraday),
        // we already rendered instantly from cache! Do not overwrite with truncated 1y data!
        const isFresh = typeof CandleCache.isFresh === 'function' ? CandleCache.isFresh(cached, state.activeInterval) : false;
        if (isFresh && (state.activeInterval !== '1d' || cached.candles.length >= 450)) {
          const loadingOverlay = document.getElementById('chart-loading-overlay');
          if (loadingOverlay) {
            loadingOverlay.classList.remove('flex');
            loadingOverlay.classList.add('hidden');
          }
          return;
        }
      }
    } catch (_) {}
  }

  const loadingOverlay = document.getElementById('chart-loading-overlay');
  if (!renderedFromCache && loadingOverlay) {
    loadingOverlay.classList.remove('hidden');
    loadingOverlay.classList.add('flex');
  }

  try {
    // 2. Initial Progressive Fetch: 1 year (~250 trading candles) for instant render
    const reqRange = state.activeInterval === '1d' ? '1y' : (state.activeRange || '2y');
    const res = await fetch(`/api/stocks/${encodeURIComponent(cleanSymbol)}/history?interval=${state.activeInterval}&range=${reqRange}`, { signal });
    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Historical data not available for this stock');
    }

    // Ignore late responses if stock selection changed
    if (state.selectedStock && state.selectedStock.symbol && state.selectedStock.symbol.toUpperCase() !== cleanSymbol) {
      return;
    }

    let fullPayload = data;
    if (cachedPayload && Array.isArray(cachedPayload.candles) && cachedPayload.candles.length > data.candles.length && window.CandleCache) {
      const mergedCandles = CandleCache.mergeCandles(data.candles, cachedPayload.candles);
      const indicators = CandleCache.computeIndicators(mergedCandles);
      fullPayload = {
        ...data,
        candles: mergedCandles,
        ...indicators
      };
    }

    applyChartPayload(fullPayload, cleanSymbol);

    if (window.CandleCache) {
      CandleCache.set(cleanSymbol, state.activeInterval, fullPayload);
    }

    // Trigger immediate live quote verification for the chart
    pollActiveStockLiveQuote();

    // 3. Progressive Background History: fetch preceding 2 years without blocking
    if (state.activeInterval === '1d' && fullPayload.candles && fullPayload.candles.length < 450 && fullPayload.candles.length > 0) {
      triggerBackgroundHistoryLoading(cleanSymbol, fullPayload, signal);
    }

  } catch (err) {
    if (err.name === 'AbortError') return;
    if (!renderedFromCache) {
      showToast(`Chart error for ${cleanSymbol}: ${err.message}`, 'error');
    }
  } finally {
    if (loadingOverlay) {
      loadingOverlay.classList.remove('flex');
      loadingOverlay.classList.add('hidden');
    }
  }
}

function startActiveChartLiveTicker() {
  if (activeChartTickerInterval) clearInterval(activeChartTickerInterval);
  activeChartTickerInterval = setInterval(() => {
    pollActiveStockLiveQuote();
  }, 4000);
}

async function pollActiveStockLiveQuote() {
  const sym = state.selectedStock?.symbol;
  if (!sym || !state.currentStockData?.candles) return;

  try {
    const cleanSym = sym.toUpperCase().replace(/\.(NS|BO)$/, '');
    const res = await fetch(`/api/fno/live-quotes?symbols=${encodeURIComponent(cleanSym)}`);
    const data = await res.json();
    const q = data.quotes?.[cleanSym];
    if (!q || !q.price) return;

    const oldPrice = state.currentStockData.ltp;
    const newPrice = q.price;
    const newChange = q.changePercent != null ? q.changePercent : state.currentStockData.changePercent;

    state.currentStockData.ltp = newPrice;
    state.currentStockData.changePercent = newChange;

    const elStockLtp = document.getElementById('chart-stock-ltp');
    const elStockChange = document.getElementById('chart-stock-change');

    if (elStockLtp) {
      elStockLtp.textContent = fmt.currency(newPrice);
      if (oldPrice && oldPrice !== newPrice) {
        const isUp = newPrice > oldPrice;
        elStockLtp.style.color = isUp ? '#10b981' : '#ef4444';
        setTimeout(() => { if (elStockLtp) elStockLtp.style.color = ''; }, 1200);
      }
    }

    if (elStockChange) {
      const isBull = newChange >= 0;
      elStockChange.className = `px-2 py-0.5 text-xs font-semibold rounded-md ${
        isBull ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
      }`;
      elStockChange.textContent = fmt.percent(newChange);
    }

    const candles = state.currentStockData.candles;
    if (candles && candles.length > 0 && state.charts.series.candles) {
      const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      let lastC = candles[candles.length - 1];
      const isDaily = (!state.activeInterval || state.activeInterval === '1d');

      // Only create provisional daily candle during active weekday trading session (09:15-15:30 IST)
      const istNow = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
      const istDay = istNow.getDay();
      const istMins = istNow.getHours() * 60 + istNow.getMinutes();
      const isMarketSession = (istDay >= 1 && istDay <= 5) && (istMins >= 555 && istMins <= 930);

      if (isDaily && lastC.time !== todayIST && isMarketSession) {
        lastC = {
          time: todayIST,
          open: newPrice,
          high: Math.max(newPrice, Number(q.dayHigh || newPrice)),
          low: Math.min(newPrice, Number(q.dayLow || newPrice)),
          close: newPrice,
          volume: Number(q.volume || 0)
        };
        candles.push(lastC);
      } else if (lastC.time === todayIST || !isDaily) {
        lastC = { ...lastC };
        lastC.close = newPrice;
        lastC.high = Math.max(lastC.high, newPrice, Number(q.dayHigh || newPrice));
        lastC.low = Math.min(lastC.low, newPrice, Number(q.dayLow || newPrice));
        if (q.volume) lastC.volume = Math.max(lastC.volume || 0, Number(q.volume));
        candles[candles.length - 1] = lastC;
      }

      try {
        state.charts.series.candles.update(lastC);

        if (state.charts.series.volume) {
          state.charts.series.volume.update({
            time: lastC.time,
            value: lastC.volume || 0,
            color: lastC.close >= lastC.open ? 'rgba(16, 185, 129, 0.65)' : 'rgba(239, 68, 68, 0.65)'
          });
        }

        if (isDaily && window.CandleCache) {
          const p10 = CandleCache.calcProvisionalEMA(newPrice, state.currentStockData.latestEMA10, 10);
          const p20 = CandleCache.calcProvisionalEMA(newPrice, state.currentStockData.latestEMA20, 20);
          const p50 = CandleCache.calcProvisionalEMA(newPrice, state.currentStockData.latestEMA50, 50);
          const p150 = CandleCache.calcProvisionalEMA(newPrice, state.currentStockData.latestEMA150, 150);
          const p200 = CandleCache.calcProvisionalEMA(newPrice, state.currentStockData.latestEMA200, 200);

          if (state.charts.series.ema10) state.charts.series.ema10.update({ time: lastC.time, value: p10 });
          if (state.charts.series.ema20) state.charts.series.ema20.update({ time: lastC.time, value: p20 });
          if (state.charts.series.ema50) state.charts.series.ema50.update({ time: lastC.time, value: p50 });
          if (state.charts.series.ema150) state.charts.series.ema150.update({ time: lastC.time, value: p150 });
          if (state.charts.series.ema200) state.charts.series.ema200.update({ time: lastC.time, value: p200 });
        }
      } catch (e) {}
    }

    updateDefaultLegend();
  } catch (err) {}
}

function selectStock(stock) {
  if (!stock) return;
  state.selectedStock = stock;
  const input = document.getElementById('manual-stock-input');
  if (input) {
    input.value = stock.symbol;
    adjustStockInputWidth();
  }
  const nameEl = document.getElementById('chart-stock-name');
  if (nameEl) nameEl.textContent = stock.name || stock.symbol;
  updateOnChartCircuitBadge(stock);
  loadStockChart(stock.symbol);
  renderChartWatchlistDropdown(stock.symbol);
}

function openStockChartModal(symbol, name, stockList) {
  if (!symbol) return;
  const cleanSym = symbol.trim().toUpperCase();

  if (Array.isArray(stockList) && stockList.length > 0) {
    state.activeModalStockList = stockList;
  }

  const modal = document.getElementById('stock-chart-modal');
  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.body.style.overflow = 'hidden';
  }

  // Load fresh indicator preferences & styles from user settings / main chart
  loadSavedIndicatorPreferences();

  if (!state.charts.main) {
    initNativeCharts();
    initIndicatorToggles();
    initChartControls();
  }

  // Ensure current series visibility and styles match user preferences
  if (state.charts?.series) {
    applyLoadedIndicatorPreferences({
      toggles: state.toggles,
      colors: state.colors,
      lineWidths: state.lineWidths,
      volIntelSettings: state.volIntelSettings,
      chartTheme: state.chartTheme,
      pivotType: state.pivotType
    });
  }

  restoreChartModalSize();

  state.selectedStock = { symbol: cleanSym, name: name || cleanSym };
  loadStockChart(cleanSym);
  renderChartWatchlistDropdown(cleanSym);

  setTimeout(() => {
    handleResize();
    applyActiveRangeZoom();
  }, 50);

  startActiveChartLiveTicker();
}

function closeStockChartModal() {
  const modal = document.getElementById('stock-chart-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    document.body.style.overflow = '';
  }
  if (activeChartTickerInterval) {
    clearInterval(activeChartTickerInterval);
    activeChartTickerInterval = null;
  }
}

function renderChartWatchlistDropdown(symbol) {
  const checklist = document.getElementById('chart-watchlist-checklist');
  const toggleBtn = document.getElementById('btn-chart-watchlist-toggle');

  if (symbol && toggleBtn) {
    const isSaved = (state.watchlists || []).some(wl => (wl.stocks || []).includes(symbol));
    if (isSaved) {
      toggleBtn.className = 'px-2.5 py-1 rounded-lg bg-amber-500 text-black border border-amber-400 shadow-sm transition-all cursor-pointer select-none flex items-center gap-1.5 font-sans font-semibold text-[11px]';
      toggleBtn.innerHTML = `<i data-lucide="star" class="w-3.5 h-3.5 fill-black text-black"></i><span>Watchlist</span>`;
      toggleBtn.title = `${symbol} is saved in your watchlist (Click to manage)`;
    } else {
      toggleBtn.className = 'px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500 text-amber-400 hover:text-black border border-amber-500/30 shadow-sm transition-all cursor-pointer select-none flex items-center gap-1.5 font-sans font-semibold text-[11px]';
      toggleBtn.innerHTML = `<i data-lucide="star" class="w-3.5 h-3.5 fill-none text-amber-400"></i><span>Watchlist</span>`;
      toggleBtn.title = `Add ${symbol} to watchlist`;
    }
    lucide.createIcons();
  }

  if (!checklist) return;

  checklist.innerHTML = '';
  if (!state.user && !state.isAdmin) {
    checklist.innerHTML = `
      <div class="p-2.5 text-center text-slate-500 text-[11px]">
        Please <button onclick="openAuthModal('login')" class="text-blue-400 font-semibold underline">login</button> to manage watchlists.
      </div>
    `;
    return;
  }

  (state.watchlists || []).forEach(wl => {
    const hasStock = (wl.stocks || []).includes(symbol);
    const label = document.createElement('label');
    label.className = 'flex items-center justify-between p-2 rounded-lg hover:bg-dark-accent/40 cursor-pointer select-none text-slate-300 transition-colors';
    label.innerHTML = `
      <div class="flex items-center gap-2">
        <input type="checkbox" class="rounded border-slate-700 text-amber-400 focus:ring-0 bg-dark-bg" ${hasStock ? 'checked' : ''}>
        <span class="font-medium text-xs">${wl.name}</span>
      </div>
      <span class="text-[10px] text-slate-500 font-mono">${(wl.stocks || []).length}/50</span>
    `;

    const chk = label.querySelector('input');
    chk.addEventListener('change', async (e) => {
      e.stopPropagation();
      const adding = chk.checked;
      try {
        if (adding) {
          const res = await fetch(`/api/watchlists/${wl.id}/stocks`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
            body: JSON.stringify({ symbol })
          });
          const d = await res.json();
          if (!res.ok || !d.success) throw new Error(d.error || 'Failed to add');
          showToast(`Added ${symbol} to "${wl.name}"`, 'success');
        } else {
          const res = await fetch(`/api/watchlists/${wl.id}/stocks/${symbol}`, {
            method: 'DELETE',
            headers: getAuthHeaders()
          });
          const d = await res.json();
          if (!res.ok || !d.success) throw new Error(d.error || 'Failed to remove');
          showToast(`Removed ${symbol} from "${wl.name}"`, 'info');
        }
        if (typeof loadWatchlists === 'function') await loadWatchlists();
        renderChartWatchlistDropdown(symbol);
      } catch (err) {
        chk.checked = !adding;
        showToast(err.message, 'error');
      }
    });

    checklist.appendChild(label);
  });
}

function toggleChartWatchlistDropdown() {
  const menu = document.getElementById('chart-watchlist-menu');
  if (menu) menu.classList.toggle('hidden');
}

function closeExploreWatchlistPopover() {
  const pop = document.getElementById('explore-watchlist-popover');
  if (pop) pop.remove();
}

function refreshExploreWatchlistStar(symbol) {
  const symUpper = (symbol || '').toUpperCase().trim();
  if (!symUpper) return;
  const isInWl = (state.watchlists || []).some(wl => (wl.stocks || []).some(s => String(s).toUpperCase().trim() === symUpper));
  document.querySelectorAll(`.explore-wl-star-btn[data-wl-sym="${symUpper}"]`).forEach(btn => {
    btn.title = isInWl ? 'Saved in Watchlist (Click to manage)' : 'Add to Watchlist';
    btn.innerHTML = `<i data-lucide="star" class="w-3.5 h-3.5 ${isInWl ? 'fill-amber-400 text-amber-400' : 'fill-none text-slate-500 hover:text-amber-400'}"></i>`;
  });
  if (typeof lucide !== 'undefined') lucide.createIcons();
}

async function openExploreWatchlistPopover(event, rawSymbol) {
  if (event) {
    event.preventDefault();
    event.stopPropagation();
  }
  const symbol = (rawSymbol || '').toUpperCase().trim();
  if (!symbol) return;

  const existing = document.getElementById('explore-watchlist-popover');
  if (existing && existing.dataset.sym === symbol) {
    existing.remove();
    return;
  }
  closeExploreWatchlistPopover();

  if (!state.user && !state.isAdmin) {
    if (typeof showToast === 'function') showToast('Please log in to add stocks to a watchlist', 'info');
    if (typeof openAuthModal === 'function') openAuthModal('login');
    return;
  }

  if ((!state.watchlists || state.watchlists.length === 0) && typeof loadWatchlists === 'function') {
    await loadWatchlists();
  }

  const pop = document.createElement('div');
  pop.id = 'explore-watchlist-popover';
  pop.dataset.sym = symbol;
  pop.className = 'fixed z-[120] w-60 bg-slate-900/95 backdrop-blur-md border border-dark-border rounded-xl shadow-2xl p-2.5 divide-y divide-dark-border/40 text-left';

  const header = document.createElement('div');
  header.className = 'flex items-center justify-between pb-1.5 mb-1.5';
  header.innerHTML = `
    <span class="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
      <i data-lucide="star" class="w-3.5 h-3.5 text-amber-400 fill-amber-400"></i>
      <span>${symbol} Watchlists</span>
    </span>
    <button type="button" onclick="closeExploreWatchlistPopover()" class="text-slate-400 hover:text-white p-0.5 rounded cursor-pointer">
      <i data-lucide="x" class="w-3.5 h-3.5"></i>
    </button>
  `;
  pop.appendChild(header);

  const listWrap = document.createElement('div');
  listWrap.className = 'py-1 flex flex-col gap-1 max-h-52 overflow-y-auto';

  const wls = state.watchlists || [];
  if (wls.length === 0) {
    listWrap.innerHTML = `<div class="p-2 text-[11px] text-slate-400 text-center">No watchlists found. Create one from the main Watchlists page.</div>`;
  } else {
    wls.forEach(wl => {
      const hasStock = (wl.stocks || []).some(s => String(s).toUpperCase().trim() === symbol);
      const label = document.createElement('label');
      label.className = 'flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-dark-accent/40 cursor-pointer select-none text-slate-300 transition-colors';
      label.innerHTML = `
        <div class="flex items-center gap-2 min-w-0">
          <input type="checkbox" class="rounded border-slate-700 text-amber-400 focus:ring-0 bg-dark-bg" ${hasStock ? 'checked' : ''}>
          <span class="font-medium text-xs truncate">${wl.name}</span>
        </div>
        <span class="text-[10px] text-slate-500 font-mono shrink-0 ml-2">${(wl.stocks || []).length}/50</span>
      `;
      const chk = label.querySelector('input');
      const countEl = label.querySelector('span.font-mono');
      chk.addEventListener('change', async (e) => {
        e.stopPropagation();
        const adding = chk.checked;
        try {
          if (adding) {
            const res = await fetch(`/api/watchlists/${wl.id}/stocks`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
              body: JSON.stringify({ symbol })
            });
            const d = await res.json();
            if (!res.ok || !d.success) throw new Error(d.error || 'Failed to add');
            if (typeof showToast === 'function') showToast(`Added ${symbol} to "${wl.name}"`, 'success');
          } else {
            const res = await fetch(`/api/watchlists/${wl.id}/stocks/${symbol}`, {
              method: 'DELETE',
              headers: getAuthHeaders()
            });
            const d = await res.json();
            if (!res.ok || !d.success) throw new Error(d.error || 'Failed to remove');
            if (typeof showToast === 'function') showToast(`Removed ${symbol} from "${wl.name}"`, 'info');
          }
          if (typeof loadWatchlists === 'function') await loadWatchlists();
          const updatedWl = (state.watchlists || []).find(w => w.id === wl.id);
          if (updatedWl && countEl) countEl.textContent = `${(updatedWl.stocks || []).length}/50`;
          refreshExploreWatchlistStar(symbol);
          renderChartWatchlistDropdown(symbol);
        } catch (err) {
          chk.checked = !adding;
          if (typeof showToast === 'function') showToast(err.message, 'error');
        }
      });
      listWrap.appendChild(label);
    });
  }
  pop.appendChild(listWrap);
  document.body.appendChild(pop);
  if (typeof lucide !== 'undefined') lucide.createIcons();

  // Position near clicked star button
  const btn = event?.currentTarget;
  if (btn && typeof btn.getBoundingClientRect === 'function') {
    const rect = btn.getBoundingClientRect();
    const popW = 240;
    const popH = pop.offsetHeight || 220;
    const left = Math.min(window.innerWidth - popW - 12, Math.max(12, rect.right + 6));
    const top = (rect.bottom + popH > window.innerHeight - 12)
      ? Math.max(12, rect.top - popH)
      : rect.top;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  setTimeout(() => {
    const onDocClick = (ev) => {
      if (!pop.contains(ev.target) && (!btn || !btn.contains(ev.target))) {
        pop.remove();
        document.removeEventListener('click', onDocClick);
      }
    };
    document.addEventListener('click', onDocClick);
  }, 0);
}

function initIndicatorToggles() {
  const toggleMap = [
    { id: 'chk-ema10', key: 'ema10', series: 'ema10' },
    { id: 'chk-ema20', key: 'ema20', series: 'ema20' },
    { id: 'chk-ema50', key: 'ema50', series: 'ema50' },
    { id: 'chk-ema150', key: 'ema150', series: 'ema150' },
    { id: 'chk-ema200', key: 'ema200', series: 'ema200' },
    { id: 'chk-vwap', key: 'vwap', series: 'vwap' },
    { id: 'chk-darvas', key: 'darvas', series: ['darvasTop', 'darvasBottom'] },
    { id: 'chk-vol', key: 'vol', custom: (checked) => {
      setVolumeOverlayMode(checked ? 'simple' : 'off');
    }},
    { id: 'chk-vol-avg', key: 'volAvg', series: 'volAvg' },
    { id: 'chk-rsi', key: 'rsi', custom: (checked) => {
      const rsiCont = document.getElementById('tv_rsi_container');
      const rsiResizer = document.getElementById('resizer-price-rsi');
      const rsiBottomResizer = document.getElementById('resizer-rsi-bottom');
      if (rsiCont) rsiCont.style.display = checked ? '' : 'none';
      if (rsiResizer) rsiResizer.style.display = checked ? '' : 'none';
      if (rsiBottomResizer) rsiBottomResizer.style.display = checked ? '' : 'none';
      updateTimeScalesVisibility();
      handleResize();
    }},
    { id: 'chk-vol-intel', key: 'volIntel', custom: (checked) => {
      setVolumeOverlayMode(checked ? 'volintel' : 'off');
    }},
    { id: 'chk-pivots', key: 'pivots', custom: () => {
      updatePivotLines();
    }}
  ];

  toggleMap.forEach(({ id, key, series, custom }) => {
    const elChk = document.getElementById(id);
    if (!elChk) return;
    elChk.checked = Boolean(state.toggles[key]);
    elChk.addEventListener('change', () => {
      state.toggles[key] = elChk.checked;
      if (custom) {
        custom(elChk.checked);
      } else if (Array.isArray(series)) {
        series.forEach(s => state.charts.series[s]?.applyOptions({ visible: elChk.checked }));
      } else if (series) {
        state.charts.series[series]?.applyOptions({ visible: elChk.checked });
      }
      saveIndicatorPreferences();
    });
  });

  const selectPivot = document.getElementById('select-pivot-type');
  if (selectPivot) {
    selectPivot.value = state.pivotType || 'Traditional (Auto)';
    selectPivot.addEventListener('change', () => {
      state.pivotType = selectPivot.value;
      updatePivotLines();
      saveIndicatorPreferences();
    });
  }
}

function initChartControls() {
  document.querySelectorAll('[data-range]').forEach(btn => {
    btn.addEventListener('click', () => {
      const r = btn.dataset.range;
      state.activeRange = r;
      document.querySelectorAll('[data-range]').forEach(b => {
        if (b.dataset.range === r) {
          b.className = 'px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-600 text-white shadow-sm transition-all cursor-pointer';
        } else {
          b.className = 'px-2 py-0.5 rounded text-[11px] font-semibold text-slate-400 hover:text-white transition-all cursor-pointer';
        }
      });
      loadStockChart(state.selectedStock?.symbol);
    });
  });

  document.querySelectorAll('[data-interval]').forEach(btn => {
    btn.addEventListener('click', () => {
      const itv = btn.dataset.interval;
      state.activeInterval = itv;
      document.querySelectorAll('[data-interval]').forEach(b => {
        if (b.dataset.interval === itv) {
          b.className = 'px-2.5 py-0.5 rounded text-[11px] font-semibold bg-blue-600 text-white shadow-sm transition-all cursor-pointer';
        } else {
          b.className = 'px-2.5 py-0.5 rounded text-[11px] font-semibold text-slate-400 hover:text-white transition-all cursor-pointer';
        }
      });
      loadStockChart(state.selectedStock?.symbol);
    });
  });

  document.getElementById('select-chart-theme')?.addEventListener('change', (e) => {
    handleChartThemeChange(e.target.value);
  });

  document.getElementById('btn-nav-prev-stock')?.addEventListener('click', () => navigateStock(-1));
  document.getElementById('btn-nav-next-stock')?.addEventListener('click', () => navigateStock(1));

  setupPredictiveSearch();
  setupPaneResizers();
  initChartModalResizer();
  restoreChartModalSize();
  setupKeyboardNavigation();

  document.getElementById('btn-chart-watchlist-toggle')?.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleChartWatchlistDropdown();
  });

  document.addEventListener('click', (e) => {
    const menu = document.getElementById('chart-watchlist-menu');
    const toggleBtn = document.getElementById('btn-chart-watchlist-toggle');
    if (menu && !menu.classList.contains('hidden') && !menu.contains(e.target) && !toggleBtn?.contains(e.target)) {
      menu.classList.add('hidden');
    }
  });

  document.getElementById('btn-close-chart-modal')?.addEventListener('click', closeStockChartModal);
  
  document.getElementById('stock-chart-modal')?.addEventListener('click', (e) => {
    if (e.target === document.getElementById('stock-chart-modal')) {
      closeStockChartModal();
    }
  });

  window.addEventListener('resize', handleResize);
}

// Backward-compatible aliases
function openAnalyticsStockChart(symbol, name, stockList) {
  openStockChartModal(symbol, name, stockList);
}

function closeAnalyticsChartModal() {
  closeStockChartModal();
}

function openAnalyticsCustomizeModal() {
  const modal = document.getElementById('analytics-customization-modal');
  const sectorsChecklist = document.getElementById('customize-sectors-checklist');
  const indicesChecklist = document.getElementById('customize-indices-checklist');

  const visibleSectorIds = new Set(state.analyticsPreferences?.visibleSectorIds || (state.subSectors || []).map(s => s.id));
  const pinnedIndexIds = new Set(state.analyticsPreferences?.pinnedIndexIds || (state.indicesData || []).map(i => i.id));

  if (sectorsChecklist) {
    sectorsChecklist.innerHTML = '';
    (state.subSectors || []).forEach(sub => {
      const isChecked = visibleSectorIds.has(sub.id);
      const label = document.createElement('label');
      label.className = 'flex items-center gap-2 p-1.5 rounded-lg hover:bg-dark-accent/40 cursor-pointer select-none text-slate-300';
      label.innerHTML = `
        <input type="checkbox" value="${sub.id}" class="chk-customize-sector rounded border-slate-700 text-emerald-500 focus:ring-0 bg-dark-card" ${isChecked ? 'checked' : ''}>
        <span class="line-clamp-1">${sub.name}</span>
      `;
      sectorsChecklist.appendChild(label);
    });
  }

  renderCustomizeIndicesChecklist();

  if (modal) {
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }
}

function renderCustomizeIndicesChecklist() {
  const indicesChecklist = document.getElementById('customize-indices-checklist');
  if (!indicesChecklist) return;

  const pinnedIndexIds = new Set(state.analyticsPreferences?.pinnedIndexIds || (state.indicesData || []).map(i => i.id));
  const indices = [...(state.indicesData || [])];

  if (state.customizeIndicesSortField === 'name') {
    indices.sort((a, b) => state.customizeIndicesSortAsc ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name));
  } else if (state.customizeIndicesSortField === 'change') {
    indices.sort((a, b) => state.customizeIndicesSortAsc ? ((a.changePercent || 0) - (b.changePercent || 0)) : ((b.changePercent || 0) - (a.changePercent || 0)));
  } else if (state.customizeIndicesSortField === 'ltp') {
    indices.sort((a, b) => state.customizeIndicesSortAsc ? ((a.ltp || 0) - (b.ltp || 0)) : ((b.ltp || 0) - (a.ltp || 0)));
  }

  indicesChecklist.innerHTML = '';
  indices.forEach(idx => {
    const isChecked = pinnedIndexIds.has(idx.id);
    const isPos = (idx.changePercent || 0) >= 0;
    const label = document.createElement('label');
    label.className = 'flex items-center justify-between p-1.5 rounded-lg hover:bg-dark-accent/40 cursor-pointer select-none text-slate-300';
    label.innerHTML = `
      <div class="flex items-center gap-2 min-w-0">
        <input type="checkbox" value="${idx.id}" class="chk-customize-index rounded border-slate-700 text-blue-500 focus:ring-0 bg-dark-card" ${isChecked ? 'checked' : ''}>
        <span class="truncate">${idx.name}</span>
      </div>
      <span class="text-[10px] font-mono ${isPos ? 'text-emerald-400' : 'text-rose-400'} shrink-0">${isPos ? '+' : ''}${idx.changePercent}%</span>
    `;
    indicesChecklist.appendChild(label);
  });
}

function sortCustomizeIndices(field) {
  if (state.customizeIndicesSortField === field) {
    state.customizeIndicesSortAsc = !state.customizeIndicesSortAsc;
  } else {
    state.customizeIndicesSortField = field;
    state.customizeIndicesSortAsc = (field === 'name');
  }
  renderCustomizeIndicesChecklist();
}

function closeAnalyticsCustomizeModal() {
  const modal = document.getElementById('analytics-customization-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

async function saveAnalyticsPreferences() {
  const selectedSectorIds = Array.from(document.querySelectorAll('.chk-customize-sector:checked')).map(cb => cb.value);
  const selectedIndexIds = Array.from(document.querySelectorAll('.chk-customize-index:checked')).map(cb => cb.value);

  const payload = {
    visibleSectorIds: selectedSectorIds,
    pinnedIndexIds: selectedIndexIds
  };

  state.analyticsPreferences = payload;

  try {
    if (state.user || state.isAdmin) {
      await fetch('/api/analytics/preferences', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders()
        },
        body: JSON.stringify(payload)
      });
    }
    showToast('Analytics dashboard preferences updated!', 'success');
  } catch (err) {}

  closeAnalyticsCustomizeModal();
  renderIndicesRibbon(state.indicesData);
  renderSubSectorsGrid();
}

// Category filter click listener for Sub-Sectors
document.getElementById('analytics-sector-filter-bar')?.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-sector-cat]');
  if (!btn) return;
  document.querySelectorAll('.sector-cat-pill').forEach(p => {
    p.classList.remove('active', 'bg-blue-600', 'text-white');
    p.classList.add('bg-dark-bg', 'text-slate-400', 'border', 'border-dark-border');
  });
  btn.classList.add('active', 'bg-blue-600', 'text-white');
  btn.classList.remove('bg-dark-bg', 'text-slate-400', 'border', 'border-dark-border');
  state.activeSectorCategory = btn.dataset.sectorCat;
  renderSubSectorsGrid();
});

// Theme handling (3 Soothing Modes: Nordic, Warm Paper, Midnight Obsidian)
function applyTheme(theme) {
  applyAppTheme(theme);
}

function applyAppTheme(theme) {
  if (theme === 'dark') theme = 'obsidian';
  if (theme === 'light') theme = 'nordic';
  if (!['nordic', 'warm', 'obsidian', 'matcha', 'sandstone'].includes(theme)) theme = 'nordic';

  state.theme = theme;
  localStorage.setItem('sangam_theme', theme);
  localStorage.setItem('theme', theme);

  const root = document.documentElement;
  root.setAttribute('data-theme', theme);
  if (theme === 'obsidian') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }

  // Update body class for Option 2 themes
  if (document.body) {
    document.body.classList.remove('theme-warm', 'theme-obsidian', 'theme-matcha', 'theme-sandstone');
    if (theme === 'warm') document.body.classList.add('theme-warm');
    else if (theme === 'obsidian') document.body.classList.add('theme-obsidian');
    else if (theme === 'matcha') document.body.classList.add('theme-matcha');
    else if (theme === 'sandstone') document.body.classList.add('theme-sandstone');
  }

  // Update theme segmented buttons (Banner buttons)
  const segBtns = document.querySelectorAll('.theme-seg-btn, .theme-opt-btn');
  segBtns.forEach(btn => {
    const isChosen = btn.getAttribute('data-theme') === theme || btn.id === `seg-btn-${theme}`;
    btn.classList.toggle('active', isChosen);
  });

  // Update button icon & checkmarks
  const activeIcon = document.getElementById('theme-active-icon');
  if (activeIcon) {
    if (theme === 'nordic') activeIcon.textContent = '🌿';
    else if (theme === 'matcha') activeIcon.textContent = '🍵';
    else if (theme === 'warm') activeIcon.textContent = '📜';
    else if (theme === 'sandstone') activeIcon.textContent = '🏜️';
    else activeIcon.textContent = '🌌';
  }

  const choices = document.querySelectorAll('.theme-choice-btn');
  choices.forEach(btn => {
    const check = btn.querySelector('.theme-check-mark');
    const isChosen = btn.getAttribute('data-choice') === theme;
    if (check) check.classList.toggle('hidden', !isChosen);
  });

  // Sync native chart theme
  if (typeof applyChartTheme === 'function') {
    if (theme === 'nordic') applyChartTheme('light');
    else if (theme === 'warm') applyChartTheme('paper');
    else if (theme === 'matcha') applyChartTheme('light');
    else if (theme === 'sandstone') applyChartTheme('paper');
    else applyChartTheme('dark');
  }

  const dropdown = document.getElementById('theme-menu-dropdown');
  if (dropdown) dropdown.classList.add('hidden');
}

window.applyAppTheme = applyAppTheme;
window.switchTheme = applyAppTheme;

window.applyAppTheme = applyAppTheme;
window.toggleThemeDropdown = function(e) {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const dropdown = document.getElementById('theme-menu-dropdown');
  if (dropdown) dropdown.classList.toggle('hidden');
};

document.addEventListener('click', (e) => {
  const container = document.getElementById('theme-dropdown-container');
  if (container && !container.contains(e.target)) {
    const dropdown = document.getElementById('theme-menu-dropdown');
    if (dropdown) dropdown.classList.add('hidden');
  }
});

// Auth form listeners
document.getElementById('login-form')?.addEventListener('submit', handleLogin);
document.getElementById('register-form')?.addEventListener('submit', handleRegister);

window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.switchAuthTab = switchAuthTab;
window.handleLogout = handleLogout;
window.handleBreadthSectorChange = handleBreadthSectorChange;
window.loadAnalyticsData = loadAnalyticsData;
window.openSectorDrilldownModal = openSectorDrilldownModal;
window.closeSectorDrilldownModal = closeSectorDrilldownModal;
window.handleSubSectorSort = handleSubSectorSort;
window.handleConstituentSort = handleConstituentSort;
window.sortCustomizeIndices = sortCustomizeIndices;
window.openAnalyticsStockChart = openAnalyticsStockChart;
window.closeAnalyticsChartModal = closeAnalyticsChartModal;
window.openAnalyticsCustomizeModal = openAnalyticsCustomizeModal;
window.closeAnalyticsCustomizeModal = closeAnalyticsCustomizeModal;
window.saveAnalyticsPreferences = saveAnalyticsPreferences;

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  let bg = 'bg-slate-800 text-slate-100 border-slate-700';
  let icon = 'info';
  if (type === 'success') {
    bg = 'bg-emerald-950/90 text-emerald-200 border-emerald-800/60';
    icon = 'check-circle-2';
  } else if (type === 'error') {
    bg = 'bg-rose-950/90 text-rose-200 border-rose-800/60';
    icon = 'alert-triangle';
  }

  toast.className = `toast-enter flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs shadow-xl backdrop-blur ${bg}`;
  toast.innerHTML = `
    <i data-lucide="${icon}" class="w-4 h-4 shrink-0"></i>
    <span class="font-medium">${message}</span>
  `;

  container.appendChild(toast);
  lucide.createIcons();

  setTimeout(() => {
    toast.classList.remove('toast-enter');
    toast.classList.add('toast-exit');
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// ==============================================================
// MASTER ADMIN CONSOLE LOGIC & UNIVERSE / DOCS CONTROLLER
// ==============================================================

let adminUsersData = [];
let adminCurrentTab = 'users';

let adminUniverseState = {
  stocks: [],
  filtered: [],
  totalCount: 0,
  fnoCount: 0,
  autoCount: 0,
  adminCount: 0,
  sectorsCount: 0,
  sectors: {},
  page: 1,
  pageSize: 50,
  search: '',
  sector: 'ALL',
  cap: 'ALL',
  fno: 'ALL',
  source: 'ALL',
  isLoading: false,
  isLoaded: false
};

function switchAdminConsoleTab(tab) {
  adminCurrentTab = tab || 'users';

  // Desktop buttons
  const btnUsers = document.getElementById('admin-tab-btn-users');
  const btnUniverse = document.getElementById('admin-tab-btn-universe');
  const btnDocs = document.getElementById('admin-tab-btn-docs');

  // Mobile buttons
  const mBtnUsers = document.getElementById('admin-mobile-tab-users');
  const mBtnUniverse = document.getElementById('admin-mobile-tab-universe');
  const mBtnDocs = document.getElementById('admin-mobile-tab-docs');

  // Content panels
  const contentUsers = document.getElementById('admin-tab-content-users');
  const contentUniverse = document.getElementById('admin-tab-content-universe');
  const contentDocs = document.getElementById('admin-tab-content-docs');

  const activeClass = 'bg-amber-500/20 text-amber-300 border border-amber-500/40 shadow-sm font-bold';
  const inactiveClass = 'text-slate-400 hover:text-white font-semibold hover:bg-dark-accent';

  if (btnUsers) btnUsers.className = `px-3 py-1.5 rounded-lg text-xs transition-all flex items-center gap-1.5 cursor-pointer ${adminCurrentTab === 'users' ? activeClass : inactiveClass}`;
  if (btnUniverse) btnUniverse.className = `px-3 py-1.5 rounded-lg text-xs transition-all flex items-center gap-1.5 cursor-pointer ${adminCurrentTab === 'universe' ? activeClass : inactiveClass}`;
  if (btnDocs) btnDocs.className = `px-3 py-1.5 rounded-lg text-xs transition-all flex items-center gap-1.5 cursor-pointer ${adminCurrentTab === 'docs' ? activeClass : inactiveClass}`;

  if (mBtnUsers) mBtnUsers.className = `px-2.5 py-1 rounded-lg ${adminCurrentTab === 'users' ? 'font-bold text-amber-300 bg-amber-500/20' : 'text-slate-400'}`;
  if (mBtnUniverse) mBtnUniverse.className = `px-2.5 py-1 rounded-lg ${adminCurrentTab === 'universe' ? 'font-bold text-amber-300 bg-amber-500/20' : 'text-slate-400'}`;
  if (mBtnDocs) mBtnDocs.className = `px-2.5 py-1 rounded-lg ${adminCurrentTab === 'docs' ? 'font-bold text-amber-300 bg-amber-500/20' : 'text-slate-400'}`;

  if (contentUsers) {
    if (adminCurrentTab === 'users') {
      contentUsers.classList.remove('hidden');
      contentUsers.classList.add('flex');
    } else {
      contentUsers.classList.add('hidden');
      contentUsers.classList.remove('flex');
    }
  }

  if (contentUniverse) {
    if (adminCurrentTab === 'universe') {
      contentUniverse.classList.remove('hidden');
      contentUniverse.classList.add('flex');
      if (!adminUniverseState.isLoaded) {
        loadAdminUniverse();
      }
    } else {
      contentUniverse.classList.add('hidden');
      contentUniverse.classList.remove('flex');
    }
  }

  if (contentDocs) {
    if (adminCurrentTab === 'docs') {
      contentDocs.classList.remove('hidden');
      contentDocs.classList.add('flex');
    } else {
      contentDocs.classList.add('hidden');
      contentDocs.classList.remove('flex');
    }
  }

  if (window.lucide) lucide.createIcons();
}

function openAdminConsole() {
  const modal = document.getElementById('admin-console-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  modal.classList.add('flex');
  switchAdminConsoleTab(adminCurrentTab || 'users');
  loadAdminData();
  loadAdminUniverse();
}

function closeAdminConsole() {
  const modal = document.getElementById('admin-console-modal');
  if (modal) {
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }
}

function toggleAdminAddUserPanel() {
  const panel = document.getElementById('admin-add-user-panel');
  if (panel) panel.classList.toggle('hidden');
}

function toggleAdminAddStockPanel() {
  const panel = document.getElementById('admin-add-stock-panel');
  if (panel) panel.classList.toggle('hidden');
}

async function loadAdminUniverse(forceRefresh = false) {
  if (adminUniverseState.isLoading) return;
  adminUniverseState.isLoading = true;

  const tbody = document.getElementById('admin-universe-tbody');
  if (tbody && (!adminUniverseState.stocks || adminUniverseState.stocks.length === 0 || forceRefresh)) {
    tbody.innerHTML = `<tr><td colspan="10" class="py-12 text-center text-slate-400 font-sans">
      <div class="flex flex-col items-center gap-2">
        <i data-lucide="loader-2" class="w-6 h-6 animate-spin text-blue-400"></i>
        <span>Loading stock universe database (${forceRefresh ? 'Refreshing' : '1,300+ securities'})...</span>
      </div>
    </td></tr>`;
    if (window.lucide) lucide.createIcons();
  }

  try {
    const res = await fetch('/api/admin/universe', {
      headers: { ...getAuthHeaders() }
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to load stock universe');
    }

    adminUniverseState.stocks = data.stocks || [];
    adminUniverseState.totalCount = data.totalCount || adminUniverseState.stocks.length;
    adminUniverseState.fnoCount = data.fnoCount || 0;
    adminUniverseState.autoCount = data.autoAddedCount || 0;
    adminUniverseState.adminCount = data.adminAddedCount || 0;
    adminUniverseState.sectorsCount = data.sectorsCount || 0;
    adminUniverseState.sectors = data.sectors || {};
    adminUniverseState.isLoaded = true;

    // Update KPI & Badges
    const kpiTotal = document.getElementById('admin-kpi-universe-total');
    const kpiSub = document.getElementById('admin-kpi-universe-sub');
    const tabBadge = document.getElementById('admin-tab-badge-universe-count');
    const totalBadge = document.getElementById('admin-universe-total-badge');
    const fnoBadge = document.getElementById('admin-universe-fno-badge');
    const autoBadge = document.getElementById('admin-universe-auto-badge');

    if (kpiTotal) kpiTotal.textContent = `${adminUniverseState.totalCount.toLocaleString()}`;
    if (kpiSub) kpiSub.textContent = `${adminUniverseState.fnoCount} F&O · ${adminUniverseState.sectorsCount} Sectors`;
    if (tabBadge) tabBadge.textContent = `${adminUniverseState.totalCount}`;
    if (totalBadge) totalBadge.textContent = `${adminUniverseState.totalCount.toLocaleString()} Stocks`;
    if (fnoBadge) fnoBadge.textContent = `${adminUniverseState.fnoCount} F&O Active`;
    if (autoBadge) autoBadge.textContent = `${adminUniverseState.autoCount} Auto-Ingested`;

    // Populate sector dropdown
    populateAdminUniverseSectors();

    // Apply filters and render
    applyAdminUniverseFilters();
  } catch (err) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-rose-400 font-sans">Error loading universe: ${err.message}</td></tr>`;
    }
    showToast(err.message, 'error');
  } finally {
    adminUniverseState.isLoading = false;
  }
}

function populateAdminUniverseSectors() {
  const select = document.getElementById('admin-universe-sector-filter');
  if (!select) return;

  const currentVal = select.value || 'ALL';
  const sectorList = Object.keys(adminUniverseState.sectors || {}).sort((a, b) => a.localeCompare(b));

  select.innerHTML = '<option value="ALL">All Sectors (All)</option>';
  sectorList.forEach(sec => {
    const count = adminUniverseState.sectors[sec] || 0;
    const opt = document.createElement('option');
    opt.value = sec;
    opt.textContent = `${sec} (${count})`;
    if (sec === currentVal) opt.selected = true;
    select.appendChild(opt);
  });
}

function handleAdminUniverseFilterChange() {
  const searchInput = document.getElementById('admin-universe-search');
  const sectorSelect = document.getElementById('admin-universe-sector-filter');
  const capSelect = document.getElementById('admin-universe-cap-filter');
  const fnoSelect = document.getElementById('admin-universe-fno-filter');
  const sourceSelect = document.getElementById('admin-universe-source-filter');

  adminUniverseState.search = (searchInput?.value || '').trim().toLowerCase();
  adminUniverseState.sector = sectorSelect?.value || 'ALL';
  adminUniverseState.cap = capSelect?.value || 'ALL';
  adminUniverseState.fno = fnoSelect?.value || 'ALL';
  adminUniverseState.source = sourceSelect?.value || 'ALL';
  adminUniverseState.page = 1;

  applyAdminUniverseFilters();
}

function applyAdminUniverseFilters() {
  const { stocks, search, sector, cap, fno, source } = adminUniverseState;

  adminUniverseState.filtered = stocks.filter(stk => {
    if (!stk) return false;

    // Search filter
    if (search) {
      const sym = (stk.symbol || '').toLowerCase();
      const name = (stk.name || '').toLowerCase();
      const sec = (stk.sector || '').toLowerCase();
      const ind = (stk.industry || '').toLowerCase();
      if (!sym.includes(search) && !name.includes(search) && !sec.includes(search) && !ind.includes(search)) {
        return false;
      }
    }

    // Sector filter
    if (sector !== 'ALL' && stk.sector !== sector) {
      return false;
    }

    // Market Cap Category Filter
    if (cap !== 'ALL') {
      const mcap = stk.marketCap || 0;
      if (cap === 'MEGA' && mcap < 50000) return false;
      if (cap === 'LARGE' && (mcap < 20000 || mcap >= 50000)) return false;
      if (cap === 'MID' && (mcap < 5000 || mcap >= 20000)) return false;
      if (cap === 'SMALL' && (mcap < 1000 || mcap >= 5000)) return false;
      if (cap === 'MICRO' && mcap >= 1000) return false;
    }

    // FNO Filter
    if (fno === 'FNO_ONLY' && !stk.fno) return false;
    if (fno === 'NON_FNO' && stk.fno) return false;

    // Source Filter
    if (source === 'AUTO' && !stk.autoAdded) return false;
    if (source === 'ADMIN' && !stk.adminAdded) return false;
    if (source === 'BASE' && (stk.autoAdded || stk.adminAdded)) return false;

    return true;
  });

  renderAdminUniverseTable();
}

function renderAdminUniverseTable() {
  const tbody = document.getElementById('admin-universe-tbody');
  const paginationInfo = document.getElementById('admin-universe-pagination-info');
  const pageDisplay = document.getElementById('admin-universe-page-display');
  const btnPrev = document.getElementById('admin-universe-btn-prev');
  const btnNext = document.getElementById('admin-universe-btn-next');

  if (!tbody) return;

  const totalFiltered = adminUniverseState.filtered.length;
  const pageSize = adminUniverseState.pageSize || 50;
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  adminUniverseState.page = Math.min(Math.max(1, adminUniverseState.page), totalPages);
  const curPage = adminUniverseState.page;

  const startIdx = (curPage - 1) * pageSize;
  const endIdx = Math.min(startIdx + pageSize, totalFiltered);
  const pageItems = adminUniverseState.filtered.slice(startIdx, endIdx);

  // Update pagination controls
  if (paginationInfo) {
    paginationInfo.textContent = totalFiltered > 0
      ? `Showing ${startIdx + 1} to ${endIdx} of ${totalFiltered.toLocaleString()} stocks`
      : 'No matching stocks in universe';
  }
  if (pageDisplay) pageDisplay.textContent = `Page ${curPage} of ${totalPages}`;
  if (btnPrev) btnPrev.disabled = curPage <= 1;
  if (btnNext) btnNext.disabled = curPage >= totalPages;

  if (pageItems.length === 0) {
    tbody.innerHTML = `<tr><td colspan="10" class="py-8 text-center text-slate-500 font-sans">
      No stocks matched the active universe filters. Try adjusting your search query or filters.
    </td></tr>`;
    return;
  }

  tbody.innerHTML = '';
  pageItems.forEach((stk, index) => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-dark-accent/40 transition-colors';

    const rowNum = startIdx + index + 1;
    const isFno = Boolean(stk.fno);
    const mcapCr = stk.marketCap ? `₹${Number(stk.marketCap).toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr` : '₹5,000 Cr';
    const ltpStr = typeof stk.price === 'number' && stk.price > 0 ? `₹${stk.price.toFixed(2)}` : '--';
    const chgStr = typeof stk.changePercent === 'number'
      ? `${stk.changePercent >= 0 ? '+' : ''}${stk.changePercent.toFixed(2)}%`
      : '0.00%';
    const chgColor = stk.changePercent >= 0 ? 'text-emerald-400' : 'text-rose-400';

    const h52 = stk.high52w ? Number(stk.high52w).toFixed(1) : '--';
    const l52 = stk.low52w ? Number(stk.low52w).toFixed(1) : '--';

    const tags = [];
    if (isFno) tags.push('<span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">F&O</span>');
    if (stk.autoAdded) tags.push('<span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30">Auto-Ingested</span>');
    if (stk.adminAdded) tags.push('<span class="px-1.5 py-0.2 rounded text-[9px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">Admin Added</span>');
    if (stk.rsi) tags.push(`<span class="px-1.5 py-0.2 rounded text-[9px] bg-slate-800 text-slate-300 border border-slate-700">RSI ${stk.rsi}</span>`);
    if (stk.rvol && stk.rvol > 1) tags.push(`<span class="px-1.5 py-0.2 rounded text-[9px] bg-cyan-950 text-cyan-300 border border-cyan-800">RVOL ${stk.rvol}x</span>`);

    tr.innerHTML = `
      <td class="py-2.5 px-3 text-center text-slate-500 font-mono text-[11px]">${rowNum}</td>
      <td class="py-2.5 px-3">
        <div class="flex items-center gap-2">
          <span class="font-bold text-white font-mono text-xs tracking-wide">${stk.symbol}</span>
          ${typeof getStockInfoButtonHtml === 'function' ? getStockInfoButtonHtml(stk.symbol, stk.name) : ''}
          ${stk.exchange && stk.exchange !== 'NSE' ? `<span class="px-1.5 py-0.2 rounded text-[9px] font-mono font-semibold bg-dark-card border border-dark-border text-slate-400">${stk.exchange}</span>` : ''}
        </div>
      </td>
      <td class="py-2.5 px-3 text-slate-200 font-sans text-xs truncate max-w-[200px]" title="${stk.name}">${stk.name}</td>
      <td class="py-2.5 px-3 whitespace-nowrap">
        <div class="flex flex-col">
          <span class="font-semibold text-teal-300 text-[11px]">${stk.sector || 'General'}</span>
          <span class="text-[10px] text-slate-500 truncate max-w-[150px]">${stk.industry || 'Diversified'}</span>
        </div>
      </td>
      <td class="py-2.5 px-3 whitespace-nowrap font-mono">
        <div class="flex flex-col">
          <span class="font-bold text-slate-200 text-xs">${mcapCr}</span>
          <span class="text-[9px] text-slate-400">${stk.capCategory || 'Small Cap'}</span>
        </div>
      </td>
      <td class="py-2.5 px-2 text-center whitespace-nowrap">
        ${isFno ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">F&O</span>' : '<span class="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400 border border-slate-700">Cash</span>'}
      </td>
      <td class="py-2.5 px-3 text-right whitespace-nowrap font-mono">
        <div class="flex flex-col items-end">
          <span class="font-bold text-white text-xs">${ltpStr}</span>
          <span class="text-[10px] font-bold ${chgColor}">${chgStr}</span>
        </div>
      </td>
      <td class="py-2.5 px-3 text-center whitespace-nowrap font-mono text-[11px] text-slate-400">
        ${h52} / ${l52}
      </td>
      <td class="py-2.5 px-3">
        <div class="flex items-center gap-1 flex-wrap">
          ${tags.join('')}
        </div>
      </td>
      <td class="py-2.5 px-3 text-right whitespace-nowrap">
        <button onclick="handleAdminDeleteStock('${stk.symbol}')" class="p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 hover:text-rose-200 border border-rose-500/20 transition-all cursor-pointer" title="Delete stock ${stk.symbol} from Universe">
          <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
        </button>
      </td>
    `;

    tbody.appendChild(tr);
  });

  if (window.lucide) lucide.createIcons();
}

function handleAdminUniversePageChange(delta) {
  adminUniverseState.page += delta;
  renderAdminUniverseTable();
}

function handleAdminUniversePageSizeChange(newSize) {
  adminUniverseState.pageSize = parseInt(newSize, 10) || 50;
  adminUniverseState.page = 1;
  renderAdminUniverseTable();
}

async function handleAdminAddStock(e) {
  e.preventDefault();
  const symInput = document.getElementById('admin-new-stock-symbol');
  const nameInput = document.getElementById('admin-new-stock-name');
  const exSelect = document.getElementById('admin-new-stock-exchange');
  const secInput = document.getElementById('admin-new-stock-sector');
  const indInput = document.getElementById('admin-new-stock-industry');
  const mcapInput = document.getElementById('admin-new-stock-mcap');
  const priceInput = document.getElementById('admin-new-stock-price');
  const fnoCheck = document.getElementById('admin-new-stock-fno');
  const banner = document.getElementById('admin-add-stock-banner');

  const symbol = (symInput?.value || '').trim().toUpperCase();
  if (!symbol) return;

  const payload = {
    symbol,
    name: (nameInput?.value || '').trim() || symbol,
    exchange: exSelect?.value || 'NSE',
    sector: (secInput?.value || '').trim() || 'General',
    industry: (indInput?.value || '').trim() || 'Diversified',
    marketCap: parseFloat(mcapInput?.value) || 5000,
    price: parseFloat(priceInput?.value) || 100.0,
    fno: Boolean(fnoCheck?.checked)
  };

  try {
    const res = await fetch('/api/admin/universe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to add stock to universe');
    }

    if (banner) {
      banner.className = 'mt-2 p-2 rounded-lg text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
      banner.textContent = `Stock "${symbol}" successfully added to universe database!`;
    }
    showToast(`Stock "${symbol}" added to universe!`, 'success');

    // Reset inputs
    if (symInput) symInput.value = '';
    if (nameInput) nameInput.value = '';
    if (secInput) secInput.value = '';
    if (indInput) indInput.value = '';
    if (mcapInput) mcapInput.value = '';
    if (priceInput) priceInput.value = '';
    if (fnoCheck) fnoCheck.checked = false;

    // Reload universe
    await loadAdminUniverse(true);
  } catch (err) {
    if (banner) {
      banner.className = 'mt-2 p-2 rounded-lg text-xs bg-rose-500/15 text-rose-400 border border-rose-500/30';
      banner.textContent = err.message;
    }
    showToast(err.message, 'error');
  }
}

async function handleAdminDeleteStock(symbol) {
  if (!symbol) return;
  if (!confirm(`Are you sure you want to permanently remove stock "${symbol}" from the entire universe? This will remove it from all scanner engines, watchlists, and market insights.`)) {
    return;
  }

  try {
    const res = await fetch(`/api/admin/universe/${encodeURIComponent(symbol)}`, {
      method: 'DELETE',
      headers: { ...getAuthHeaders() }
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to delete stock from universe');
    }

    showToast(`Stock "${symbol}" removed from universe!`, 'info');
    await loadAdminUniverse(true);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function handleExportUniverseCSV() {
  const list = adminUniverseState.filtered && adminUniverseState.filtered.length > 0
    ? adminUniverseState.filtered
    : adminUniverseState.stocks;

  if (!list || list.length === 0) {
    showToast('No stocks available to export', 'warning');
    return;
  }

  const headers = ['Symbol', 'Company Name', 'Exchange', 'Sector', 'Industry', 'Market Cap (Cr)', 'Cap Category', 'F&O Active', 'LTP', '1D Change %', '52W High', '52W Low', 'RSI', 'RVOL', 'Auto Ingested', 'Admin Added', 'Last Price Updated'];
  
  const rows = list.map(s => [
    `"${s.symbol || ''}"`,
    `"${(s.name || '').replace(/"/g, '""')}"`,
    `"${s.exchange || 'NSE'}"`,
    `"${(s.sector || '').replace(/"/g, '""')}"`,
    `"${(s.industry || '').replace(/"/g, '""')}"`,
    s.marketCap || 0,
    `"${s.capCategory || ''}"`,
    s.fno ? 'YES' : 'NO',
    s.price || 0,
    s.changePercent || 0,
    s.high52w || '',
    s.low52w || '',
    s.rsi || '',
    s.rvol || '',
    s.autoAdded ? 'YES' : 'NO',
    s.adminAdded ? 'YES' : 'NO',
    `"${s.lastPriceUpdated || ''}"`
  ]);

  const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Sangam_Stock_Universe_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`Exported ${list.length} stocks to CSV!`, 'success');
}

function handleAdminOpenArchitectureTab() {
  const token = state.authToken || localStorage.getItem('sangam_auth_token') || '';
  const url = token ? `/architecture.html?token=${encodeURIComponent(token)}` : '/architecture.html';
  window.open(url, '_blank');
}

function handleAdminOpenCheatsheetTab() {
  const token = state.authToken || localStorage.getItem('sangam_auth_token') || '';
  const url = token ? `/cheatsheet.html?token=${encodeURIComponent(token)}` : '/cheatsheet.html';
  window.open(url, '_blank');
}

function closeAdminDocViewer() {
  const container = document.getElementById('admin-doc-viewer-container');
  const iframe = document.getElementById('admin-doc-iframe');
  if (container) container.classList.add('hidden');
  if (iframe) iframe.src = 'about:blank';
}

async function loadAdminData() {
  const tbody = document.getElementById('admin-users-tbody');
  const countSpan = document.getElementById('admin-users-table-count');
  const kpiUsersCount = document.getElementById('admin-kpi-users-count');
  const kpiMaxUsers = document.getElementById('admin-kpi-max-users');
  const kpiSlots = document.getElementById('admin-kpi-slots');
  const capacityBar = document.getElementById('admin-capacity-bar');
  const kpiScreeners = document.getElementById('admin-kpi-screeners');
  const kpiWatchlists = document.getElementById('admin-kpi-watchlists');
  const kpiUptime = document.getElementById('admin-kpi-uptime');
  const kpiSessions = document.getElementById('admin-kpi-sessions');
  const inputMaxUsers = document.getElementById('input-admin-max-users');

  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-slate-400 font-sans">Loading system users & metrics...</td></tr>`;
  }

  try {
    const res = await fetch('/api/admin/users', {
      headers: { ...getAuthHeaders() }
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to load admin data');
    }

    adminUsersData = data.users || [];
    const maxUsers = data.maxUsers || 10;
    const totalRegistered = data.totalRegisteredUsers || 0;
    const slotsAvail = data.slotsAvailable || 0;

    if (countSpan) countSpan.textContent = adminUsersData.length;
    if (kpiUsersCount) kpiUsersCount.textContent = totalRegistered;
    if (kpiMaxUsers) kpiMaxUsers.textContent = maxUsers;
    if (inputMaxUsers) inputMaxUsers.value = maxUsers;
    if (kpiSlots) {
      kpiSlots.textContent = `${slotsAvail} slot${slotsAvail !== 1 ? 's' : ''} free`;
      kpiSlots.className = `px-1.5 py-0.2 rounded text-[10px] font-mono font-bold ${
        slotsAvail > 0 ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/15 text-rose-400 border border-rose-500/20'
      }`;
    }

    if (capacityBar) {
      const pct = Math.min(100, Math.round((totalRegistered / maxUsers) * 100));
      capacityBar.style.width = `${pct}%`;
      capacityBar.className = pct >= 90 ? 'bg-rose-500 h-1.5 rounded-full transition-all' : pct >= 60 ? 'bg-amber-500 h-1.5 rounded-full transition-all' : 'bg-blue-500 h-1.5 rounded-full transition-all';
    }

    // Totals across all accounts
    const totalScreeners = adminUsersData.reduce((acc, u) => acc + (u.screenersCount || 0), 0);
    const totalWatchlists = adminUsersData.reduce((acc, u) => acc + (u.watchlistsCount || 0), 0);

    if (kpiScreeners) kpiScreeners.textContent = totalScreeners;
    if (kpiWatchlists) kpiWatchlists.textContent = totalWatchlists;

    if (data.systemStats) {
      const uptimeMin = Math.floor((data.systemStats.uptimeSeconds || 0) / 60);
      const uptimeSec = (data.systemStats.uptimeSeconds || 0) % 60;
      if (kpiUptime) kpiUptime.textContent = `Online (${uptimeMin}m ${uptimeSec}s)`;
      if (kpiSessions) kpiSessions.textContent = `Active user sessions: ${data.systemStats.activeSessions || 1}`;
    }

    renderAdminUsersTable(adminUsersData);
  } catch (err) {
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-rose-400 font-sans">Error: ${err.message}</td></tr>`;
    }
    showToast(err.message, 'error');
  }
}

function renderAdminUsersTable(usersList) {
  const tbody = document.getElementById('admin-users-tbody');
  if (!tbody) return;

  tbody.innerHTML = '';
  if (!usersList || usersList.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-slate-500 font-sans">No matching registered accounts found.</td></tr>`;
    return;
  }

  usersList.forEach(u => {
    const tr = document.createElement('tr');
    tr.className = 'hover:bg-dark-accent/40 transition-colors';

    const isRootMaster = u.isMaster || u.id === 'usr_admin' || u.username === 'admin';
    const regDate = u.createdAt ? (u.createdAt.includes('T') ? new Date(u.createdAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : u.createdAt) : '--';
    const roleBadge = u.role === 'admin'
      ? '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30">ADMIN</span>'
      : '<span class="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30">USER</span>';

    tr.innerHTML = `
      <td class="py-3 px-3">
        <div class="flex items-center gap-2.5">
          <div class="w-7 h-7 rounded-lg ${isRootMaster ? 'bg-amber-500/20 border border-amber-500/30 text-amber-400' : 'bg-slate-800 border border-slate-700 text-slate-300'} flex items-center justify-center font-bold text-xs">
            ${u.username.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <div class="font-bold text-white flex items-center gap-1.5">
              <span>${u.username}</span>
              ${isRootMaster ? '<i data-lucide="shield-check" class="w-3.5 h-3.5 text-amber-400" title="System Master Superadmin"></i>' : ''}
            </div>
            <span class="text-[10px] text-slate-500">${u.id}</span>
          </div>
        </div>
      </td>
      <td class="py-3 px-3 whitespace-nowrap">${roleBadge}</td>
      <td class="py-3 px-3 text-slate-400 whitespace-nowrap font-sans text-[11px]">${regDate}</td>
      <td class="py-3 px-2 text-center font-bold text-slate-200">${u.screenersCount || 0}</td>
      <td class="py-3 px-2 text-center">
        <div class="flex flex-col items-center gap-1">
          <span class="font-bold text-slate-200">${u.watchlistsCount || 0} <span class="text-[10px] text-slate-400 font-normal">/ ${u.maxWatchlists || 5}</span></span>
          <button onclick="handleAdminSetWatchlistLimit('${u.id}', '${u.username}', ${u.maxWatchlists || 5})" class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-teal-500/15 hover:bg-teal-500/30 text-teal-300 border border-teal-500/30 transition-all cursor-pointer flex items-center gap-0.5" title="Increase/Change max watchlists limit for ${u.username}">
            <i data-lucide="layers" class="w-2.5 h-2.5"></i>
            <span>Limit (${u.maxWatchlists || 5})</span>
          </button>
        </div>
      </td>
      <td class="py-3 px-2 text-center font-bold text-emerald-400">${u.totalStocksTracked || 0}</td>
      <td class="py-3 px-3 text-right whitespace-nowrap">
        ${isRootMaster ? `
          <div class="flex items-center justify-end gap-1.5">
            <button onclick="handleAdminSetWatchlistLimit('${u.id}', '${u.username}', ${u.maxWatchlists || 5})" class="px-2.5 py-1 rounded-lg bg-teal-500/15 hover:bg-teal-500/30 border border-teal-500/30 text-teal-300 hover:text-white text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1" title="Set Watchlist Capacity for Root Admin">
              <i data-lucide="layers" class="w-3 h-3 text-teal-400"></i>
              <span>Limit (${u.maxWatchlists || 5})</span>
            </button>
            <span class="text-[10px] text-amber-400/80 font-mono italic px-2 py-1 bg-amber-500/10 rounded-lg border border-amber-500/20">Master Root Admin</span>
          </div>
        ` : `
          <div class="flex items-center justify-end gap-1.5">
            <button onclick="handleAdminSetWatchlistLimit('${u.id}', '${u.username}', ${u.maxWatchlists || 5})" class="px-2.5 py-1 rounded-lg bg-teal-500/15 hover:bg-teal-500/30 border border-teal-500/30 text-teal-300 hover:text-white text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1" title="Increase/Change Watchlist Limit for ${u.username}">
              <i data-lucide="layers" class="w-3 h-3 text-teal-400"></i>
              <span>Watchlists (${u.maxWatchlists || 5})</span>
            </button>
            <button onclick="handleAdminResetPassword('${u.id}', '${u.username}')" class="px-2.5 py-1 rounded-lg bg-dark-card hover:bg-dark-accent border border-dark-border text-slate-300 hover:text-white text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1" title="Reset Password for ${u.username}">
              <i data-lucide="key" class="w-3 h-3 text-amber-400"></i>
              <span>Reset Pass</span>
            </button>
            <button onclick="handleAdminDeleteUser('${u.id}', '${u.username}')" class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/30 text-rose-300 hover:text-rose-200 text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1" title="Delete User ${u.username}">
              <i data-lucide="trash-2" class="w-3 h-3 text-rose-400"></i>
              <span>Remove</span>
            </button>
          </div>
        `}
      </td>
    `;

    tbody.appendChild(tr);
  });

  applyExploreColumnVisibility();
  lucide.createIcons();
}

function filterAdminUserTable(query) {
  const q = (query || '').toLowerCase().trim();
  if (!q) {
    renderAdminUsersTable(adminUsersData);
    return;
  }
  const filtered = adminUsersData.filter(u =>
    u.username.toLowerCase().includes(q) ||
    u.role.toLowerCase().includes(q) ||
    u.id.toLowerCase().includes(q)
  );
  renderAdminUsersTable(filtered);
}

async function handleAdminAddUser(e) {
  e.preventDefault();
  const usernameInput = document.getElementById('admin-new-username');
  const passwordInput = document.getElementById('admin-new-password');
  const roleSelect = document.getElementById('admin-new-role');
  const banner = document.getElementById('admin-add-user-banner');

  const username = usernameInput?.value.trim();
  const password = passwordInput?.value;
  const role = roleSelect?.value || 'user';

  if (!username || !password) return;

  try {
    const res = await fetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ username, password, role })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to create user');
    }

    if (banner) {
      banner.className = 'mt-2 p-2 rounded-lg text-xs bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
      banner.textContent = `User "${username}" created successfully with role "${role}"`;
    }
    showToast(`User "${username}" created successfully`, 'success');

    if (usernameInput) usernameInput.value = '';
    if (passwordInput) passwordInput.value = '';

    await loadAdminData();
    checkAuthStatus();
  } catch (err) {
    if (banner) {
      banner.className = 'mt-2 p-2 rounded-lg text-xs bg-rose-500/15 text-rose-400 border border-rose-500/30';
      banner.textContent = err.message;
    }
    showToast(err.message, 'error');
  }
}

async function handleAdminDeleteUser(userId, username) {
  if (!confirm(`Are you sure you want to completely remove user "${username}" (${userId})? This will delete all their watchlists and custom screeners.`)) {
    return;
  }

  try {
    const res = await fetch(`/api/admin/users/${userId}`, {
      method: 'DELETE',
      headers: { ...getAuthHeaders() }
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to delete user');
    }

    showToast(`User "${username}" removed successfully`, 'info');
    await loadAdminData();
    checkAuthStatus();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAdminResetPassword(userId, username) {
  const newPass = prompt(`Enter new password for user "${username}" (minimum 4 characters):`);
  if (!newPass) return;
  if (newPass.length < 4) {
    showToast('Password must be at least 4 characters long', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/admin/users/${userId}/password`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ password: newPass })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to reset password');
    }

    showToast(`Password updated for user "${username}"`, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAdminUpdateMaxUsers(e) {
  e.preventDefault();
  const input = document.getElementById('input-admin-max-users');
  const maxUsers = parseInt(input?.value, 10);
  if (isNaN(maxUsers) || maxUsers < 1 || maxUsers > 500) {
    showToast('Please enter a valid max user limit between 1 and 500', 'error');
    return;
  }

  try {
    const res = await fetch('/api/admin/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ maxUsers })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to update system capacity');
    }

    showToast(`Registration capacity updated to ${maxUsers} users!`, 'success');
    await loadAdminData();
    checkAuthStatus();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleAdminSetWatchlistLimit(userId, username, currentLimit) {
  const currentVal = parseInt(currentLimit, 10) || 5;
  const promptText = `Increase / Set Maximum Watchlists for User: "${username}"\n\nCurrent limit: ${currentVal} watchlists\nEnter new limit (1 to 100):`;
  const input = prompt(promptText, currentVal >= 5 ? currentVal + 5 : 10);
  if (input === null) return;

  const newLimit = parseInt(String(input).trim(), 10);
  if (isNaN(newLimit) || newLimit < 1 || newLimit > 100) {
    showToast('Please enter a valid number between 1 and 100', 'error');
    return;
  }

  try {
    const res = await fetch(`/api/admin/users/${userId}/watchlists-limit`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
      body: JSON.stringify({ maxWatchlists: newLimit })
    });
    const data = await res.json();
    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to update watchlist limit');
    }

    showToast(data.message || `Watchlist limit for "${username}" set to ${newLimit}!`, 'success');
    await loadAdminData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function updateExploreSyncSignal(status, message) {
  const signalEl = document.getElementById('explore-sync-signal');
  const dotEl = document.getElementById('explore-sync-dot');
  const textEl = document.getElementById('explore-sync-text');
  if (!signalEl || !dotEl || !textEl) return;

  if (status === 'syncing') {
    signalEl.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold flex items-center gap-1.5 border bg-amber-500/15 text-amber-300 border-amber-500/30 transition-all';
    dotEl.className = 'w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping';
    const msg = message || 'Syncing Live Prices...';
    textEl.innerHTML = `<span class="inline-flex items-center gap-1"><svg class="animate-spin -ml-0.5 mr-1 h-3 w-3 text-amber-300" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg>${msg}</span>`;
  } else if (status === 'synced') {
    const timeStr = message || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    signalEl.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold flex items-center gap-1.5 border bg-emerald-500/15 text-emerald-300 border-emerald-500/30 transition-all cursor-pointer';
    dotEl.className = 'w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse';
    textEl.textContent = `🟢 Prices in Sync (${timeStr})`;
    signalEl.title = `100% of all chunks verified & live in sync at ${timeStr}. Click to re-sync.`;
  } else if (status === 'error') {
    signalEl.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold flex items-center gap-1.5 border bg-rose-500/15 text-rose-300 border-rose-500/30 transition-all cursor-pointer';
    dotEl.className = 'w-1.5 h-1.5 rounded-full bg-rose-400';
    textEl.textContent = `⚠️ Sync Notice (${message || 'Offline'})`;
  }
}

async function loadExploreData() {
  updateExploreSyncSignal('syncing', 'Loading universe baseline...');
  try {
    const [exploreRes, feedRes] = await Promise.all([
      fetch(`/api/analytics/explore?t=${Date.now()}`),
      fetch('/api/feed/status')
    ]);
    const data = await exploreRes.json();
    const feedData = await feedRes.json();

    state.dhanActive = Boolean(feedData && feedData.dhanActive);
    state.feedSource = (feedData && feedData.dhanActive) ? 'dhan' : 'backup';
    updateDhanHeaderBadge(feedData);

    if (data.success && Array.isArray(data.stocks) && data.stocks.length > 0) {
      state.exploreStocks = data.stocks;
      const allPill = document.getElementById('btn-explore-seg-all') || document.querySelector('.explore-seg-pill[data-explore-seg="all"]');
      if (allPill) {
        allPill.textContent = `All (${data.stocks.length.toLocaleString()})`;
      }
      applyExploreFilters();
      
      // Start progressive chunk sync for live real-time prices across all chunks
      await syncAllExploreChunksProgressively(data.stocks, data.totalChunks || Math.ceil(data.stocks.length / 100));
    } else {
      updateExploreSyncSignal('error', 'Data unavailable');
    }
  } catch (err) {
    console.error('Failed to load explore stocks data:', err);
    updateExploreSyncSignal('error', err.message);
  }
}

async function syncAllExploreChunksProgressively(stocks, totalChunks = 11) {
  if (state.isExploreChunkSyncActive) return;
  state.isExploreChunkSyncActive = true;

  const CHUNK_SIZE = 100;
  let completedChunks = 0;

  updateExploreSyncSignal('syncing', `Syncing live chunks (0/${totalChunks})...`);

  const chunkQueue = Array.from({ length: totalChunks }, (_, i) => i);
  const CONCURRENCY = 3;

  async function worker() {
    while (chunkQueue.length > 0) {
      const chunkIdx = chunkQueue.shift();
      if (chunkIdx === undefined) break;

      try {
        const res = await fetch(`/api/analytics/explore-quotes?chunk=${chunkIdx}&size=${CHUNK_SIZE}&t=${Date.now()}`);
        if (res.ok) {
          const chunkData = await res.json();
          if (chunkData.success && chunkData.quotes) {
            Object.keys(chunkData.quotes).forEach(sym => {
              const q = chunkData.quotes[sym];
              const target = state.exploreStocks.find(s => (s.symbol || '').toUpperCase() === sym.toUpperCase());
              if (target && q && typeof q.price === 'number' && q.price > 0) {
                target.ltp = Number(q.price.toFixed(2));
                target.price = target.ltp;
                if (q.changePercent !== undefined && !isNaN(q.changePercent)) {
                  target.changePercent = Number(q.changePercent.toFixed(2));
                }
                if (q.dayHigh) target.dayHigh = Number(q.dayHigh.toFixed(2));
                if (q.dayLow) target.dayLow = Number(q.dayLow.toFixed(2));
                if (q.volume) target.volume = q.volume;
                if (q.fiftyTwoWeekHigh) target.fiftyTwoWeekHigh = Number(q.fiftyTwoWeekHigh.toFixed(2));
                if (q.fiftyTwoWeekLow) target.fiftyTwoWeekLow = Number(q.fiftyTwoWeekLow.toFixed(2));
                if (target.fiftyTwoWeekHigh && target.fiftyTwoWeekHigh > 0) {
                  target.pctFrom52wHigh = Number((((target.ltp - target.fiftyTwoWeekHigh) / target.fiftyTwoWeekHigh) * 100).toFixed(2));
                }
                // Update aboveEma status with live LTP using real EMAs (Never fabricate synthetic EMAs)
                target.aboveEma10 = (typeof target.ema10 === 'number') ? (target.ltp >= target.ema10) : null;
                target.aboveEma20 = (typeof target.ema20 === 'number') ? (target.ltp >= target.ema20) : null;
                target.aboveEma50 = (typeof target.ema50 === 'number') ? (target.ltp >= target.ema50) : null;
                target.aboveEma150 = (typeof target.ema150 === 'number') ? (target.ltp >= target.ema150) : null;
              }
            });
          }
        }
      } catch (err) {
        console.warn(`[CHUNK-SYNC] Chunk ${chunkIdx} notice:`, err.message);
      } finally {
        completedChunks++;
        if (completedChunks < totalChunks) {
          updateExploreSyncSignal('syncing', `Syncing live chunks (${completedChunks}/${totalChunks})...`);
          applyExploreFilters();
        }
      }
    }
  }

  const workers = [];
  for (let w = 0; w < Math.min(CONCURRENCY, totalChunks); w++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  state.isExploreChunkSyncActive = false;
  applyExploreFilters();
  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  updateExploreSyncSignal('synced', timeStr);
}

function updateDhanHeaderBadge(feedData = null) {
  const badgeEl = document.getElementById('dhan-header-badge');
  const dotEl = document.getElementById('dhan-header-dot');
  const textEl = document.getElementById('dhan-header-text');

  if (state.dhanActive) {
    if (badgeEl) {
      badgeEl.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold flex items-center gap-1.5 border bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      badgeEl.title = 'Dual-Mode Live Engine: Streaming directly via official DhanHQ Broker API';
    }
    if (dotEl) dotEl.className = 'w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse';
    if (textEl) textEl.textContent = '🟢 Dhan API Live';
  } else {
    if (badgeEl) {
      badgeEl.className = 'px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold flex items-center gap-1.5 border bg-cyan-500/15 text-cyan-300 border-cyan-500/30';
      badgeEl.title = 'Dual-Mode Live Engine: Streaming real-time quotes & technicals via High-Speed Free NSE/BSE Engine';
    }
    if (dotEl) dotEl.className = 'w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse';
    if (textEl) textEl.textContent = '⚡ Live Feed (NSE/BSE)';
  }
}

function handleExploreSegmentChange(segment, btnEl) {
  state.exploreFilters.segment = segment || 'all';
  state.explorePage = 1;

  document.querySelectorAll('.explore-seg-pill').forEach(pill => {
    pill.classList.remove('active', 'bg-emerald-600', 'text-white', 'shadow-sm');
    if (pill.dataset.exploreSeg === 'fno') {
      pill.className = 'explore-seg-pill px-2.5 py-1 rounded-lg text-xs font-medium transition-all bg-dark-card text-purple-300 hover:text-purple-200 border border-purple-500/30 hover:border-purple-500/50 cursor-pointer';
    } else {
      pill.className = 'explore-seg-pill px-2.5 py-1 rounded-lg text-xs font-medium transition-all bg-dark-card text-slate-400 hover:text-white border border-dark-border cursor-pointer';
    }
  });

  const activePill = btnEl || document.querySelector(`.explore-seg-pill[data-explore-seg="${segment}"]`);
  if (activePill) {
    activePill.className = 'explore-seg-pill active px-2.5 py-1 rounded-lg text-xs font-semibold transition-all bg-emerald-600 text-white shadow-sm cursor-pointer';
  }

  if (!state.exploreStocks || state.exploreStocks.length === 0) {
    loadExploreData();
  } else {
    applyExploreFilters();
  }
}

function handleExploreSearch(query) {
  state.exploreFilters.search = (query || '').toLowerCase().trim();
  state.explorePage = 1;
  applyExploreFilters();
}

function updateExploreEmasAlignedPillUI() {
  const pill = document.getElementById('btn-explore-emas-aligned');
  if (!pill) return;
  const isAligned = (state.exploreFilters.emaPosture === 'emas_aligned' || state.exploreFilters.emaPosture === 'aligned');
  if (isAligned) {
    pill.className = 'px-2.5 py-1 rounded-lg text-xs font-bold transition-all bg-amber-500 text-slate-950 shadow-md shadow-amber-500/20 border border-amber-400 cursor-pointer flex items-center gap-1 select-none';
    const icon = pill.querySelector('i');
    if (icon) icon.className = 'w-3 h-3 text-slate-950';
  } else {
    pill.className = 'px-2.5 py-1 rounded-lg text-xs font-bold transition-all bg-dark-card text-amber-400 hover:text-amber-300 border border-amber-500/30 hover:border-amber-400 shadow-sm cursor-pointer flex items-center gap-1 select-none';
    const icon = pill.querySelector('i');
    if (icon) icon.className = 'w-3 h-3 text-amber-400';
  }
}

function toggleExploreEmasAlignedPill() {
  const isCurrentlyActive = (state.exploreFilters.emaPosture === 'emas_aligned' || state.exploreFilters.emaPosture === 'aligned');
  const selEmaPosture = document.getElementById('select-filter-ema-posture');

  if (isCurrentlyActive) {
    state.exploreFilters.emaPosture = 'all';
    if (selEmaPosture) selEmaPosture.value = 'all';
  } else {
    state.exploreFilters.emaPosture = 'emas_aligned';
    if (selEmaPosture) selEmaPosture.value = 'emas_aligned';
  }

  updateExploreEmasAlignedPillUI();
  handleExploreFilterChange();
}

// -------------------------------------------------------------
// Explore Custom Gain Reference Date & Preset Engine
// -------------------------------------------------------------

function calculateGainDateFromPreset(preset) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let daysAgo = 20;
  let calDaysAgo = 28;

  if (preset === '5d') {
    daysAgo = 5;
    calDaysAgo = 7;
  } else if (preset === '10d') {
    daysAgo = 10;
    calDaysAgo = 14;
  } else if (preset === '20d') {
    daysAgo = 20;
    calDaysAgo = 28;
  } else if (preset === '30d') {
    daysAgo = 30;
    calDaysAgo = 42;
  } else if (preset === '60d') {
    daysAgo = 60;
    calDaysAgo = 84;
  } else if (preset === '90d') {
    daysAgo = 90;
    calDaysAgo = 126;
  } else if (preset === '180d') {
    daysAgo = 180;
    calDaysAgo = 252;
  } else if (preset === 'ytd') {
    const ytdStart = new Date(today.getFullYear(), 0, 1);
    const diffTime = Math.max(0, today.getTime() - ytdStart.getTime());
    calDaysAgo = Math.max(1, Math.round(diffTime / 86400000));
    daysAgo = Math.max(1, Math.round(calDaysAgo * (5 / 7)));
  }

  const d = new Date(today.getTime() - calDaysAgo * 86400000);
  const dateStr = d.toISOString().split('T')[0];
  return { dateStr, daysAgo };
}

function computeStockCustomGain(stk, targetDateStr, targetDays) {
  if (!stk) return 0;
  
  let effectiveDays = targetDays || 20;
  if (targetDateStr) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(targetDateStr);
    target.setHours(0, 0, 0, 0);
    const diffMs = today.getTime() - target.getTime();
    if (!isNaN(diffMs) && diffMs > 0) {
      const calDays = Math.max(1, Math.round(diffMs / 86400000));
      effectiveDays = Math.max(1, Math.round(calDays * (5 / 7)));
    }
  }

  if (effectiveDays === 20 && stk.gains?.d20 !== undefined) return stk.gains.d20;
  if (effectiveDays === 5 && stk.gains?.d5 !== undefined) return stk.gains.d5;
  if (effectiveDays === 10 && stk.gains?.d10 !== undefined) return stk.gains.d10;
  if (effectiveDays === 30 && stk.gains?.d30 !== undefined) return stk.gains.d30;
  if (effectiveDays === 60 && stk.gains?.d60 !== undefined) return stk.gains.d60;

  const gains = stk.gains || {};
  const g1 = Number(stk.changePercent || 0);
  const g5 = gains.d5 !== undefined ? gains.d5 : Number((g1 * 1.8).toFixed(2));
  const g10 = gains.d10 !== undefined ? gains.d10 : Number((g1 * 2.5).toFixed(2));
  const g20 = gains.d20 !== undefined ? gains.d20 : Number((g1 * 3.2).toFixed(2));
  const g30 = gains.d30 !== undefined ? gains.d30 : Number((g1 * 4.0).toFixed(2));
  const g60 = gains.d60 !== undefined ? gains.d60 : Number((g1 * 5.5).toFixed(2));

  let calc = 0;
  if (effectiveDays <= 1) {
    calc = g1;
  } else if (effectiveDays < 5) {
    calc = g1 + ((effectiveDays - 1) / 4) * (g5 - g1);
  } else if (effectiveDays < 10) {
    calc = g5 + ((effectiveDays - 5) / 5) * (g10 - g5);
  } else if (effectiveDays < 20) {
    calc = g10 + ((effectiveDays - 10) / 10) * (g20 - g10);
  } else if (effectiveDays < 30) {
    calc = g20 + ((effectiveDays - 20) / 10) * (g30 - g20);
  } else if (effectiveDays < 60) {
    calc = g30 + ((effectiveDays - 30) / 30) * (g60 - g30);
  } else {
    const factor = Math.pow(effectiveDays / 60, 0.62);
    calc = g60 * factor;
  }

  return Number(calc.toFixed(2));
}

function getGainColumnTitleText() {
  const preset = state.exploreGainPreset;
  const dateStr = state.exploreGainDate;
  if (preset && preset !== 'custom') {
    if (preset === '5d') return '5D Gain';
    if (preset === '10d') return '10D Gain';
    if (preset === '20d') return '20D Gain';
    if (preset === '30d') return '1M Gain (30D)';
    if (preset === '60d') return '2M Gain (60D)';
    if (preset === '90d') return '3M Gain (90D)';
    if (preset === '180d') return '6M Gain (180D)';
    if (preset === 'ytd') return 'YTD Gain';
  }
  if (dateStr) {
    try {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        const shortDate = d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
        return `Gain (since ${shortDate})`;
      }
    } catch (e) {}
    return `Gain (${dateStr})`;
  }
  return '20D Gain';
}

function toggleExploreGainDatePicker(event) {
  if (event) event.stopPropagation();
  const popover = document.getElementById('popover-explore-gain-date');
  if (!popover) return;
  const isHidden = popover.classList.contains('hidden');
  if (isHidden) {
    popover.classList.remove('hidden');
    // Ensure date picker is primed with current active date
    const dateInput = document.getElementById('popover-gain-date-input');
    if (dateInput) {
      if (!state.exploreGainDate) {
        const { dateStr } = calculateGainDateFromPreset(state.exploreGainPreset || '20d');
        state.exploreGainDate = dateStr;
      }
      dateInput.value = state.exploreGainDate;
    }
    updateGainDaysAgoLabel();
  } else {
    popover.classList.add('hidden');
  }
  if (window.lucide) lucide.createIcons();
}

function closeExploreGainDatePicker() {
  const popover = document.getElementById('popover-explore-gain-date');
  if (popover) popover.classList.add('hidden');
}

function updateGainDaysAgoLabel() {
  const lbl = document.getElementById('label-gain-cal-days-ago');
  if (!lbl) return;
  if (state.exploreGainPreset && state.exploreGainPreset !== 'custom') {
    lbl.textContent = `${state.exploreGainDays}d lookback`;
  } else if (state.exploreGainDate) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const target = new Date(state.exploreGainDate);
    target.setHours(0, 0, 0, 0);
    const diffMs = today.getTime() - target.getTime();
    const calDays = Math.max(0, Math.round(diffMs / 86400000));
    lbl.textContent = `${calDays} days ago`;
  }
}

function setExploreGainPreset(preset) {
  state.exploreGainPreset = preset;
  if (preset !== 'custom') {
    const { dateStr, daysAgo } = calculateGainDateFromPreset(preset);
    state.exploreGainDate = dateStr;
    state.exploreGainDays = daysAgo;
  }
  
  // Sync Toolbar UI
  const selPreset = document.getElementById('select-filter-gain-preset');
  const inputDate = document.getElementById('input-explore-gain-date');
  const popoverDateInput = document.getElementById('popover-gain-date-input');

  if (selPreset) selPreset.value = preset;
  if (inputDate) {
    inputDate.value = state.exploreGainDate || '';
    if (preset === 'custom') inputDate.classList.remove('hidden');
    else inputDate.classList.add('hidden');
  }
  if (popoverDateInput && state.exploreGainDate) {
    popoverDateInput.value = state.exploreGainDate;
  }

  // Update preset buttons active highlight
  const popover = document.getElementById('popover-explore-gain-date');
  if (popover) {
    popover.querySelectorAll('button[onclick^="setExploreGainPreset"]').forEach(btn => {
      const p = btn.getAttribute('onclick')?.match(/setExploreGainPreset\('([^']+)'\)/)?.[1];
      if (p === preset) {
        btn.className = 'px-1.5 py-1 bg-emerald-600/30 text-emerald-300 border border-emerald-500/50 hover:bg-emerald-600 hover:text-white rounded text-center font-mono text-[11px] font-bold transition-colors cursor-pointer';
      } else {
        btn.className = 'px-1.5 py-1 bg-dark-card hover:bg-emerald-600 hover:text-white rounded border border-dark-border text-center font-mono text-[11px] text-slate-300 transition-colors cursor-pointer';
      }
    });
  }

  updateGainDaysAgoLabel();
  applyExploreFilters();
}

function handleExploreGainPresetChange(preset) {
  if (preset === 'custom') {
    state.exploreGainPreset = 'custom';
    const inputDate = document.getElementById('input-explore-gain-date');
    if (inputDate) {
      inputDate.classList.remove('hidden');
      if (!inputDate.value) {
        const { dateStr } = calculateGainDateFromPreset('20d');
        inputDate.value = dateStr;
        state.exploreGainDate = dateStr;
      } else {
        state.exploreGainDate = inputDate.value;
      }
    }
  } else {
    setExploreGainPreset(preset);
  }
}

function handleExploreGainCustomDateChange(dateStr) {
  if (!dateStr) return;
  state.exploreGainPreset = 'custom';
  state.exploreGainDate = dateStr;
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr);
  target.setHours(0, 0, 0, 0);
  const diffMs = today.getTime() - target.getTime();
  const calDays = Math.max(1, Math.round(diffMs / 86400000));
  state.exploreGainDays = Math.max(1, Math.round(calDays * (5 / 7)));

  const selPreset = document.getElementById('select-filter-gain-preset');
  if (selPreset) selPreset.value = 'custom';

  const popoverDateInput = document.getElementById('popover-gain-date-input');
  if (popoverDateInput) popoverDateInput.value = dateStr;

  updateGainDaysAgoLabel();
  applyExploreFilters();
}

function handleExploreCustomGainDatePicked(dateStr) {
  if (!dateStr) return;
  state.exploreGainPreset = 'custom';
  state.exploreGainDate = dateStr;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(dateStr);
  target.setHours(0, 0, 0, 0);
  const diffMs = today.getTime() - target.getTime();
  const calDays = Math.max(1, Math.round(diffMs / 86400000));
  state.exploreGainDays = Math.max(1, Math.round(calDays * (5 / 7)));

  const selPreset = document.getElementById('select-filter-gain-preset');
  const inputDate = document.getElementById('input-explore-gain-date');
  if (selPreset) selPreset.value = 'custom';
  if (inputDate) {
    inputDate.value = dateStr;
    inputDate.classList.remove('hidden');
  }

  updateGainDaysAgoLabel();
  applyExploreFilters();
}

function getExploreEmaAlignInfo(s) {
  const ltp = Number(s.ltp || s.close || s.price || 0);
  const e10 = (typeof s.ema10 === "number") ? s.ema10 : (s.emas && typeof s.emas["10"] === "number" ? s.emas["10"] : (s.emas && typeof s.emas[10] === "number" ? s.emas[10] : null));
  const e20 = (typeof s.ema20 === "number") ? s.ema20 : (s.emas && typeof s.emas["20"] === "number" ? s.emas["20"] : (s.emas && typeof s.emas[20] === "number" ? s.emas[20] : null));
  const e50 = (typeof s.ema50 === "number") ? s.ema50 : (s.emas && typeof s.emas["50"] === "number" ? s.emas["50"] : (s.emas && typeof s.emas[50] === "number" ? s.emas[50] : null));
  const e150 = (typeof s.ema150 === "number") ? s.ema150 : (s.emas && typeof s.emas["150"] === "number" ? s.emas["150"] : (s.emas && typeof s.emas[150] === "number" ? s.emas[150] : null));
  const hasAll = (e10 !== null && e20 !== null && e50 !== null && e150 !== null);
  const hasAny = (e10 !== null || e20 !== null || e50 !== null || e150 !== null);
  if (!hasAny || ltp <= 0) return { aligned: false, incomplete: true, score: -1, label: "N/A" };
  if (hasAll) {
    const full = (ltp > e10 && e10 > e20 && e20 > e50 && e50 > e150);
    if (full) return { aligned: true, incomplete: false, score: 100, label: "Aligned" };
    let pts = 0;
    if (ltp > e10) pts += 1;
    if (e10 > e20) pts += 1;
    if (e20 > e50) pts += 1;
    if (e50 > e150) pts += 1;
    return { aligned: false, incomplete: false, score: pts * 10, label: `${pts}/4` };
  }
  if (e10 !== null && e20 !== null && ltp > e10 && e10 > e20 && (e50 === null || e20 > e50)) {
    return { aligned: true, incomplete: true, score: 90, label: "Aligned*" };
  }
  return { aligned: false, incomplete: true, score: 0, label: "0/4" };
}

function updateExploreSectorLabel() {
  const lbl = document.getElementById("label-explore-sector");
  if (!lbl) return;
  const selected = state.exploreFilters?.sectors || [];
  if (selected.length === 0) {
    lbl.textContent = "All Sectors";
  } else if (selected.length === 1) {
    lbl.textContent = selected[0] === "__IPO__" ? "🆕 IPO" : selected[0];
  } else {
    lbl.textContent = `${selected.length} Sectors`;
  }
}

function toggleExploreSectorDropdown(e) {
  if (e) { e.stopPropagation(); e.preventDefault(); }
  const dd = document.getElementById("dropdown-explore-sector");
  if (!dd) return;
  const isHidden = dd.classList.contains("hidden");
  if (isHidden) {
    populateExploreSectorOptions();
    dd.classList.remove("hidden");
  } else {
    dd.classList.add("hidden");
  }
}

window.addEventListener("click", (e) => {
  const wrap = document.getElementById("wrapper-explore-sector");
  const dd = document.getElementById("dropdown-explore-sector");
  if (wrap && dd && !wrap.contains(e.target)) dd.classList.add("hidden");
});

function onExploreSectorToggle(val, checked) {
  let list = [...(state.exploreFilters.sectors || [])];
  if (checked) {
    if (!list.includes(val)) list.push(val);
  } else {
    list = list.filter(x => x !== val);
  }
  state.exploreFilters.sectors = list;
  state.explorePage = 1;
  updateExploreSectorLabel();
  applyExploreFilters();
}

function clearExploreSectors() {
  state.exploreFilters.sectors = [];
  state.explorePage = 1;
  updateExploreSectorLabel();
  populateExploreSectorOptions();
  applyExploreFilters();
}

function populateExploreSectorOptions() {
  const dd = document.getElementById("dropdown-explore-sector");
  if (!dd) return;
  const counts = {};
  let ipoCount = 0;
  for (const s of state.exploreStocks || []) {
    const sec = s.sector || "General";
    counts[sec] = (counts[sec] || 0) + 1;
    if (s.isIpo) ipoCount++;
  }
  const sectors = Object.keys(counts).sort((a, b) => a.localeCompare(b));
  const selected = state.exploreFilters?.sectors || [];
  const escAttr = (v) => String(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  let html = `
    <div class="pb-2 mb-1.5 flex items-center justify-between border-b border-dark-border/60 sticky top-0 bg-slate-900/95 z-10">
      <span class="font-bold text-slate-200 text-[11px]">Select Sectors (${selected.length || "All"})</span>
      <button type="button" onclick="clearExploreSectors()" class="text-[10px] text-rose-400 hover:text-rose-300 font-semibold cursor-pointer">Clear (All)</button>
    </div>
    <label class="flex items-center justify-between gap-2 px-1.5 py-1 rounded hover:bg-slate-800/70 cursor-pointer select-none text-amber-300">
      <span class="flex items-center gap-2 truncate"><input type="checkbox" value="__IPO__" ${selected.includes("__IPO__") ? "checked" : ""} onchange="onExploreSectorToggle('__IPO__', this.checked)" class="rounded border-slate-700 bg-dark-bg text-emerald-500 w-3.5 h-3.5 cursor-pointer"><span>🆕 IPO</span></span>
      <span class="text-[10px] font-mono text-slate-400">${ipoCount}</span>
    </label>
  `;
  for (const sec of sectors) {
    const checked = selected.includes(sec) ? "checked" : "";
    const safe = escAttr(sec);
    html += `
      <label class="flex items-center justify-between gap-2 px-1.5 py-1 rounded hover:bg-slate-800/70 cursor-pointer select-none text-slate-200">
        <span class="flex items-center gap-2 truncate"><input type="checkbox" value="${safe}" ${checked} onchange="onExploreSectorToggle(this.value, this.checked)" class="rounded border-slate-700 bg-dark-bg text-emerald-500 w-3.5 h-3.5 cursor-pointer"><span class="truncate">${safe}</span></span>
        <span class="text-[10px] font-mono text-slate-400 shrink-0">${counts[sec]}</span>
      </label>
    `;
  }
  dd.innerHTML = html;
  updateExploreSectorLabel();
}

function handleExploreFilterChange() {
  const inputRsi = document.getElementById('input-filter-rsi');
  const selRvolPeriod = document.getElementById('select-filter-rvol-period');
  const selRvolMult = document.getElementById('select-filter-rvol-mult');
  const selEmaPosture = document.getElementById('select-filter-ema-posture');
  const selEmaFast = document.getElementById('select-filter-ema-fast');
  const selEmaSlow = document.getElementById('select-filter-ema-slow');
  const selCrossDir = document.getElementById('select-filter-cross-dir');
  const selCrossDays = document.getElementById('select-filter-cross-days');
  const sel52wh = document.getElementById('select-filter-52wh');
  const selDailyPivot = document.getElementById('select-filter-daily-pivot');
  const selWeeklyPivot = document.getElementById('select-filter-weekly-pivot');

  const rsiVal = inputRsi?.value ? parseFloat(inputRsi.value) : null;
  state.exploreFilters.rsiMin = (rsiVal !== null && !isNaN(rsiVal)) ? rsiVal : null;
  state.exploreFilters.rvolPeriod = selRvolPeriod?.value || 'd20';
  state.exploreFilters.rvolMult = selRvolMult?.value || 'all';
  if (selEmaPosture) state.exploreFilters.emaPosture = selEmaPosture.value || 'all';
  state.exploreFilters.emaFast = selEmaFast?.value || '10';
  state.exploreFilters.emaSlow = selEmaSlow?.value || '20';
  state.exploreFilters.crossDir = selCrossDir?.value || 'all';
  state.exploreFilters.crossDays = selCrossDays?.value || 'all';
  state.exploreFilters.dist52wh = sel52wh?.value || 'all';
  state.exploreFilters.dailyPivot = selDailyPivot?.value || 'all';
  state.exploreFilters.weeklyPivot = selWeeklyPivot?.value || 'all';
  state.explorePage = 1;

  // Update visual labels
  const lblRsi = document.getElementById('label-filter-rsi');
  const lblRvol = document.getElementById('label-filter-rvol');
  const lblEma = document.getElementById('label-filter-ema');
  const lblCross = document.getElementById('label-filter-cross');
  const lbl52wh = document.getElementById('label-filter-52wh');
  const lblPivot = document.getElementById('label-filter-pivot');
  const chkStocks = document.getElementById('chk-explore-stocks');
  const chkIndices = document.getElementById('chk-explore-indices');
  if (chkStocks) chkStocks.checked = true;
  if (chkIndices) chkIndices.checked = true;

  if (lblRsi) lblRsi.textContent = state.exploreFilters.rsiMin !== null ? `> ${state.exploreFilters.rsiMin}` : 'All';
  if (lblRvol) lblRvol.textContent = state.exploreFilters.rvolMult === 'all' ? 'All' : `>${state.exploreFilters.rvolMult}x (${state.exploreFilters.rvolPeriod.toUpperCase()})`;
  if (lblEma) lblEma.textContent = state.exploreFilters.emaPosture === 'all' ? 'All' : (state.exploreFilters.emaPosture === 'emas_aligned' ? 'Aligned ⚡' : 'Active');
  if (lblCross) {
    const crossLabel = (state.exploreFilters.crossDir === 'all' && state.exploreFilters.crossDays === 'all')
      ? `${state.exploreFilters.emaFast}/${state.exploreFilters.emaSlow}`
      : `${state.exploreFilters.emaFast}/${state.exploreFilters.emaSlow} (${state.exploreFilters.crossDir !== 'all' ? state.exploreFilters.crossDir : ''}${state.exploreFilters.crossDays !== 'all' ? ' ≤' + state.exploreFilters.crossDays + 'd' : ''})`;
    lblCross.textContent = crossLabel;
  }
  if (lbl52wh) {
    if (state.exploreFilters.dist52wh === 'all') {
      lbl52wh.textContent = state.exploreGainPreset !== 'custom' ? state.exploreGainPreset.toUpperCase() : 'Custom';
    } else {
      lbl52wh.textContent = 'Active';
    }
  }
  if (lblPivot) lblPivot.textContent = (state.exploreFilters.dailyPivot === 'all' && state.exploreFilters.weeklyPivot === 'all') ? 'All' : 'Filtered';

  updateExploreEmasAlignedPillUI();

  // Update dynamic column headers
  const thCross = document.getElementById('th-explore-ema-cross');
  if (thCross) {
    thCross.textContent = `EMA Cross (${state.exploreFilters.emaFast}/${state.exploreFilters.emaSlow}) ⇅`;
    thCross.title = `Days elapsed since ${state.exploreFilters.emaFast} / ${state.exploreFilters.emaSlow} EMA crossover occurred`;
  }

  applyExploreFilters();
}

function resetExploreFilters() {
  state.exploreFilters = { showStocks: true, showIndices: true,
    segment: 'all',
    sectors: [],
    search: '',
    rsiMin: null,
    rvolPeriod: 'd20',
    rvolMult: 'all',
    emaPosture: 'all',
    emaFast: '10',
    emaSlow: '20',
    crossDir: 'all',
    crossDays: 'all',
    dist52wh: 'all',
    dailyPivot: 'all',
    weeklyPivot: 'all'
  };
  state.exploreGainPreset = '20d';
  state.exploreGainDate = null;
  state.exploreGainDays = 20;
  state.explorePage = 1;
  state.exploreSortField = 'rank';
  state.exploreSortAsc = true;

  const inputSearch = document.getElementById('input-explore-search');
  if (inputSearch) inputSearch.value = '';
  const selSector = document.getElementById('select-explore-sector');
  if (selSector) selSector.value = 'all';

  const inputRsi = document.getElementById('input-filter-rsi');
  if (inputRsi) inputRsi.value = '';

  const selRvolPeriod = document.getElementById('select-filter-rvol-period');
  const selRvolMult = document.getElementById('select-filter-rvol-mult');
  const selEmaPosture = document.getElementById('select-filter-ema-posture');
  const selEmaFast = document.getElementById('select-filter-ema-fast');
  const selEmaSlow = document.getElementById('select-filter-ema-slow');
  const selCrossDir = document.getElementById('select-filter-cross-dir');
  const selCrossDays = document.getElementById('select-filter-cross-days');
  const sel52wh = document.getElementById('select-filter-52wh');
  const selDailyPivot = document.getElementById('select-filter-daily-pivot');
  const selWeeklyPivot = document.getElementById('select-filter-weekly-pivot');
  const selGainPreset = document.getElementById('select-filter-gain-preset');
  const inputGainDate = document.getElementById('input-explore-gain-date');

  if (selRvolPeriod) selRvolPeriod.value = 'd20';
  if (selRvolMult) selRvolMult.value = 'all';
  if (selEmaPosture) selEmaPosture.value = 'all';
  if (selEmaFast) selEmaFast.value = '10';
  if (selEmaSlow) selEmaSlow.value = '20';
  if (selCrossDir) selCrossDir.value = 'all';
  if (selCrossDays) selCrossDays.value = 'all';
  if (sel52wh) sel52wh.value = 'all';
  if (selDailyPivot) selDailyPivot.value = 'all';
  if (selWeeklyPivot) selWeeklyPivot.value = 'all';
  if (selGainPreset) selGainPreset.value = '20d';
  if (inputGainDate) {
    inputGainDate.value = '';
    inputGainDate.classList.add('hidden');
  }

  document.querySelectorAll('.explore-seg-pill').forEach(pill => {
    if (pill.dataset.exploreSeg === 'all') {
      pill.className = 'explore-seg-pill active px-2.5 py-1 rounded-lg text-xs font-semibold transition-all bg-emerald-600 text-white shadow-sm cursor-pointer';
    } else if (pill.dataset.exploreSeg === 'fno') {
      pill.className = 'explore-seg-pill px-2.5 py-1 rounded-lg text-xs font-medium transition-all bg-dark-card text-purple-300 hover:text-purple-200 border border-purple-500/30 hover:border-purple-500/50 cursor-pointer';
    } else {
      pill.className = 'explore-seg-pill px-2.5 py-1 rounded-lg text-xs font-medium transition-all bg-dark-card text-slate-400 hover:text-white border border-dark-border cursor-pointer';
    }
  });

  const lblRsi = document.getElementById('label-filter-rsi');
  const lblRvol = document.getElementById('label-filter-rvol');
  const lblEma = document.getElementById('label-filter-ema');
  const lblCross = document.getElementById('label-filter-cross');
  const lbl52wh = document.getElementById('label-filter-52wh');
  const lblPivot = document.getElementById('label-filter-pivot');
  const chkStocks = document.getElementById('chk-explore-stocks');
  const chkIndices = document.getElementById('chk-explore-indices');
  if (chkStocks) chkStocks.checked = true;
  if (chkIndices) chkIndices.checked = true;

  if (lblRsi) lblRsi.textContent = 'All';
  if (lblRvol) lblRvol.textContent = 'All';
  if (lblEma) lblEma.textContent = 'All';
  if (lblCross) lblCross.textContent = 'All';
  if (lbl52wh) lbl52wh.textContent = '20D';
  if (lblPivot) lblPivot.textContent = 'All';

  const thCross = document.getElementById('th-explore-ema-cross');
  if (thCross) thCross.textContent = 'EMA Cross (10/20) ⇅';

  closeExploreGainDatePicker();
  updateExploreEmasAlignedPillUI();
  applyExploreFilters();
}

function handleExploreEntityTypeChange() {
  const chkStocks = document.getElementById('chk-explore-stocks');
  const chkIndices = document.getElementById('chk-explore-indices');
  state.exploreFilters.showStocks = chkStocks ? chkStocks.checked : true;
  state.exploreFilters.showIndices = chkIndices ? chkIndices.checked : true;
  state.explorePage = 1;
  applyExploreFilters();
}
window.handleExploreEntityTypeChange = handleExploreEntityTypeChange;

function applyExploreFilters() {
  let list = [...(state.exploreStocks || [])];
  if (state.exploreFilters) {
    const showStk = state.exploreFilters.showStocks !== false;
    const showIdx = state.exploreFilters.showIndices !== false;
    list = list.filter(s => (s.isIndex ? showIdx : showStk));
  }
  const f = state.exploreFilters;

  // Precompute custom gain for all candidate stocks based on current active gain reference
  list.forEach(s => {
    s._customGain = computeStockCustomGain(s, state.exploreGainDate, state.exploreGainDays);
  });

  // 1. Segment Filter (All, Large/LC, Mid/MC, Small/SC, Micro/MIC, MidSmall, F&O)
  if (f.segment && f.segment !== 'all') {
    if (f.segment === 'fno') {
      list = list.filter(s => isFnoStock(s));
    } else if (f.segment === 'midsmall') {
      list = list.filter(s => s.capCategory === 'mid' || s.capCategory === 'small');
    } else {
      list = list.filter(s => s.capCategory === f.segment);
    }
  }

  // 1b. Multi-Select Sector Filter
  if (Array.isArray(f.sectors) && f.sectors.length > 0) {
    const wantIpo = f.sectors.includes("__IPO__");
    list = list.filter(s => (wantIpo && Boolean(s.isIpo)) || f.sectors.includes(s.sector || "General"));
  }

  // 2. Search Box (Symbol or Name)
  if (f.search) {
    const q = f.search;
    list = list.filter(s => s.symbol.toLowerCase().includes(q) || (s.name || '').toLowerCase().includes(q));
  }

  // 3. Custom RSI Filter: strictly RSI > user input value
  if (f.rsiMin !== null && !isNaN(f.rsiMin)) {
    list = list.filter(s => typeof s.rsi === 'number' && s.rsi !== 50 && s.rsi !== 50.0 && s.rsi > f.rsiMin);
  }

  // 4. RVOL Lookback & Multiplier
  if (f.rvolMult && f.rvolMult !== 'all') {
    const minM = parseFloat(f.rvolMult);
    const periodKey = f.rvolPeriod || 'd20';
    list = list.filter(s => {
      const val = s.rvols ? s.rvols[periodKey] : s.rvol;
      return (val || 0) >= minM;
    });
  }

  // 5. EMA Traffic Lights Posture (10, 20, 50, 150)
  if (f.emaPosture && f.emaPosture !== 'all') {
    if (f.emaPosture === 'emas_aligned' || f.emaPosture === 'aligned') {
      list = list.filter(s => {
        const ltp = Number(s.ltp || s.close || s.price || 0);
        const e10 = (typeof s.ema10 === 'number') ? s.ema10 : (s.emas && typeof s.emas['10'] === 'number' ? s.emas['10'] : (s.emas && typeof s.emas[10] === 'number' ? s.emas[10] : null));
        const e20 = (typeof s.ema20 === 'number') ? s.ema20 : (s.emas && typeof s.emas['20'] === 'number' ? s.emas['20'] : (s.emas && typeof s.emas[20] === 'number' ? s.emas[20] : null));
        const e50 = (typeof s.ema50 === 'number') ? s.ema50 : (s.emas && typeof s.emas['50'] === 'number' ? s.emas['50'] : (s.emas && typeof s.emas[50] === 'number' ? s.emas[50] : null));
        const e150 = (typeof s.ema150 === 'number') ? s.ema150 : (s.emas && typeof s.emas['150'] === 'number' ? s.emas['150'] : (s.emas && typeof s.emas[150] === 'number' ? s.emas[150] : null));

        const hasAllEmas = (e10 !== null && e20 !== null && e50 !== null && e150 !== null);
        const hasAnyEma = (e10 !== null || e20 !== null || e50 !== null || e150 !== null);

        // If stock has no price or no EMA data at all, exclude it from EMAs Aligned
        if (!hasAnyEma || ltp <= 0) return false;

        if (hasAllEmas) {
          // Strict simultaneous bullish alignment: Price > 10 > 20 > 50 > 150
          return (ltp > e10 && e10 > e20 && e20 > e50 && e50 > e150);
        }
        // If all 4 EMAs are not available (e.g. recent IPOs), ensure available EMAs are strictly aligned:
        if (e10 !== null && e20 !== null) {
          if (ltp <= e10 || e10 <= e20) return false;
          if (e50 !== null && e20 <= e50) return false;
          return true;
        }
        return false;
      });
    } else if (f.emaPosture === 'all_green') list = list.filter(s => s.aboveEma10 && s.aboveEma20 && s.aboveEma50 && s.aboveEma150);
    else if (f.emaPosture === 'gt50') list = list.filter(s => s.aboveEma50);
    else if (f.emaPosture === 'gt150') list = list.filter(s => s.aboveEma150);
    else if (f.emaPosture === 'gt20_50') list = list.filter(s => s.aboveEma20 && s.aboveEma50);
    else if (f.emaPosture === 'below_all') list = list.filter(s => !s.aboveEma10 && !s.aboveEma20 && !s.aboveEma50 && !s.aboveEma150);
  }

  // Precompute dynamic EMA cross & accurate 52W High for all candidate stocks
  const fastP = f.emaFast || '10';
  const slowP = f.emaSlow || '20';
  list.forEach(s => {
    s._currentCross = computeStockEmaCross(s, fastP, slowP);
    const raw52w = Number(s.high52w || s.fiftyTwoWeekHigh || s.high_52w || 0);
    const valid52w = Math.max(Number(s.ltp || s.close || 0), Number(s.dayHigh || 0), raw52w);
    s.pctFrom52wHigh = valid52w > 0 ? Math.min(0, Number((((Number(s.ltp || 0) - valid52w) / valid52w) * 100).toFixed(1))) : 0;
    s.high52w = valid52w;
  });

  // 6. Dynamic EMA Cross Lookback
  if (f.crossDir && f.crossDir !== 'all') {
    list = list.filter(s => s._currentCross && s._currentCross.direction === f.crossDir);
  }
  if (f.crossDays && f.crossDays !== 'all') {
    const maxDays = parseInt(f.crossDays, 10);
    list = list.filter(s => s._currentCross && typeof s._currentCross.daysAgo === 'number' && s._currentCross.daysAgo <= maxDays);
  }

  // 7. % From 52-Week High & Lookback Gains
  if (f.dist52wh && f.dist52wh !== 'all') {
    if (f.dist52wh === 'at_high') list = list.filter(s => (s.pctFrom52wHigh || 0) >= -0.5);
    else if (f.dist52wh === 'within_2') list = list.filter(s => (s.pctFrom52wHigh || 0) >= -2.0);
    else if (f.dist52wh === 'within_5') list = list.filter(s => (s.pctFrom52wHigh || 0) >= -5.0);
    else if (f.dist52wh === 'within_10') list = list.filter(s => (s.pctFrom52wHigh || 0) >= -10.0);
    else if (f.dist52wh === 'gain_gt_0') list = list.filter(s => (s._customGain || 0) > 0);
    else if (f.dist52wh === 'gain_gt_5') list = list.filter(s => (s._customGain || 0) >= 5);
    else if (f.dist52wh === 'gain_gt_10') list = list.filter(s => (s._customGain || 0) >= 10);
    else if (f.dist52wh === 'gain_gt_20') list = list.filter(s => (s._customGain || 0) >= 20);
    else if (f.dist52wh === 'gain_lt_0') list = list.filter(s => (s._customGain || 0) < 0);
    else if (f.dist52wh === 'gain_lt_minus5') list = list.filter(s => (s._customGain || 0) <= -5);
    else if (f.dist52wh === 'gain_20d_10') list = list.filter(s => s.gains && s.gains.d20 >= 10);
    else if (f.dist52wh === 'gain_30d_20') list = list.filter(s => s.gains && s.gains.d30 >= 20);
  }

  // 8. Daily Floor Pivots
  if (f.dailyPivot && f.dailyPivot !== 'all') {
    list = list.filter(s => s.dailyPivot && s.dailyPivot.regime === f.dailyPivot);
  }

  // 9. Weekly Floor Pivots
  if (f.weeklyPivot && f.weeklyPivot !== 'all') {
    list = list.filter(s => s.weeklyPivot && s.weeklyPivot.regime === f.weeklyPivot);
  }

  // 10. Sorting
  const isEmaAlignedFilter = (f.emaPosture === 'emas_aligned' || f.emaPosture === 'aligned');
  if (isEmaAlignedFilter) {
    list.forEach(s => {
      const e10 = (typeof s.ema10 === 'number') ? s.ema10 : (s.emas && typeof s.emas['10'] === 'number' ? s.emas['10'] : (s.emas && typeof s.emas[10] === 'number' ? s.emas[10] : null));
      const e20 = (typeof s.ema20 === 'number') ? s.ema20 : (s.emas && typeof s.emas['20'] === 'number' ? s.emas['20'] : (s.emas && typeof s.emas[20] === 'number' ? s.emas[20] : null));
      const e50 = (typeof s.ema50 === 'number') ? s.ema50 : (s.emas && typeof s.emas['50'] === 'number' ? s.emas['50'] : (s.emas && typeof s.emas[50] === 'number' ? s.emas[50] : null));
      const e150 = (typeof s.ema150 === 'number') ? s.ema150 : (s.emas && typeof s.emas['150'] === 'number' ? s.emas['150'] : (s.emas && typeof s.emas[150] === 'number' ? s.emas[150] : null));
      s._emaIncomplete = (e10 === null || e20 === null || e50 === null || e150 === null);
    });
  }

  list.sort((a, b) => {
    if (isEmaAlignedFilter) {
      if (a._emaIncomplete !== b._emaIncomplete) {
        return a._emaIncomplete ? 1 : -1;
      }
    }
    let vA = a[state.exploreSortField];
    let vB = b[state.exploreSortField];

    if (state.exploreSortField === 'crossDaysAgo') {
      const isBullA = a._currentCross ? a._currentCross.isBullish : true;
      const daysA = (a._currentCross && typeof a._currentCross.daysAgo === 'number') ? a._currentCross.daysAgo : 9999;
      vA = isBullA ? daysA : -daysA;

      const isBullB = b._currentCross ? b._currentCross.isBullish : true;
      const daysB = (b._currentCross && typeof b._currentCross.daysAgo === 'number') ? b._currentCross.daysAgo : 9999;
      vB = isBullB ? daysB : -daysB;
    } else if (state.exploreSortField === 'pctFrom52wHigh') {
      vA = typeof a.pctFrom52wHigh === 'number' ? a.pctFrom52wHigh : -999;
      vB = typeof b.pctFrom52wHigh === 'number' ? b.pctFrom52wHigh : -999;
    } else if (state.exploreSortField === 'customGain' || state.exploreSortField === 'gain20d') {
      vA = a._customGain !== undefined ? a._customGain : (a.gains ? a.gains.d20 : 0);
      vB = b._customGain !== undefined ? b._customGain : (b.gains ? b.gains.d20 : 0);
    } else if (state.exploreSortField === 'dailyPivot') {
      vA = a.dailyPivot ? a.dailyPivot.regime : '';
      vB = b.dailyPivot ? b.dailyPivot.regime : '';
    } else if (state.exploreSortField === 'rsRating') {
      vA = typeof a.rsRating === 'number' ? a.rsRating : -1;
      vB = typeof b.rsRating === 'number' ? b.rsRating : -1;
    } else if (state.exploreSortField === 'emaAlign') {
      vA = getExploreEmaAlignInfo(a).score;
      vB = getExploreEmaAlignInfo(b).score;
    } else if (state.exploreSortField === 'weeklyPivot') {
      vA = a.weeklyPivot ? a.weeklyPivot.regime : '';
      vB = b.weeklyPivot ? b.weeklyPivot.regime : '';
    }

    if (vA === undefined || vA === null) vA = 0;
    if (vB === undefined || vB === null) vB = 0;
    if (typeof vA === 'string') {
      return state.exploreSortAsc ? vA.localeCompare(vB) : vB.localeCompare(vA);
    }
    return state.exploreSortAsc ? (vA - vB) : (vB - vA);
  });

  state.exploreFilteredStocks = list;

  // Update Summary Badges
  const badgeSummary = document.getElementById('badge-explore-summary');
  if (badgeSummary) {
    badgeSummary.textContent = `Showing ${list.length} of ${state.exploreStocks.length} Stocks`;
  }

  renderExploreTable();
}

const EXPLORE_COLUMNS_DEF = [
  { key: "rank", label: "#" },
  { key: "watchlist", label: "Watchlist ★" },
  { key: "symbol", label: "Stock" },
  { key: "sector", label: "Sector" },
  { key: "cap", label: "Cap / MCap" },
  { key: "ltp", label: "LTP (₹)" },
  { key: "chg", label: "1D %" },
  { key: "rs", label: "RS" },
  { key: "rsi", label: "RSI(14)" },
  { key: "rvol", label: "RVOL" },
  { key: "emaAlign", label: "EMA Align" },
  { key: "emaCross", label: "EMA Cross" },
  { key: "pct52wh", label: "% 52WH" },
  { key: "gain", label: "Gain" },
  { key: "dPivot", label: "D-Pivot" },
  { key: "wPivot", label: "W-Pivot" }
];

function getExploreVisibleCols() {
  if (!state.exploreVisibleCols) {
    const def = {};
    EXPLORE_COLUMNS_DEF.forEach(c => { def[c.key] = true; });
    try {
      const saved = JSON.parse(localStorage.getItem("sangam_explore_visible_cols") || "null");
      if (saved && typeof saved === "object") {
        state.exploreVisibleCols = { ...def, ...saved };
      } else {
        state.exploreVisibleCols = def;
      }
    } catch (_) {
      state.exploreVisibleCols = def;
    }
  }
  return state.exploreVisibleCols;
}

function toggleExploreColumnsDropdown(e) {
  if (e) { e.stopPropagation(); e.preventDefault(); }
  const dd = document.getElementById("dropdown-explore-columns");
  if (!dd) return;
  const isHidden = dd.classList.contains("hidden");
  if (isHidden) {
    renderExploreColumnsDropdown();
    dd.classList.remove("hidden");
  } else {
    dd.classList.add("hidden");
  }
}

window.addEventListener("click", (e) => {
  const wrap = document.getElementById("wrapper-explore-columns");
  const dd = document.getElementById("dropdown-explore-columns");
  if (wrap && dd && !wrap.contains(e.target)) dd.classList.add("hidden");
});

function onExploreColumnToggle(colKey, visible) {
  const cols = getExploreVisibleCols();
  cols[colKey] = Boolean(visible);
  try { localStorage.setItem("sangam_explore_visible_cols", JSON.stringify(cols)); } catch (_) {}
  applyExploreColumnVisibility();
}

function showAllExploreColumns() {
  const cols = getExploreVisibleCols();
  EXPLORE_COLUMNS_DEF.forEach(c => { cols[c.key] = true; });
  try { localStorage.setItem("sangam_explore_visible_cols", JSON.stringify(cols)); } catch (_) {}
  renderExploreColumnsDropdown();
  applyExploreColumnVisibility();
}

function renderExploreColumnsDropdown() {
  const dd = document.getElementById("dropdown-explore-columns");
  if (!dd) return;
  const cols = getExploreVisibleCols();
  let html = `
    <div class="pb-2 mb-1.5 flex items-center justify-between border-b border-dark-border/60">
      <span class="font-bold text-slate-200 text-[11px]">Visible Columns</span>
      <button type="button" onclick="showAllExploreColumns()" class="text-[10px] text-emerald-400 hover:text-emerald-300 font-semibold cursor-pointer">Show All</button>
    </div>
    <div class="flex flex-col gap-0.5">
  `;
  EXPLORE_COLUMNS_DEF.forEach(c => {
    const chk = cols[c.key] !== false ? "checked" : "";
    html += `
      <label class="flex items-center gap-2 px-1.5 py-1 rounded hover:bg-slate-800/70 cursor-pointer select-none text-slate-200">
        <input type="checkbox" ${chk} onchange="onExploreColumnToggle('${c.key}', this.checked)" class="rounded border-slate-700 bg-dark-bg text-emerald-500 w-3.5 h-3.5 cursor-pointer">
        <span>${c.label}</span>
      </label>
    `;
  });
  html += "</div>";
  dd.innerHTML = html;
}

function applyExploreColumnVisibility() {
  const table = document.getElementById("table-explore");
  if (!table) return;
  const cols = getExploreVisibleCols();
  table.querySelectorAll("[data-exp-col]").forEach(el => {
    const k = el.getAttribute("data-exp-col");
    if (k && cols[k] === false) el.classList.add("hidden");
    else el.classList.remove("hidden");
  });
}

function renderExploreTable() {
  const tbody = document.getElementById('explore-tbody');
  const paginationInfo = document.getElementById('explore-pagination-info');
  const pageNumDisplay = document.getElementById('explore-current-page-num');
  const btnPrev = document.getElementById('btn-explore-prev');
  const btnNext = document.getElementById('btn-explore-next');

  if (!tbody) return;
  tbody.innerHTML = '';

  const total = state.exploreFilteredStocks.length;
  const pageSize = state.explorePageSize === 'all' ? total : parseInt(state.explorePageSize, 10);
  const totalPages = Math.max(1, Math.ceil(total / (pageSize || 1)));

  if (state.explorePage > totalPages) state.explorePage = totalPages;
  if (state.explorePage < 1) state.explorePage = 1;

  const startIdx = state.explorePageSize === 'all' ? 0 : (state.explorePage - 1) * pageSize;
  const endIdx = state.explorePageSize === 'all' ? total : Math.min(startIdx + pageSize, total);
  const pageStocks = state.exploreFilteredStocks.slice(startIdx, endIdx);

  if (paginationInfo) {
    paginationInfo.innerHTML = `Showing <strong>${total > 0 ? startIdx + 1 : 0}–${endIdx}</strong> of <strong>${total}</strong> matching stocks (${state.exploreStocks.length} universe)`;
  }
  if (pageNumDisplay) pageNumDisplay.textContent = `${state.explorePage} / ${totalPages}`;
  if (btnPrev) btnPrev.disabled = state.explorePage <= 1;
  if (btnNext) btnNext.disabled = state.explorePage >= totalPages;

  // Update table header dynamic labels
  const thCross = document.getElementById('th-explore-ema-cross');
  if (thCross) {
    thCross.textContent = `EMA Cross (${state.exploreFilters.emaFast}/${state.exploreFilters.emaSlow}) ⇅`;
  }

  const lblGainCol = document.getElementById('label-explore-gain-col');
  if (lblGainCol) {
    lblGainCol.textContent = getGainColumnTitleText();
  }

  const sortIconGain = document.getElementById('sort-icon-explore-gain');
  if (sortIconGain) {
    if (state.exploreSortField === 'customGain' || state.exploreSortField === 'gain20d') {
      sortIconGain.textContent = state.exploreSortAsc ? '▲' : '▼';
      sortIconGain.className = 'text-emerald-400 font-bold text-[10px]';
    } else {
      sortIconGain.textContent = '⇅';
      sortIconGain.className = 'text-slate-400 text-[10px]';
    }
  }

  if (pageStocks.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="15" class="py-10 text-center text-slate-500 font-sans">
          <i data-lucide="filter-x" class="w-8 h-8 mx-auto mb-2 text-slate-600"></i>
          <p class="font-bold text-slate-400">No stocks match the selected multi-factor criteria</p>
          <button onclick="resetExploreFilters()" class="mt-2 px-3 py-1 bg-emerald-600/20 text-emerald-400 hover:bg-emerald-600 hover:text-white rounded-lg text-xs font-semibold transition-all cursor-pointer">Reset All Filters</button>
        </td>
      </tr>
    `;
    lucide.createIcons();
    return;
  }

  pageStocks.forEach((stk, idx) => {
    const tr = document.createElement('tr');
    tr.className = 'dense-row stock-row cursor-pointer select-none';
    tr.id = `explore-row-${stk.symbol.toUpperCase()}`;
    tr.dataset.symbol = stk.symbol.toUpperCase();

    const rowNum = startIdx + idx + 1;
    const isPos = (stk.changePercent || 0) >= 0;
    const chgClass = isPos ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' : 'text-rose-400 bg-rose-500/10 border-rose-500/20';
    const chgSign = isPos ? '+' : '';

    // Cap Badge Styling (LC, MC, SC, MIC)
    let capBadgeHtml = '<span class="cap-badge cap-badge-large">LC</span>';
    if (stk.capCategory === 'large') capBadgeHtml = '<span class="cap-badge cap-badge-large" title="Large Cap">LC</span>';
    else if (stk.capCategory === 'mid') capBadgeHtml = '<span class="cap-badge cap-badge-mid" title="Mid Cap">MC</span>';
    else if (stk.capCategory === 'small') capBadgeHtml = '<span class="cap-badge cap-badge-sc" title="Small Cap">SC</span>';
    else if (stk.capCategory === 'micro') capBadgeHtml = '<span class="cap-badge cap-badge-mic" title="Micro Cap">MIC</span>';

    // RSI Tag Color (Momentum-based: High RSI = Bullish Green, Low RSI = Bearish Red)
    let rsiColor = 'text-slate-300';
    let rsiDotBg = 'bg-slate-400';
    if (stk.rsi >= 70) { 
      rsiColor = 'text-emerald-400 font-bold'; 
      rsiDotBg = 'bg-emerald-400'; 
    } else if (stk.rsi >= 60) { 
      rsiColor = 'text-teal-300 font-semibold'; 
      rsiDotBg = 'bg-teal-400'; 
    } else if (stk.rsi <= 40) { 
      rsiColor = 'text-rose-400 font-bold'; 
      rsiDotBg = 'bg-rose-400'; 
    } else if (stk.rsi <= 45) { 
      rsiColor = 'text-amber-400 font-medium'; 
      rsiDotBg = 'bg-amber-400'; 
    }

    // RVOL Display
    const currentRvol = stk.rvols ? stk.rvols[state.exploreFilters.rvolPeriod || 'd20'] : stk.rvol;
    const isHighRvol = (currentRvol || 1) >= 1.5;

    // 4-in-1 EMA Matrix [10 20 50 150] (Screener pane aligned logic)
    const curPrice = Number(stk.ltp || stk.close || stk.price || 0);
    const e10 = (typeof stk.ema10 === 'number') ? stk.ema10 : (stk.emas && typeof stk.emas['10'] === 'number' ? stk.emas['10'] : (stk.emas && typeof stk.emas[10] === 'number' ? stk.emas[10] : null));
    const e20 = (typeof stk.ema20 === 'number') ? stk.ema20 : (stk.emas && typeof stk.emas['20'] === 'number' ? stk.emas['20'] : (stk.emas && typeof stk.emas[20] === 'number' ? stk.emas[20] : null));
    const e50 = (typeof stk.ema50 === 'number') ? stk.ema50 : (stk.emas && typeof stk.emas['50'] === 'number' ? stk.emas['50'] : (stk.emas && typeof stk.emas[50] === 'number' ? stk.emas[50] : null));
    const e150 = (typeof stk.ema150 === 'number') ? stk.ema150 : (stk.emas && typeof stk.emas['150'] === 'number' ? stk.emas['150'] : (stk.emas && typeof stk.emas[150] === 'number' ? stk.emas[150] : null));

    const hasE10 = e10 != null && e10 > 0;
    const hasE20 = e20 != null && e20 > 0;
    const hasE50 = e50 != null && e50 > 0;
    const hasE150 = e150 != null && e150 > 0;

    const b10 = hasE10 ? (curPrice > e10 ? 'above' : 'below') : (stk.aboveEma10 !== null && stk.aboveEma10 !== undefined ? (stk.aboveEma10 ? 'above' : 'below') : 'na');
    const b20 = hasE20 ? (curPrice > e20 ? 'above' : 'below') : (stk.aboveEma20 !== null && stk.aboveEma20 !== undefined ? (stk.aboveEma20 ? 'above' : 'below') : 'na');
    const b50 = hasE50 ? (curPrice > e50 ? 'above' : 'below') : (stk.aboveEma50 !== null && stk.aboveEma50 !== undefined ? (stk.aboveEma50 ? 'above' : 'below') : 'na');
    const b150 = hasE150 ? (curPrice > e150 ? 'above' : 'below') : (stk.aboveEma150 !== null && stk.aboveEma150 !== undefined ? (stk.aboveEma150 ? 'above' : 'below') : 'na');

    const emaBoxesHtml = `
      <div class="ema-matrix-container" title="Price vs EMAs [10 20 50 150] (Green = Above EMA, Red = Below EMA, Gray = Insufficient History)">
        <span class="ema-box ${b10}" title="EMA 10: ${hasE10 ? (curPrice > e10 ? 'Price Above (₹' + e10.toFixed(2) + ')' : 'Price Below (₹' + e10.toFixed(2) + ')') : (b10 === 'na' ? 'N/A' : (b10 === 'above' ? 'Above' : 'Below'))}">10</span>
        <span class="ema-box ${b20}" title="EMA 20: ${hasE20 ? (curPrice > e20 ? 'Price Above (₹' + e20.toFixed(2) + ')' : 'Price Below (₹' + e20.toFixed(2) + ')') : (b20 === 'na' ? 'N/A' : (b20 === 'above' ? 'Above' : 'Below'))}">20</span>
        <span class="ema-box ${b50}" title="EMA 50: ${hasE50 ? (curPrice > e50 ? 'Price Above (₹' + e50.toFixed(2) + ')' : 'Price Below (₹' + e50.toFixed(2) + ')') : (b50 === 'na' ? 'N/A' : (b50 === 'above' ? 'Above' : 'Below'))}">50</span>
        <span class="ema-box ${b150}" title="EMA 150: ${hasE150 ? (curPrice > e150 ? 'Price Above (₹' + e150.toFixed(2) + ')' : 'Price Below (₹' + e150.toFixed(2) + ')') : (b150 === 'na' ? 'N/A' : (b150 === 'above' ? 'Above' : 'Below'))}">150</span>
      </div>
    `;

    // Dynamic Fast/Slow EMA Crossover & Days Elapsed Tag
    const cross = stk._currentCross || computeStockEmaCross(stk, state.exploreFilters.emaFast, state.exploreFilters.emaSlow);
    const isBullCross = cross.isBullish;
    const crossClass = cross.label === '--'
      ? 'bg-slate-800/80 text-slate-500 border border-slate-700'
      : (isBullCross
        ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
        : 'bg-rose-500/15 text-rose-400 border border-rose-500/30');
    const crossLabel = cross.label || '--';
    const crossDateNote = cross.crossDate ? ` on ${cross.crossDate}` : '';
    const crossTitle = cross.label === '--'
      ? `Insufficient candle history for EMA(${cross.fastPeriod}/${cross.slowPeriod}) cross`
      : (cross.sinceStart
        ? `${isBullCross ? 'Bullish' : 'Bearish'}: EMA(${cross.fastPeriod}) ${isBullCross ? 'above' : 'below'} EMA(${cross.slowPeriod}) for entire ${cross.spanDays || '2Y'}d history`
        : (isBullCross
          ? `Bullish: Fast EMA (${cross.fastPeriod}) crossed above Slow EMA (${cross.slowPeriod}) ${cross.daysAgo}d ago${crossDateNote}`
          : `Bearish: Fast EMA (${cross.fastPeriod}) crossed below Slow EMA (${cross.slowPeriod}) ${cross.daysAgo}d ago${crossDateNote}`));

    // % From 52WH (Accurate, strictly <= 0%)
    const raw52w = Number(stk.high52w || stk.fiftyTwoWeekHigh || stk.high_52w || 0);
    const valid52w = Math.max(Number(stk.ltp || stk.close || 0), Number(stk.dayHigh || 0), raw52w);
    const dist52w = valid52w > 0 ? Math.min(0, Number((((Number(stk.ltp || 0) - valid52w) / valid52w) * 100).toFixed(1))) : 0;
    stk.pctFrom52wHigh = dist52w;
    stk.high52w = valid52w;
    const pct52whFormatted = dist52w >= -1.0 
      ? '<span class="text-emerald-400 font-bold font-mono">0.0% (52WH)</span>' 
      : `<span class="font-mono ${dist52w >= -5.0 ? 'text-emerald-400 font-semibold' : (dist52w >= -12.0 ? 'text-teal-300' : 'text-slate-400')}">${dist52w.toFixed(1)}%</span>`;

    // Custom Reference Date Gain
    const customGain = stk._customGain !== undefined ? stk._customGain : (stk.gains?.d20 || 0);
    const customGainClass = customGain >= 0 ? 'text-emerald-400 font-semibold' : 'text-rose-400 font-semibold';
    const customGainSign = customGain >= 0 ? '+' : '';

    // Daily Pivot Badge
    let dPivotClass = 'bg-dark-card text-slate-300 border-dark-border';
    if (stk.dailyPivot?.regime === 'above_r1') dPivotClass = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    else if (stk.dailyPivot?.regime === 'p_to_r1') dPivotClass = 'bg-blue-500/15 text-blue-300 border-blue-500/30';
    else if (stk.dailyPivot?.regime === 's1_to_p') dPivotClass = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    else if (stk.dailyPivot?.regime === 'below_s1') dPivotClass = 'bg-rose-500/15 text-rose-300 border-rose-500/30';

    // Weekly Pivot Badge
    let wPivotClass = 'bg-dark-card text-slate-300 border-dark-border';
    if (stk.weeklyPivot?.regime === 'above_r1') wPivotClass = 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    else if (stk.weeklyPivot?.regime === 'p_to_r1') wPivotClass = 'bg-blue-500/15 text-blue-300 border-blue-500/30';
    else if (stk.weeklyPivot?.regime === 's1_to_p') wPivotClass = 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    else if (stk.weeklyPivot?.regime === 'below_s1') wPivotClass = 'bg-rose-500/15 text-rose-300 border-rose-500/30';

    const symUpper = (stk.symbol || '').toUpperCase().trim();
    const isInWl = (state.watchlists || []).some(wl => (wl.stocks || []).some(s => String(s).toUpperCase().trim() === symUpper));

    tr.innerHTML = `
      <td data-exp-col="rank" class="text-center text-slate-500 font-mono text-[10px]">${rowNum}</td>
      <td data-exp-col="watchlist" class="text-center px-1">
        <button type="button" onclick="openExploreWatchlistPopover(event, '${symUpper}')" class="explore-wl-star-btn p-1 rounded hover:bg-amber-500/15 transition-colors cursor-pointer inline-flex items-center justify-center" data-wl-sym="${symUpper}" title="${isInWl ? 'Saved in Watchlist (Click to manage)' : 'Add to Watchlist'}">
          <i data-lucide="star" class="w-3.5 h-3.5 ${isInWl ? 'fill-amber-400 text-amber-400' : 'fill-none text-slate-500 hover:text-amber-400'}"></i>
        </button>
      </td>
      <td data-exp-col="symbol">
        <div class="flex items-center gap-1.5 leading-tight">
          <span class="font-bold font-mono text-slate-100 text-[11px] hover:text-emerald-400 transition-colors cursor-pointer" onclick="openStockChartModal('${stk.symbol}', '${(stk.name || stk.symbol).replace(/'/g, "\\'")}', state.exploreFilteredStocks)">${stk.symbol}</span>
          ${typeof getStockInfoButtonHtml === 'function' ? getStockInfoButtonHtml(stk.symbol, stk.name) : ''}
          ${getFnoBadgeHtml(stk.symbol)}
          ${getCircuitBadgeHtml(stk)}
        </div>
        <span class="text-[9.5px] text-slate-400 block line-clamp-1 max-w-[140px]">${stk.name || stk.symbol}</span>
      </td>
      <td data-exp-col="sector" class="px-3 text-[10.5px] text-teal-300 font-medium whitespace-nowrap max-w-[150px] truncate" title="${(stk.sector || '--').replace(/"/g, '&quot;')}">${stk.sector || '--'}</td>
      <td data-exp-col="cap" class="text-center">
        <div class="flex flex-col items-center leading-tight gap-0.5">
          ${capBadgeHtml}
          <span class="text-[9.5px] font-mono text-slate-400">${stk.mcap > 0 ? "₹" + Math.round(stk.mcap).toLocaleString("en-IN") + " Cr" : "--"}</span>
        </div>
      </td>
      <td data-exp-col="ltp" class="text-right font-mono font-medium text-slate-200">${fmt.currency(stk.ltp)}</td>
      <td data-exp-col="chg" class="text-right">
        <span class="px-1.5 py-0.2 rounded text-[10.5px] font-mono font-bold border ${chgClass}">
          ${chgSign}${Number(stk.changePercent || 0).toFixed(2)}%
        </span>
      </td>
      <td data-exp-col="rs" class="text-center font-mono text-[10.5px]">
        ${typeof stk.rsRating === 'number'
          ? `<span class="px-1.5 py-0.2 rounded text-[10px] font-bold border ${stk.rsRating >= 80 ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : (stk.rsRating >= 60 ? 'bg-sky-500/15 text-sky-300 border-sky-500/30' : 'bg-slate-800/80 text-slate-400 border-slate-700')}" title="Minervini / IBD RS Rating: ${stk.rsRating}/99${typeof stk.rsScore === 'number' ? ` (Score: ${stk.rsScore >= 0 ? '+' : ''}${stk.rsScore.toFixed(2)})` : ''}">${stk.rsRating}</span>`
          : '<span class="text-slate-600 text-[10px]">--</span>'}
      </td>
      <td data-exp-col="rsi" class="text-center font-mono text-[10.5px] col-explore-rsi">
        ${typeof stk.rsi === 'number' ? `
          <span class="inline-flex items-center gap-1">
            <span class="${rsiColor}">${stk.rsi.toFixed(1)}</span>
            <span class="w-1.5 h-1.5 rounded-full ${rsiDotBg}"></span>
          </span>
        ` : `
          <span class="text-slate-500 font-mono text-[10px]" title="Calculating in background (or click row to view chart)">--</span>
        `}
      </td>
      <td data-exp-col="rvol" class="text-right font-mono text-[10.5px] ${isHighRvol ? 'text-amber-400 font-bold' : 'text-slate-300'}" title="Relative Volume (RVOL): ${currentRvol}x vs ${state.exploreFilters?.rvolPeriod ? state.exploreFilters.rvolPeriod.replace('d', '') : '20'}-Day Average Volume">
        ${currentRvol}x
      </td>
      <td data-exp-col="emaAlign" class="text-center col-explore-emas">
        ${emaBoxesHtml}
      </td>
      <td data-exp-col="emaCross" class="text-center font-mono text-[9.5px] font-bold">
        <span class="px-1.5 py-0.5 rounded ${crossClass}" title="${crossTitle}">
          ${crossLabel}
        </span>
      </td>
      <td data-exp-col="pct52wh" class="text-right font-mono text-[10.5px]" title="52W High: ₹${valid52w.toFixed(2)} | Distance: ${dist52w.toFixed(1)}%">${pct52whFormatted}</td>
      <td data-exp-col="gain" class="text-right font-mono text-[10.5px] ${customGainClass}">${customGainSign}${customGain}%</td>
      <td data-exp-col="dPivot" class="text-center">
        <span class="px-1 py-0.2 rounded text-[9.5px] font-bold border ${dPivotClass}">${stk.dailyPivot?.label || '--'}</span>
      </td>
      <td data-exp-col="wPivot" class="text-center">
        <span class="px-1 py-0.2 rounded text-[9.5px] font-bold border ${wPivotClass}">${stk.weeklyPivot?.label || '--'}</span>
      </td>
    `;

    tbody.appendChild(tr);
  });

  applyExploreColumnVisibility();
  lucide.createIcons();

  // Seamless self-hydration: Calculate real RSI & EMAs for visible uncomputed stocks on this page
  fetchTechnicalsForVisibleStocks(pageStocks);
}

function updateExploreTableRowDirectly(symbol, stk) {
  if (!symbol || !stk) return;
  const symUpper = symbol.toUpperCase();
  const tr = document.getElementById('explore-row-' + symUpper);
  if (!tr) return;

  const rsiTd = tr.querySelector('.col-explore-rsi');
  if (rsiTd) {
    if (typeof stk.rsi === 'number') {
      let rsiColor = 'text-slate-300';
      let rsiDotBg = 'bg-slate-400';
      if (stk.rsi >= 70) { rsiColor = 'text-emerald-400 font-bold'; rsiDotBg = 'bg-emerald-400'; }
      else if (stk.rsi >= 60) { rsiColor = 'text-teal-300 font-semibold'; rsiDotBg = 'bg-teal-400'; }
      else if (stk.rsi <= 40) { rsiColor = 'text-rose-400 font-bold'; rsiDotBg = 'bg-rose-400'; }
      else if (stk.rsi <= 45) { rsiColor = 'text-amber-400 font-medium'; rsiDotBg = 'bg-amber-400'; }

      rsiTd.innerHTML = `
        <span class="inline-flex items-center gap-1">
          <span class="${rsiColor}">${stk.rsi.toFixed(1)}</span>
          <span class="w-1.5 h-1.5 rounded-full ${rsiDotBg}"></span>
        </span>
      `;
    } else {
      rsiTd.innerHTML = `<span class="text-slate-500 font-mono text-[10px]" title="Calculating in background (or click row to view chart)">--</span>`;
    }
  }

  const emaTd = tr.querySelector('.col-explore-emas');
  if (emaTd) {
    const curPrice = Number(stk.ltp || stk.close || stk.price || 0);
    const e10 = (typeof stk.ema10 === 'number') ? stk.ema10 : (stk.emas && typeof stk.emas['10'] === 'number' ? stk.emas['10'] : null);
    const e20 = (typeof stk.ema20 === 'number') ? stk.ema20 : (stk.emas && typeof stk.emas['20'] === 'number' ? stk.emas['20'] : null);
    const e50 = (typeof stk.ema50 === 'number') ? stk.ema50 : (stk.emas && typeof stk.emas['50'] === 'number' ? stk.emas['50'] : null);
    const e150 = (typeof stk.ema150 === 'number') ? stk.ema150 : (stk.emas && typeof stk.emas['150'] === 'number' ? stk.emas['150'] : null);

    const hasE10 = e10 != null && e10 > 0;
    const hasE20 = e20 != null && e20 > 0;
    const hasE50 = e50 != null && e50 > 0;
    const hasE150 = e150 != null && e150 > 0;

    const b10 = hasE10 ? (curPrice > e10 ? 'above' : 'below') : (stk.aboveEma10 !== null && stk.aboveEma10 !== undefined ? (stk.aboveEma10 ? 'above' : 'below') : 'na');
    const b20 = hasE20 ? (curPrice > e20 ? 'above' : 'below') : (stk.aboveEma20 !== null && stk.aboveEma20 !== undefined ? (stk.aboveEma20 ? 'above' : 'below') : 'na');
    const b50 = hasE50 ? (curPrice > e50 ? 'above' : 'below') : (stk.aboveEma50 !== null && stk.aboveEma50 !== undefined ? (stk.aboveEma50 ? 'above' : 'below') : 'na');
    const b150 = hasE150 ? (curPrice > e150 ? 'above' : 'below') : (stk.aboveEma150 !== null && stk.aboveEma150 !== undefined ? (stk.aboveEma150 ? 'above' : 'below') : 'na');

    emaTd.innerHTML = `
      <div class="ema-matrix-container" title="Price vs EMAs [10 20 50 150] (Green = Above EMA, Red = Below EMA, Gray = Insufficient History)">
        <span class="ema-box ${b10}" title="EMA 10: ${hasE10 ? (curPrice > e10 ? 'Price Above (₹' + e10.toFixed(2) + ')' : 'Price Below (₹' + e10.toFixed(2) + ')') : (b10 === 'na' ? 'N/A' : (b10 === 'above' ? 'Above' : 'Below'))}">10</span>
        <span class="ema-box ${b20}" title="EMA 20: ${hasE20 ? (curPrice > e20 ? 'Price Above (₹' + e20.toFixed(2) + ')' : 'Price Below (₹' + e20.toFixed(2) + ')') : (b20 === 'na' ? 'N/A' : (b20 === 'above' ? 'Above' : 'Below'))}">20</span>
        <span class="ema-box ${b50}" title="EMA 50: ${hasE50 ? (curPrice > e50 ? 'Price Above (₹' + e50.toFixed(2) + ')' : 'Price Below (₹' + e50.toFixed(2) + ')') : (b50 === 'na' ? 'N/A' : (b50 === 'above' ? 'Above' : 'Below'))}">50</span>
        <span class="ema-box ${b150}" title="EMA 150: ${hasE150 ? (curPrice > e150 ? 'Price Above (₹' + e150.toFixed(2) + ')' : 'Price Below (₹' + e150.toFixed(2) + ')') : (b150 === 'na' ? 'N/A' : (b150 === 'above' ? 'Above' : 'Below'))}">150</span>
      </div>
    `;
  }
}

let visibleTechnicalsTimer = null;
function fetchTechnicalsForVisibleStocks(stocks) {
  if (!Array.isArray(stocks) || stocks.length === 0) return;
  if (visibleTechnicalsTimer) clearTimeout(visibleTechnicalsTimer);
  visibleTechnicalsTimer = setTimeout(async () => {
    const uncomputed = stocks.filter(s => s && (s.rsi == null || s.rsi === 50 || s.rsi === 50.0 || s.ema10 == null));
    if (uncomputed.length === 0) return;
    const targetBatch = uncomputed.slice(0, 25).map(s => s.symbol.toUpperCase());
    try {
      const res = await fetch(`/api/analytics/ensure-technicals?symbols=${targetBatch.join(',')}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.technicals) {
          Object.keys(data.technicals).forEach(sym => {
            const tech = data.technicals[sym];
            const stk = (state.exploreStocks || []).find(s => (s.symbol || '').toUpperCase() === sym);
            if (stk && tech) {
              if (typeof tech.rsi === 'number') stk.rsi = tech.rsi;
              if (typeof tech.ema10 === 'number') stk.ema10 = tech.ema10;
              if (typeof tech.ema20 === 'number') stk.ema20 = tech.ema20;
              if (typeof tech.ema50 === 'number') stk.ema50 = tech.ema50;
              if (typeof tech.ema150 === 'number') stk.ema150 = tech.ema150;
              if (typeof tech.ema200 === 'number') stk.ema200 = tech.ema200;
              if (tech.ltp) stk.ltp = tech.ltp;
              stk.aboveEma10 = stk.ema10 != null && stk.ltp != null ? (stk.ltp >= stk.ema10) : null;
              stk.aboveEma20 = stk.ema20 != null && stk.ltp != null ? (stk.ltp >= stk.ema20) : null;
              stk.aboveEma50 = stk.ema50 != null && stk.ltp != null ? (stk.ltp >= stk.ema50) : null;
              stk.aboveEma150 = stk.ema150 != null && stk.ltp != null ? (stk.ltp >= stk.ema150) : null;
              updateExploreTableRowDirectly(sym, stk);
            }
          });
        }
      }
    } catch (_) {}
  }, 400);
}

function handleExploreSort(field) {
  const sortTarget = (field === 'gain20d') ? 'customGain' : field;
  if (state.exploreSortField === sortTarget) {
    state.exploreSortAsc = !state.exploreSortAsc;
  } else {
    state.exploreSortField = sortTarget;
    state.exploreSortAsc = (sortTarget === 'symbol' || sortTarget === 'sector' || sortTarget === 'capCategory' || sortTarget === 'rank');
  }
  applyExploreFilters();
}

function handleExplorePageChange(delta) {
  state.explorePage += delta;
  renderExploreTable();
}

function handleExplorePageSizeChange(size) {
  state.explorePageSize = size;
  state.explorePage = 1;
  renderExploreTable();
}

// -------------------------------------------------------------
// Section Collapse / Expand Controller
// -------------------------------------------------------------

function toggleAnalyticsSection(sectionKey) {
  const contentEl = document.getElementById(`content-${sectionKey}`);
  const iconEl = document.getElementById(`icon-collapse-${sectionKey}`);
  const badgeEl = document.getElementById(`badge-${sectionKey}-summary`);
  if (!contentEl) return;

  const isCollapsed = contentEl.classList.toggle('hidden');
  if (iconEl) {
    iconEl.style.transform = isCollapsed ? 'rotate(180deg)' : 'rotate(0deg)';
  }
  if (badgeEl) {
    if (isCollapsed) {
      badgeEl.classList.remove('hidden');
    } else {
      badgeEl.classList.add('hidden');
    }
  }

  localStorage.setItem(`sangam_collapse_${sectionKey}`, isCollapsed ? 'true' : 'false');
}

function initAnalyticsSectionCollapses() {
  const sections = ['breadth', 'indices', 'sectoral', 'subsectors', 'explore'];
  sections.forEach(key => {
    const isCollapsed = localStorage.getItem(`sangam_collapse_${key}`) === 'true';
    if (isCollapsed) {
      const contentEl = document.getElementById(`content-${key}`);
      const iconEl = document.getElementById(`icon-collapse-${key}`);
      const badgeEl = document.getElementById(`badge-${key}-summary`);
      if (contentEl) contentEl.classList.add('hidden');
      if (iconEl) iconEl.style.transform = 'rotate(180deg)';
      if (badgeEl) badgeEl.classList.remove('hidden');
    }
  });
}

// Segment filter click listener for Explore Pane
document.getElementById('explore-segment-pills')?.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-explore-seg]');
  if (!btn) return;
  handleExploreSegmentChange(btn.dataset.exploreSeg, btn);
});

// Window Globals for HTML onclick listeners
window.toggleAnalyticsSection = toggleAnalyticsSection;
window.handleBreadthSectorChange = handleBreadthSectorChange;
window.setBreadthRange = setBreadthRange;
window.handleBreadthSearch = handleBreadthSearch;
window.handleBreadthPageChange = handleBreadthPageChange;
window.syncTodayBreadth = syncTodayBreadth;
window.exportBreadthCsv = exportBreadthCsv;
window.fetchAndRenderBreadthHistory = fetchAndRenderBreadthHistory;
window.loadAnalyticsData = loadAnalyticsData;
window.handleIndicesCategoryChange = handleIndicesCategoryChange;
window.handleIndicesSort = handleIndicesSort;
window.sortCustomizeIndices = sortCustomizeIndices;
window.handleSectoralBreadthSort = handleSectoralBreadthSort;
window.handleSectoralCategoryFilter = handleSectoralCategoryFilter;
window.handleSectorSearchInput = handleSectorSearchInput;
window.openSectoralStocksModal = openSectoralStocksModal;
window.closeSectoralStocksModal = closeSectoralStocksModal;
window.setSectoralStockFilter = setSectoralStockFilter;
window.filterSectoralStockTable = filterSectoralStockTable;
window.handleSectoralStockSort = handleSectoralStockSort;
window.handleSubSectorSort = handleSubSectorSort;
window.openSectorDrilldownModal = openSectorDrilldownModal;
window.closeSectorDrilldownModal = closeSectorDrilldownModal;
window.handleConstituentSort = handleConstituentSort;
window.openAnalyticsCustomizeModal = openAnalyticsCustomizeModal;
window.closeAnalyticsCustomizeModal = closeAnalyticsCustomizeModal;
window.saveAnalyticsPreferences = saveAnalyticsPreferences;
window.openStockChartModal = openStockChartModal;
window.closeStockChartModal = closeStockChartModal;
window.setChartModalSizePreset = setChartModalSizePreset;
window.toggleChartModalMaximize = toggleChartModalMaximize;
window.restoreChartModalSize = restoreChartModalSize;
window.openAnalyticsStockChart = openAnalyticsStockChart;
window.closeAnalyticsChartModal = closeAnalyticsChartModal;
window.openLineSettingsModal = openLineSettingsModal;
window.closeLineSettingsModal = closeLineSettingsModal;
window.resetLineStylesToDefaults = resetLineStylesToDefaults;
window.handleModalThemeChange = handleModalThemeChange;
window.handleCustomColorChange = handleCustomColorChange;
window.updateLineStyle = updateLineStyle;
window.toggleAvwapAnchorMode = toggleAvwapAnchorMode;
window.clearStockAvwaps = clearStockAvwaps;
window.toggleChartWatchlistDropdown = toggleChartWatchlistDropdown;
window.openExploreWatchlistPopover = openExploreWatchlistPopover;
window.closeExploreWatchlistPopover = closeExploreWatchlistPopover;
window.openAuthModal = openAuthModal;
window.closeAuthModal = closeAuthModal;
window.switchAuthTab = switchAuthTab;
window.handleLogin = handleLogin;
window.handleRegister = handleRegister;
window.handleLogout = handleLogout;
window.switchAdminConsoleTab = switchAdminConsoleTab;
window.openAdminConsole = openAdminConsole;
window.closeAdminConsole = closeAdminConsole;
window.toggleAdminAddUserPanel = toggleAdminAddUserPanel;
window.toggleAdminAddStockPanel = toggleAdminAddStockPanel;
window.loadAdminData = loadAdminData;
window.loadAdminUniverse = loadAdminUniverse;
window.populateAdminUniverseSectors = populateAdminUniverseSectors;
window.handleAdminUniverseFilterChange = handleAdminUniverseFilterChange;
window.applyAdminUniverseFilters = applyAdminUniverseFilters;
window.renderAdminUniverseTable = renderAdminUniverseTable;
window.handleAdminUniversePageChange = handleAdminUniversePageChange;
window.handleAdminUniversePageSizeChange = handleAdminUniversePageSizeChange;
window.handleAdminAddStock = handleAdminAddStock;
window.handleAdminDeleteStock = handleAdminDeleteStock;
window.handleExportUniverseCSV = handleExportUniverseCSV;
window.handleAdminOpenArchitectureTab = handleAdminOpenArchitectureTab;
window.handleAdminOpenCheatsheetTab = handleAdminOpenCheatsheetTab;
window.closeAdminDocViewer = closeAdminDocViewer;
window.filterAdminUserTable = filterAdminUserTable;
window.handleAdminAddUser = handleAdminAddUser;
window.handleAdminDeleteUser = handleAdminDeleteUser;
window.handleAdminResetPassword = handleAdminResetPassword;
window.handleAdminSetWatchlistLimit = handleAdminSetWatchlistLimit;
window.handleAdminUpdateMaxUsers = handleAdminUpdateMaxUsers;

// -------------------------------------------------------------
// NSE Price Bands & Circuit Limits Modal Engine (2% & 5% Tracker)
// -------------------------------------------------------------

async function loadCircuitStats() {
  try {
    const res = await fetch('/api/circuit-limits');
    if (!res.ok) return;
    const data = await res.json();
    if (data.success) {
      circuitBandsMap = data.bands || {};
      circuitStats = data.stats || null;
      updateCircuitModalStats(data.stats, data.lastUpdated);
    }
  } catch (err) {
    console.warn('[Circuit] Could not load circuit stats:', err.message);
  }
}

function updateCircuitModalStats(stats, lastUpdated) {
  if (!stats) return;
  const elTotal = document.getElementById('circuit-stat-total');
  const elBand2 = document.getElementById('circuit-stat-band2');
  const elBand5 = document.getElementById('circuit-stat-band5');
  const elUpdated = document.getElementById('circuit-stat-updated');
  if (elTotal) elTotal.textContent = (stats.total || 0).toLocaleString();
  if (elBand2) elBand2.textContent = (stats.band2 || 0).toLocaleString();
  if (elBand5) elBand5.textContent = (stats.band5 || 0).toLocaleString();
  if (elUpdated) {
    if (lastUpdated) {
      const d = new Date(lastUpdated);
      elUpdated.textContent = isNaN(d.getTime()) ? lastUpdated : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    } else {
      elUpdated.textContent = 'Active';
    }
  }
}

function openCircuitModal() {
  const modal = document.getElementById('circuit-modal');
  if (!modal) return;
  modal.classList.remove('hidden');
  loadCircuitStats();
}

function closeCircuitModal() {
  const modal = document.getElementById('circuit-modal');
  if (!modal) return;
  modal.classList.add('hidden');
  const statusEl = document.getElementById('circuit-upload-status');
  if (statusEl) {
    statusEl.classList.add('hidden');
    statusEl.innerHTML = '';
  }
}

function switchCircuitTab(tab) {
  const tabUpload = document.getElementById('circuit-tab-upload');
  const tabPaste = document.getElementById('circuit-tab-paste');
  const viewUpload = document.getElementById('circuit-view-upload');
  const viewPaste = document.getElementById('circuit-view-paste');

  if (tab === 'upload') {
    if (tabUpload) tabUpload.className = 'px-3 py-1.5 rounded-lg font-bold text-xs bg-rose-500/20 text-rose-300 border border-rose-500/40 transition-all cursor-pointer';
    if (tabPaste) tabPaste.className = 'px-3 py-1.5 rounded-lg font-bold text-xs bg-dark-bg text-slate-400 hover:text-slate-200 border border-dark-border transition-all cursor-pointer';
    if (viewUpload) viewUpload.classList.remove('hidden');
    if (viewPaste) viewPaste.classList.add('hidden');
  } else {
    if (tabPaste) tabPaste.className = 'px-3 py-1.5 rounded-lg font-bold text-xs bg-rose-500/20 text-rose-300 border border-rose-500/40 transition-all cursor-pointer';
    if (tabUpload) tabUpload.className = 'px-3 py-1.5 rounded-lg font-bold text-xs bg-dark-bg text-slate-400 hover:text-slate-200 border border-dark-border transition-all cursor-pointer';
    if (viewPaste) viewPaste.classList.remove('hidden');
    if (viewUpload) viewUpload.classList.add('hidden');
  }
}

function handleCircuitFileSelect(event) {
  const file = event.target?.files && event.target.files[0];
  if (!file) return;
  selectedCircuitFile = file;
  const preview = document.getElementById('circuit-file-preview');
  const nameSpan = document.getElementById('circuit-selected-filename');
  if (nameSpan) nameSpan.textContent = `${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  if (preview) preview.classList.remove('hidden');
}

function clearSelectedCircuitFile() {
  selectedCircuitFile = null;
  const input = document.getElementById('circuit-file-input');
  if (input) input.value = '';
  const preview = document.getElementById('circuit-file-preview');
  if (preview) preview.classList.add('hidden');
}

async function submitCircuitData() {
  const btn = document.getElementById('btn-submit-circuit-upload');
  const statusEl = document.getElementById('circuit-upload-status');
  const viewUpload = document.getElementById('circuit-view-upload');
  const isUploadActive = viewUpload && !viewUpload.classList.contains('hidden');

  let csvContent = '';

  if (isUploadActive) {
    if (!selectedCircuitFile) {
      if (statusEl) {
        statusEl.className = 'p-3 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30';
        statusEl.textContent = 'Please select a CSV file first.';
        statusEl.classList.remove('hidden');
      }
      return;
    }
    try {
      csvContent = await selectedCircuitFile.text();
    } catch (fErr) {
      if (statusEl) {
        statusEl.className = 'p-3 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30';
        statusEl.textContent = 'Failed to read file: ' + fErr.message;
        statusEl.classList.remove('hidden');
      }
      return;
    }
  } else {
    const textarea = document.getElementById('circuit-paste-textarea');
    csvContent = textarea ? textarea.value.trim() : '';
    if (!csvContent) {
      if (statusEl) {
        statusEl.className = 'p-3 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30';
        statusEl.textContent = 'Please paste CSV content with Symbol and Band columns.';
        statusEl.classList.remove('hidden');
      }
      return;
    }
  }

  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `<i data-lucide="loader-2" class="w-3.5 h-3.5 animate-spin inline-block"></i><span>Processing...</span>`;
    if (window.lucide) lucide.createIcons();
  }

  try {
    const res = await fetch('/api/circuit-limits/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ csvContent })
    });
    const data = await res.json();

    if (!res.ok || !data.success) {
      throw new Error(data.error || 'Failed to update circuit limits');
    }

    if (statusEl) {
      statusEl.className = 'p-3 rounded-xl text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30';
      statusEl.textContent = `✅ ${data.message}`;
      statusEl.classList.remove('hidden');
    }

    // Refresh state circuit band map and stats
    await loadCircuitStats();

    // Re-render explore table and update current chart badge
    if (typeof renderExploreTable === 'function') renderExploreTable();
    if (state.selectedStock) {
      updateOnChartCircuitBadge(state.selectedStock);
    }

    showToast('Circuit limits updated successfully!', 'success');
  } catch (err) {
    if (statusEl) {
      statusEl.className = 'p-3 rounded-xl text-xs font-semibold bg-rose-500/15 text-rose-400 border border-rose-500/30';
      statusEl.textContent = `❌ ${err.message}`;
      statusEl.classList.remove('hidden');
    }
    showToast(err.message, 'error');
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `<i data-lucide="check" class="w-3.5 h-3.5 inline-block"></i><span>Process & Update Bands</span>`;
      if (window.lucide) lucide.createIcons();
    }
  }
}

// Explore Screener Window Globals
window.loadExploreData = loadExploreData;
window.handleExploreSegmentChange = handleExploreSegmentChange;
window.handleExploreSearch = handleExploreSearch;
window.handleExploreFilterChange = handleExploreFilterChange;
window.toggleExploreEmasAlignedPill = toggleExploreEmasAlignedPill;
window.resetExploreFilters = resetExploreFilters;
window.handleExploreSort = handleExploreSort;
window.handleExplorePageChange = handleExplorePageChange;
window.handleExplorePageSizeChange = handleExplorePageSizeChange;
window.toggleExploreGainDatePicker = toggleExploreGainDatePicker;
window.closeExploreGainDatePicker = closeExploreGainDatePicker;
window.setExploreGainPreset = setExploreGainPreset;
window.handleExploreGainPresetChange = handleExploreGainPresetChange;
window.handleExploreGainCustomDateChange = handleExploreGainCustomDateChange;
window.handleExploreCustomGainDatePicked = handleExploreCustomGainDatePicked;
window.openCircuitModal = openCircuitModal;
window.closeCircuitModal = closeCircuitModal;
window.switchCircuitTab = switchCircuitTab;
window.handleCircuitFileSelect = handleCircuitFileSelect;
window.clearSelectedCircuitFile = clearSelectedCircuitFile;
window.submitCircuitData = submitCircuitData;
window.loadCircuitStats = loadCircuitStats;
window.getCircuitBadgeHtml = getCircuitBadgeHtml;

// Header Dropdown, Market Strip & Password Window Globals
window.toggleUserProfileDropdown = toggleUserProfileDropdown;
window.closeUserProfileDropdown = closeUserProfileDropdown;
window.initMarketIndicesStrip = initMarketIndicesStrip;
window.openChangePasswordModal = openChangePasswordModal;
window.closeChangePasswordModal = closeChangePasswordModal;
window.togglePasswordVisibility = togglePasswordVisibility;
window.handleChangePasswordSubmit = handleChangePasswordSubmit;

// Close Gain Date Popover on Click Outside
document.addEventListener('click', (e) => {
  const popover = document.getElementById('popover-explore-gain-date');
  const btn = document.getElementById('btn-explore-gain-cal');
  if (popover && !popover.classList.contains('hidden')) {
    if (!popover.contains(e.target) && (!btn || !btn.contains(e.target))) {
      closeExploreGainDatePicker();
    }
  }
});

// Bootstrap on DOM Ready
window.addEventListener('DOMContentLoaded', async () => {
  applyTheme(state.theme);
  loadSavedIndicatorPreferences();
  initAnalyticsSectionCollapses();
  initMarketIndicesStrip();
  loadExploreData();
  await loadCircuitStats();
  await checkAuthStatus();
  lucide.createIcons();
});
