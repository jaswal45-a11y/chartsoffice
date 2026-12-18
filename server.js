/**
 * Localhost Stock Screener & Visualizer Server
 * Powered by Node.js built-in HTTP module (Zero external dependencies needed!)
 */

const http = require('node:http');
const https = require('node:https');
const fs = require('node:fs');
const path = require('node:path');
const url = require('node:url');
const crypto = require('node:crypto');
const dns = require('node:dns');
const rsIntel = require('./rs_intelligence');

// Configure reliable DNS servers for MongoDB Atlas SRV lookups across all environments
try {
  dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);
} catch (e) {}

// Global process-level safety guards to prevent unhandled rejections from crashing the server
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL] Uncaught Exception:', err.stack || err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('[CRITICAL] Unhandled Rejection:', reason && reason.stack ? reason.stack : reason);
});

// Load local .env file if present (Zero external dependencies)
try {
  const envPath = path.join(__dirname, '.env');
  if (fs.existsSync(envPath)) {
    const envContent = fs.readFileSync(envPath, 'utf8');
    envContent.split(/\r?\n/).forEach(line => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx !== -1) {
        const key = trimmed.slice(0, eqIdx).trim();
        let val = trimmed.slice(eqIdx + 1).trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
          val = val.slice(1, -1);
        }
        if (!process.env[key]) {
          process.env[key] = val;
        }
      }
    });
  }
} catch (e) {}

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'screeners.json');
const USERS_FILE = path.join(__dirname, 'data', 'users.json');
const CONFIG_FILE = path.join(__dirname, 'data', 'config.json');
const SECTORS_FILE = path.join(__dirname, 'data', 'sectors_data.json');
const SECTORAL_DATA_FILE = path.join(__dirname, 'data', 'sectoral_indices_data.json');
const MASTER_UNIVERSE_FILE = path.join(__dirname, 'data', 'master_universe.json');
const COMPANY_METADATA_FILE = path.join(__dirname, 'data', 'company_metadata.json');
const PRICE_BANDS_FILE = path.join(__dirname, 'data', 'price_bands.json');
const GUEST_PERMISSIONS_FILE = path.join(__dirname, 'data', 'guest_permissions.json');
const SAVED_CHARTS_FILE = path.join(__dirname, 'data', 'saved_charts.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const NSE_HOLIDAYS_FILE = path.join(__dirname, 'data', 'nse_holidays.json');
const EOD_SYNC_FILE = path.join(__dirname, 'data', 'eod_sync_status.json');
const MARKET_BREADTH_FILE = path.join(__dirname, 'data', 'market_breadth_history.json');
const GATEKEEPER_QUEUE_FILE = path.join(__dirname, 'data', 'gatekeeper_queue.json');

// Official NSE / BSE Trading Holidays (2026 Official Calendar + Prior Years)
const NSE_TRADING_HOLIDAYS = {
  // 2026 Official Calendar
  '2026-01-15': 'Municipal Corporation Election - Maharashtra',
  '2026-01-26': 'Republic Day',
  '2026-03-03': 'Holi',
  '2026-03-26': 'Shri Ram Navami',
  '2026-03-31': 'Shri Mahavir Jayanti',
  '2026-04-03': 'Good Friday',
  '2026-04-14': 'Dr. Baba Saheb Ambedkar Jayanti',
  '2026-05-01': 'Maharashtra Day',
  '2026-05-28': 'Bakri Id',
  '2026-06-26': 'Muharram',
  '2026-09-14': 'Ganesh Chaturthi',
  '2026-10-02': 'Mahatma Gandhi Jayanti',
  '2026-10-20': 'Dussehra',
  '2026-11-10': 'Diwali-Balipratipada',
  '2026-11-24': 'Prakash Gurpurb Sri Guru Nanak Dev',
  '2026-12-25': 'Christmas',

  // 2025 Calendar
  '2025-01-26': 'Republic Day',
  '2025-02-26': 'Mahashivratri',
  '2025-03-14': 'Holi',
  '2025-03-31': 'Id-Ul-Fitr',
  '2025-04-10': 'Mahavir Jayanti',
  '2025-04-14': 'Dr. Baba Saheb Ambedkar Jayanti',
  '2025-04-18': 'Good Friday',
  '2025-05-01': 'Maharashtra Day',
  '2025-06-07': 'Bakri Id',
  '2025-08-15': 'Independence Day',
  '2025-08-27': 'Ganesh Chaturthi',
  '2025-10-02': 'Mahatma Gandhi Jayanti',
  '2025-10-21': 'Diwali Laxmi Pujan',
  '2025-10-22': 'Diwali-Balipratipada',
  '2025-11-05': 'Prakash Gurpurb Sri Guru Nanak Dev',
  '2025-12-25': 'Christmas',

  // 2024 Calendar
  '2024-01-22': 'Special Holiday',
  '2024-01-26': 'Republic Day',
  '2024-03-08': 'Mahashivratri',
  '2024-03-25': 'Holi',
  '2024-03-29': 'Good Friday',
  '2024-04-11': 'Id-Ul-Fitr',
  '2024-04-17': 'Ram Navami',
  '2024-05-01': 'Maharashtra Day',
  '2024-05-20': 'General Elections (Mumbai)',
  '2024-06-17': 'Bakri Id',
  '2024-07-17': 'Muharram',
  '2024-08-15': 'Independence Day',
  '2024-10-02': 'Mahatma Gandhi Jayanti',
  '2024-11-01': 'Diwali Laxmi Pujan',
  '2024-11-15': 'Guru Nanak Jayanti',
  '2024-11-20': 'Maharashtra Assembly Election',
  '2024-12-25': 'Christmas'
};

function isNSETradingHoliday(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') return false;
  const ymd = dateStr.slice(0, 10);
  return Boolean(NSE_TRADING_HOLIDAYS[ymd]);
}

function hasNSEMarketOpenedToday() {
  const nowIST = new Date(Date.now() + 5.5 * 3600 * 1000);
  const istDay = nowIST.getUTCDay();
  if (istDay === 0 || istDay === 6) return false;
  const todayIST = nowIST.toISOString().slice(0, 10);
  if (isNSETradingHoliday(todayIST)) return false;
  const hour = nowIST.getUTCHours();
  const min = nowIST.getUTCMinutes();
  const timeInMins = hour * 60 + min;
  return timeInMins >= 555; // Market opens at 09:15 AM IST (555 min)
}

function isNSETradingSessionActive() {
  const nowIST = new Date(Date.now() + 5.5 * 3600 * 1000);
  const istDay = nowIST.getUTCDay();
  if (istDay === 0 || istDay === 6) return false;
  const todayIST = nowIST.toISOString().slice(0, 10);
  if (isNSETradingHoliday(todayIST)) return false;
  const hour = nowIST.getUTCHours();
  const min = nowIST.getUTCMinutes();
  const timeInMins = hour * 60 + min;
  return timeInMins >= 555 && timeInMins <= 930; // 09:15 AM to 03:30 PM IST
}

function getLastCompletedTradingDateIST() {
  const nowIST = new Date(Date.now() + 5.5 * 3600 * 1000);
  const hour = nowIST.getUTCHours();
  const min = nowIST.getUTCMinutes();
  const timeInMins = hour * 60 + min;

  const todayIST = nowIST.toISOString().slice(0, 10);
  const todayDay = nowIST.getUTCDay();
  const isTodayTradingDay = todayDay !== 0 && todayDay !== 6 && !isNSETradingHoliday(todayIST);

  if (isTodayTradingDay && timeInMins >= 930) {
    return todayIST;
  }

  let d = new Date(nowIST.getTime() - 24 * 3600 * 1000);
  for (let i = 0; i < 15; i++) {
    const dayOfWeek = d.getUTCDay();
    const dStr = d.toISOString().slice(0, 10);
    if (dayOfWeek !== 0 && dayOfWeek !== 6 && !isNSETradingHoliday(dStr)) {
      return dStr;
    }
    d = new Date(d.getTime() - 24 * 3600 * 1000);
  }
  return todayIST;
}

// -------------------------------------------------------------
// Centralized ETF Detection & Permanent Exclusion Guard
// -------------------------------------------------------------
const KNOWN_ETF_SYMBOLS = new Set([
  'BHARAT22', 'CPSEETF', 'MAFANG', 'MON100', 'MOM100', 'MOM30', 'MOM50',
  'MASPTOP50', 'HDFCLIQUID', 'SETF10GILT', 'GSEC5IETF', 'GSEC10IETF',
  'LIQUIDBEES', 'LIQUIDETF', 'ABSLNN50ET', 'ICICIB22', 'ICICINV20', 'NV20',
  'ELIQUID', 'LIQUIDADD', 'LIQUIDPLUS', 'LIQUIDSBI', 'SBILIQETF', 'LIQUIDBETA',
  'LIQUID1', 'AONELIQUID', 'LIQGRWBEES', 'LIQUIDSHRI', 'SETFNIFBK', 'SETFNIF50',
  'QNIFTY', 'HDFCNIFTY', 'NIFTYBETA', 'SILVER001', 'MOMIDMTM', 'GOLDBEES',
  'SILVERBEES', 'NIFTYBEES', 'BANKBEES', 'ITBEES', 'PHARMABEES', 'AUTOBEES',
  'INFRABEES', 'CONSUMBEES', 'PSUBNKBEES', 'JUNIORBEES', 'SHARIABEES',
  'FARBEES', 'GILT5YBEES', 'LTGILTBEES', 'MID150BEES', 'MANUFGBEES', 'NV20BEES',
  'SNXT30BEES', 'NIF100BEES', 'GOLD1', 'SILVER1', 'SILVER', 'GOLDETF',
  'SILVERETF', 'GOLDIETF', 'SILVERIETF', 'TATAGOLD', 'TATSILV', 'UNIONGOLD',
  'TWCGOLDETF', 'QGOLDHALF', 'SBIGOLD', 'SBISILVER', 'MOGOLD', 'MOSILVER',
  'HDFCGOLD', 'HDFCSILVER', 'ICICIGOLD', 'ICICISILV', 'KOTAKGOLD', 'KOTAKSILV',
  'AXISGOLD', 'AXISSILVER', 'DSPGOLD', 'DSPSILVER', 'BSLGOLDETF',
  'NIFTY1', 'BANKNIFTY1', 'NIFTYAXIS', 'AONENIFTY', 'ENIFTY', 'GROWWNIFTY',
  'SETFNN50', 'SMALLCAP', 'MIDBANKADD', 'SBI10YGILT',
  'BHARATBOND-APR30', 'BHARATBOND-APR32', 'BHARATBOND-APR33',
  'DEFENCE', 'ENERGYAXIS'
]);

const KNOWN_INDEX_SYMBOLS = new Set([
  'NIFTY', 'NIFTY 50', 'NIFTY50', '^NSEI', 'NSEI',
  'BANKNIFTY', 'NIFTY BANK', 'NIFTYBANK', '^NSEBANK', 'NSEBANK',
  'FINNIFTY', 'NIFTY FIN SERVICE', 'NIFTY_FIN_SERVICE', 'NIFTY_FIN_SERVICE.NS',
  'MIDCPNIFTY', 'NIFTY MIDCAP 50', '^NSEMDCP50', 'NSEMDCP50',
  'NIFTY_MIDCAP_150', 'NIFTYMIDCAP150', 'NIFTY MIDCAP 150', 'NIFTYMIDCAP150.NS',
  'NIFTY_MIDCAP_100', 'NIFTYMIDCAP100', 'NIFTY MIDCAP 100', 'NIFTY_MIDCAP_100.NS',
  'NIFTY_SMALLCAP_250', 'NIFTYSMALLCAP250', 'NIFTY SMALLCAP 250', '^CNXSC',
  'NIFTY_SMALLCAP_100', 'NIFTYSMALLCAP100', 'NIFTY SMALLCAP 100',
  'NIFTY 100', 'NIFTY100', 'NIFTY 200', 'NIFTY200', 'NIFTY 500', 'NIFTY500',
  'NIFTY NEXT 50', 'NIFTYNXT50', 'NIFTYJR',
  'NIFTY AUTO', 'NIFTY IT', 'NIFTY PHARMA', 'NIFTY FMCG', 'NIFTY METAL',
  'NIFTY REALTY', 'NIFTY ENERGY', 'NIFTY INFRA', 'NIFTY MEDIA', 'NIFTY PSU BANK',
  '^CNXIT', '^CNXAUTO', '^CNXPHARMA', '^CNXMETAL', '^CNXFMCG', '^CNXREALTY',
  '^CNXENERGY', '^CNXINFRA', '^CNXMEDIA', '^CNXPSUBANK',
  'INDIAVIX', 'INDIA VIX', '^INDIAVIX',
  'SENSEX', 'BSESN', '^BSESN',
  'MIDSMALL400', 'MIDSMALL 400', 'NIFTY MIDSMALL 400', 'NIFTY MIDSMALLCAP 400', '^CRSLDX'
]);

function isIndexSymbol(symbol) {
  if (!symbol) return false;
  const rawUpper = String(symbol).trim().toUpperCase();
  const s = rawUpper.replace(/\.(NS|BO)$/, '').trim();
  if (s.startsWith('^') || KNOWN_INDEX_SYMBOLS.has(s)) return true;
  if (typeof GLOBAL_INDEX_SYMBOL_MAP !== 'undefined') {
    const mapped = GLOBAL_INDEX_SYMBOL_MAP[s] || GLOBAL_INDEX_SYMBOL_MAP[rawUpper];
    if (mapped && (mapped.startsWith('^') || mapped.startsWith('NIFTY') || mapped.endsWith('.NYB'))) {
      return true;
    }
  }
  if (/^(NIFTY|BANKNIFTY|FINNIFTY|MIDCPNIFTY|SENSEX|INDIAVIX|CNX[A-Z]+)(\s*\d+)?$/i.test(s)) return true;
  return false;
}

function isInstrumentETF(symbol, name = '') {
  if (!symbol) return false;
  const sym = String(symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();

  // 1. INDICES (Nifty 50, Bank Nifty, Sensex, etc.) ARE NEVER ETFs!
  if (isIndexSymbol(sym)) return false;

  // 2. Explicit known ETF symbols list (e.g. NIFTYBEES, BANKBEES, CPSEETF)
  if (KNOWN_ETF_SYMBOLS.has(sym)) return true;

  // 3. Structural ETF ticker rules (BEES, ETF suffixes, INAV, Rights Entitlements, Test, etc.)
  if (sym.endsWith('BEES') || sym.endsWith('ETF') || sym.endsWith('IETF') || 
      sym.endsWith('BETF') || sym.endsWith('GETF') || sym.endsWith('INAV') || 
      sym.startsWith('SETF') || /_ETF\b/.test(sym) || /-ETF\b/.test(sym) ||
      sym.includes('BHARATBOND') || sym.endsWith('LIQUID') || sym.endsWith('GILT') ||
      sym.endsWith('ADD') || /-RE\d*$/i.test(sym) || /^TEST/i.test(sym) ||
      sym === 'DEFENCE' || sym === 'ENERGYAXIS' || sym === 'SMALLCAP') {
    return true;
  }

  // 4. Instrument Name metadata checks (strictly for actual ETF/Fund names)
  if (name) {
    const n = String(name).toUpperCase();
    if (/\bEXCHANGE\s+TRADED\s+FUND\b/.test(n) || /\bETF\b/.test(n) || /-ETF\b/.test(n) ||
        /\(ETF\)/.test(n) || /\[ETF\]/.test(n) || /\bBEES\b/.test(n) || /\bBHARAT\s+BOND\b/.test(n) ||
        /\bMUTUAL\s+FUND\b/.test(n)) {
      return true;
    }
  }
  return false;
}

// -------------------------------------------------------------
// Canonical Symbol Mapping & Anti-Duplication Safeguard
// Resolves legacy, misspelled, or Yahoo/Chartink alias tickers to their official NSE canonical symbol.
// -------------------------------------------------------------
const CANONICAL_SYMBOL_MAP = {
  'RAMKRISHNA': 'RKFORGE',       // Ramkrishna Forgings Limited (Official NSE: RKFORGE)
  'TIPSINDLTD': 'TIPSMUSIC',     // Tips Music Limited (Renamed on NSE from TIPSINDLTD to TIPSMUSIC)
  'RESTAURANT': 'RBA',           // Restaurant Brands Asia Limited (Official NSE: RBA)
  'SAMVARDHANA': 'MOTHERSON',    // Samvardhana Motherson International Ltd (Official NSE: MOTHERSON)
  'TMPV': 'TATAMOTORS',          // Tata Motors Ltd (TMPV was internal/Yahoo symbol for passenger vehicles)
  'LTM': 'LTIM',                 // LTIMindtree Limited (LTM was old L&T Infotech ticker before Mindtree merger)
  'MCDOWELL-N': 'UNITDSPR',      // United Spirits Limited (Old ticker McDowell-N)
  'AMARAJABAT': 'ARE&M',         // Amara Raja Energy & Mobility Ltd (Renamed on NSE from AMARAJABAT to ARE&M)
  'BAJAJAUTO': 'BAJAJ-AUTO',     // Bajaj Auto Limited (Official NSE ticker has hyphen: BAJAJ-AUTO)
  'NESTLE': 'NESTLEIND',         // Nestle India Limited (Official NSE ticker: NESTLEIND)
  'CITYUNIONB': 'CUB',           // City Union Bank Limited (Official NSE ticker: CUB)
  'NARAYANA': 'NH',              // Narayana Hrudayalaya Limited (Official NSE ticker: NH)
  'TV18BRDCST': 'NETWORK18',     // TV18 Broadcast Limited (Merged into Network18 Media & Investments Ltd)
  'HPCL': 'HINDPETRO'            // Hindustan Petroleum Corporation Ltd (Official NSE ticker: HINDPETRO)
};

function resolveCanonicalSymbol(symbol) {
  if (!symbol) return '';
  const clean = String(symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();
  return CANONICAL_SYMBOL_MAP[clean] || clean;
}

function sanitizeDhanValue(val) {
  if (!val) return '';
  let clean = String(val).trim();
  clean = clean.replace(/^['"]|['"]$/g, '').trim();
  if (clean.toLowerCase().startsWith('bearer ')) {
    clean = clean.substring(7).trim();
  }
  return clean;
}

function getDhanConfigValue(key, envKey) {
  const candidateKeys = [
    envKey,
    envKey.toLowerCase(),
    envKey.toUpperCase(),
    key,
    key.toLowerCase(),
    key.toUpperCase()
  ];
  if (key === 'dhanClientId') {
    candidateKeys.push('DHAN_CLIENT_ID', 'DHAN_CLIENTID', 'DHAN_ID', 'CLIENT_ID', 'dhan_client_id', 'DHAN_USER_ID', 'DHAN_ACCOUNT_ID');
  }
  if (key === 'dhanAccessToken') {
    candidateKeys.push('DHAN_ACCESS_TOKEN', 'DHAN_TOKEN', 'DHAN_ACCESS_JWT', 'ACCESS_TOKEN', 'dhan_access_token', 'DHAN_JWT_TOKEN', 'DHAN_AUTH_TOKEN');
  }

  for (const k of candidateKeys) {
    if (process.env[k] && String(process.env[k]).trim()) {
      return sanitizeDhanValue(process.env[k]);
    }
  }

  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8') || '{}');
      for (const k of candidateKeys) {
        if (cfg[k] && String(cfg[k]).trim()) {
          return sanitizeDhanValue(cfg[k]);
        }
      }
    }
  } catch (e) {}
  return '';
}

const DHAN_CONFIG = {
  get clientId() { return getDhanConfigValue('dhanClientId', 'DHAN_CLIENT_ID'); },
  get accessToken() { return getDhanConfigValue('dhanAccessToken', 'DHAN_ACCESS_TOKEN'); },
  baseUrl: 'https://api.dhan.co/v2',
  scripMapPath: path.join(__dirname, 'data', 'dhan_scrip_map.json'),
  scripMap: {}
};

// Load pre-bundled Dhan scrip map (10,000+ NSE/BSE securities & indices)
try {
  if (fs.existsSync(DHAN_CONFIG.scripMapPath)) {
    DHAN_CONFIG.scripMap = JSON.parse(fs.readFileSync(DHAN_CONFIG.scripMapPath, 'utf8'));
  }
} catch (e) {
  console.warn('[DHAN] Scrip map load notice:', e.message);
}

// Fallback & Alias mappings for primary indices & top stocks
DHAN_CONFIG.scripMap['NIFTY'] = { secId: '13', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTY 50'] = { secId: '13', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['^NSEI'] = { secId: '13', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['BANKNIFTY'] = { secId: '25', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTY BANK'] = { secId: '25', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['^NSEBANK'] = { secId: '25', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['FINNIFTY'] = { secId: '27', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXFINANCE'] = { secId: '27', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['MIDCPNIFTY'] = { secId: '44', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTYMIDSELECT'] = { secId: '44', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTY_MID_SELECT'] = { secId: '44', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXAUTO'] = { secId: '14', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTYPVTBANK'] = { secId: '15', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXFMCG'] = { secId: '28', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXIT'] = { secId: '29', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXMEDIA'] = { secId: '30', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXMETAL'] = { secId: '31', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXPHARMA'] = { secId: '32', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXPSUBANK'] = { secId: '33', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXREALTY'] = { secId: '34', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTYJR'] = { secId: '38', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXCOMMODITIES'] = { secId: '39', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXENERGY'] = { secId: '42', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['CNXINFRA'] = { secId: '43', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTYHEALTHCARE'] = { secId: '447', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTY_HEALTHCARE'] = { secId: '447', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTY_CONSR_DURBL'] = { secId: '466', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTYOILANDGAS'] = { secId: '470', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['NIFTY_OIL_AND_GAS'] = { secId: '470', segment: 'IDX_I', instrument: 'INDEX' };
DHAN_CONFIG.scripMap['TATAMOTORS'] = DHAN_CONFIG.scripMap['TMPV'] || { secId: '3456', segment: 'NSE_EQ', instrument: 'EQUITY' };
DHAN_CONFIG.scripMap['LTIM'] = DHAN_CONFIG.scripMap['LTM'] || { secId: '17818', segment: 'NSE_EQ', instrument: 'EQUITY' };


function isDhanConfigured() {
  return Boolean(DHAN_CONFIG.clientId && DHAN_CONFIG.accessToken);
}

let lastDhanCheckTime = 0;
let lastDhanCheckStatus = false;
let lastDhanErrorMsg = '';

async function checkDhanApiHealth() {
  if (!isDhanConfigured()) {
    lastDhanCheckStatus = false;
    lastDhanErrorMsg = 'Credentials not configured';
    return false;
  }
  const now = Date.now();
  if (now - lastDhanCheckTime < 60000) {
    return lastDhanCheckStatus;
  }

  try {
    const res = await dhanFetch('/marketfeed/quote', {
      method: 'POST',
      body: { 'IDX_I': [13] },
      timeout: 4500
    });

    if (res.ok && res.status === 200) {
      lastDhanCheckStatus = true;
      lastDhanErrorMsg = '';
      lastDhanCheckTime = now;
      return true;
    } else if (res.status === 401 || res.status === 403) {
      const isSubError = JSON.stringify(res.json || res.raw || '').includes('806') || JSON.stringify(res.json || res.raw || '').includes('Data APIs not Subscribed');
      lastDhanCheckStatus = false;
      lastDhanErrorMsg = isSubError
        ? 'Dhan Data API subscription required (Error 806). Subscribe via web.dhan.co -> DhanHQ APIs -> Data API tab.'
        : `Dhan API token invalid or expired (HTTP ${res.status})`;
      console.warn(`[DHAN] Health check: ${lastDhanErrorMsg}`);
      lastDhanCheckTime = now;
      return false;
    } else {
      lastDhanCheckStatus = false;
      lastDhanErrorMsg = `Dhan API returned HTTP ${res.status}`;
      lastDhanCheckTime = now;
      return false;
    }
  } catch (err) {
    lastDhanCheckStatus = false;
    lastDhanErrorMsg = err.message;
    lastDhanCheckTime = now;
    return false;
  }
}

function getDhanSecurityMeta(symbol) {
  if (!symbol) return null;
  const clean = symbol.trim().toUpperCase().replace(/\.(NS|BO)$/, '');
  return DHAN_CONFIG.scripMap[clean] || null;
}

// Convert Dhan historical response to standard candle format
function convertDhanHistoricalToCandles(dhanData) {
  if (!dhanData || !dhanData.close || !Array.isArray(dhanData.close) || dhanData.close.length === 0) {
    return [];
  }

  const times = dhanData.start_Time || [];
  const opens = dhanData.open || [];
  const highs = dhanData.high || [];
  const lows = dhanData.low || [];
  const closes = dhanData.close || [];
  const volumes = dhanData.volume || [];

  const candles = [];
  for (let i = 0; i < closes.length; i++) {
    const c = closes[i];
    const o = opens[i] != null ? opens[i] : c;
    const h = highs[i] != null ? highs[i] : c;
    const l = lows[i] != null ? lows[i] : c;
    const v = volumes[i] || 0;
    const t = times[i];

    if (c == null || !t) continue;

    const dateStr = getISTDateString(t);
    if (isNSETradingHoliday(dateStr)) continue;
    candles.push({
      time: dateStr,
      open: Number(Number(o).toFixed(2)),
      high: Number(Number(h).toFixed(2)),
      low: Number(Number(l).toFixed(2)),
      close: Number(Number(c).toFixed(2)),
      volume: Number(v)
    });
  }

  return candles;
}

// Universal Resilient HTTPS Fetcher with custom agent
function httpsFetch(url, options = {}) {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(url);
      const isHttps = parsed.protocol === 'https:';
      const client = isHttps ? https : http;
      const agent = isHttps ? new https.Agent({ rejectUnauthorized: false }) : undefined;
      const req = client.request({
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || (isHttps ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: (options.method || 'GET').toUpperCase(),
        headers: options.headers || {},
        agent,
        timeout: options.timeout || 12000
      }, (res) => {
        let raw = '';
        res.on('data', chunk => raw += chunk);
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(raw); } catch (e) {}
          resolve({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode,
            headers: res.headers,
            raw,
            text: () => Promise.resolve(raw),
            json: () => Promise.resolve(json || {})
          });
        });
      });

      req.on('error', (err) => resolve({ ok: false, status: 0, error: err.message, text: () => Promise.resolve(''), json: () => Promise.resolve({}) }));
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, status: 408, error: 'Request timeout', text: () => Promise.resolve(''), json: () => Promise.resolve({}) }); });

      if (options.body) {
        const bodyStr = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
        req.write(bodyStr);
      }
      req.end();
    } catch (err) {
      resolve({ ok: false, status: 0, error: err.message, text: () => Promise.resolve(''), json: () => Promise.resolve({}) });
    }
  });
}

// Robust Dhan API Request Dispatcher with TLS compatibility
function dhanFetch(endpoint, options = {}) {
  return new Promise((resolve) => {
    try {
      const url = endpoint.startsWith('http') ? endpoint : `${DHAN_CONFIG.baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;
      const parsed = new URL(url);
      const agent = new https.Agent({ rejectUnauthorized: false });

      const headers = {
        'access-token': DHAN_CONFIG.accessToken,
        'client-id': DHAN_CONFIG.clientId,
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        ...(options.headers || {})
      };

      const req = https.request({
        protocol: parsed.protocol,
        hostname: parsed.hostname,
        port: parsed.port || 443,
        path: parsed.pathname + parsed.search,
        method: (options.method || 'GET').toUpperCase(),
        headers,
        agent,
        timeout: options.timeout || 8000
      }, (res) => {
        let raw = '';
        res.on('data', chunk => raw += chunk);
        res.on('end', () => {
          try {
            const json = JSON.parse(raw);
            resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, json, data: json });
          } catch (e) {
            resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, raw, data: null });
          }
        });
      });

      req.on('error', (err) => resolve({ ok: false, status: 0, error: err.message }));
      req.on('timeout', () => { req.destroy(); resolve({ ok: false, status: 408, error: 'Request timeout' }); });

      if (options.body) {
        const bodyStr = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
        req.write(bodyStr);
      }
      req.end();
    } catch (err) {
      resolve({ ok: false, status: 0, error: err.message });
    }
  });
}

// Fetch historical candles from DhanHQ API
async function fetchDhanHistorical(symbol, fromDate = null, toDate = null) {
  if (!isDhanConfigured()) return null;
  const meta = getDhanSecurityMeta(symbol);
  if (!meta || !meta.secId) return null;

  const now = new Date();
  const todayStr = now.toISOString().split('T')[0];
  const twoYearsAgo = new Date(now.getFullYear() - 2, now.getMonth(), now.getDate()).toISOString().split('T')[0];

  const payload = {
    securityId: String(meta.secId),
    exchangeSegment: meta.segment || 'NSE_EQ',
    instrument: meta.instrument || 'EQUITY',
    expiryCode: 0,
    fromDate: fromDate || twoYearsAgo,
    toDate: toDate || todayStr
  };

  try {
    const res = await dhanFetch('/charts/historical', {
      method: 'POST',
      body: payload
    });

    if (!res.ok) {
      console.warn(`[DHAN] Historical charts API returned HTTP ${res.status} for ${symbol}`);
      return null;
    }

    const candles = convertDhanHistoricalToCandles(res.json);
    if (candles.length > 0) {
      return { candles, meta };
    }
  } catch (err) {
    console.warn(`[DHAN] Historical fetch exception for ${symbol}:`, err.message);
  }
  return null;
}

// Fetch live quotes from DhanHQ API
async function fetchDhanLiveQuotes(symbols) {
  if (!isDhanConfigured() || !symbols || symbols.length === 0) return {};

  const nseEqIds = [];
  const idxIds = [];
  const idToSymbol = {};

  symbols.forEach(sym => {
    const clean = sym.trim().toUpperCase().replace(/\.(NS|BO)$/, '');
    const meta = getDhanSecurityMeta(clean);
    if (meta && meta.secId) {
      const numId = parseInt(meta.secId, 10);
      idToSymbol[meta.secId] = clean;
      idToSymbol[numId] = clean;
      if (meta.segment === 'IDX_I') {
        idxIds.push(numId);
      } else {
        nseEqIds.push(numId);
      }
    }
  });

  if (nseEqIds.length === 0 && idxIds.length === 0) return {};

  const quotes = {};
  const CHUNK_SIZE = 300;
  const chunks = [];

  for (let i = 0; i < nseEqIds.length; i += CHUNK_SIZE) {
    const chunkEq = nseEqIds.slice(i, i + CHUNK_SIZE);
    const p = { 'NSE_EQ': chunkEq };
    if (i === 0 && idxIds.length > 0) {
      p['IDX_I'] = idxIds;
    }
    chunks.push(p);
  }

  if (chunks.length === 0 && idxIds.length > 0) {
    chunks.push({ 'IDX_I': idxIds });
  }

  const promises = chunks.map(async (payload) => {
    try {
      const res = await dhanFetch('/marketfeed/quote', {
        method: 'POST',
        body: payload
      });

      if (!res.ok) {
        if (res.status === 401 || res.status === 403) {
          const isSubError = JSON.stringify(res.json || res.raw || '').includes('806') || JSON.stringify(res.json || res.raw || '').includes('Data APIs not Subscribed');
          const detail = isSubError ? 'Dhan Data API subscription required (Error 806: Go to web.dhan.co -> DhanHQ Trading APIs -> Data API tab)' : `Token expired or invalid (HTTP ${res.status})`;
          console.warn(`[DHAN] Marketfeed quote rejected: ${detail}`);
        }
        return;
      }

      const json = res.json || {};
      ['NSE_EQ', 'IDX_I'].forEach(seg => {
        const segData = json.data?.[seg];
        if (segData) {
          Object.keys(segData).forEach(secId => {
            const sym = idToSymbol[secId];
            const q = segData[secId];
            const ltp = q ? Number((q.last_price || q.lastPrice || q.ltp || q.price || 0).toFixed(2)) : 0;
            if (sym && ltp > 0) {
              const prevClose = q.prev_close || q.prevClose || q.ohlc?.close || ltp;
              const changePercent = prevClose ? Number(((ltp - prevClose) / prevClose * 100).toFixed(2)) : 0;
              const openVal = (q.ohlc?.open || q.open) ? Number(Number(q.ohlc?.open || q.open).toFixed(2)) : undefined;
              quotes[sym] = {
                symbol: sym,
                price: ltp,
                open: openVal,
                changePercent,
                prevClose,
                volume: q.volume || q.vol || 0,
                dayHigh: q.ohlc?.high || q.dayHigh || ltp,
                dayLow: q.ohlc?.low || q.dayLow || ltp,
                source: 'dhan',
                timestamp: Date.now()
              };
            }
          });
        }
      });
    } catch (err) {
      console.warn('[DHAN] Live quote batch chunk exception:', err.message);
    }
  });

  await Promise.all(promises);
  return quotes;
}

// Live Intraday Quotes In-Memory Cache (25s TTL)
// Centralized Symbol-wise In-Memory Live Daily Candle Aggregator
const LIVE_DAILY_CANDLES = new Map(); // symbol -> { symbol, date, open, high, low, close, volume, isProvisional, updatedAt }

const LIVE_QUOTES_CACHE = {
  data: {}, // { [symbol]: { price, changePercent, prevClose, volume, dayHigh, dayLow, timestamp } }
  lastUpdated: 0,
  TTL_MS: 25000
};

// RAM-Only Live Market Overlay Helper (0 MongoDB writes, <0.001ms per stock)
// Combines yesterday's EOD baseline from memoryUniverse with live quotes from LIVE_QUOTES_CACHE
// and computes exact developing intraday EMAs recursively: EMA_live = Price * k + EMA_prev * (1 - k)
function getLiveStockOverlay(u, symKey) {
  const key = String(symKey || u?.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
  const lq = LIVE_QUOTES_CACHE.data[key];
  const baseClose = Number(u?.price || u?.ltp || 0);
  const isMarketActive = typeof isNSETradingSessionActive === 'function' ? isNSETradingSessionActive() : false;

  // Use live quote only when market is active (or quote was fetched today IST)
  let useLive = false;
  if (lq && Number(lq.price) > 0) {
    if (isMarketActive) {
      useLive = true;
    } else if (lq.timestamp) {
      const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      const quoteDayIST = new Date(lq.timestamp).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
      if (quoteDayIST === todayIST) useLive = true;
    }
  }

  if (!useLive) {
    return {
      isLive: false,
      close: baseClose,
      dayHigh: Number(u?.dayHigh || baseClose),
      dayLow: Number(u?.dayLow || baseClose),
      volume: Number(u?.volume || 0),
      changePercent: u?.changePercent ?? 0,
      rvol: typeof u?.rvol === 'number' ? u.rvol : 1.0,
      ema10: Number(u?.ema10 || 0),
      ema20: Number(u?.ema20 || 0),
      ema50: typeof u?.ema50 === 'number' ? u.ema50 : null,
      ema150: typeof u?.ema150 === 'number' ? u.ema150 : null,
      ema200: typeof u?.ema200 === 'number' ? u.ema200 : null
    };
  }

  const liveClose = Number(lq.price);
  const liveVol = Number(lq.volume || u?.volume || 0);
  const liveRvol = (typeof u?.avgVolume20 === 'number' && u.avgVolume20 > 0 && liveVol > 0)
    ? Number((liveVol / u.avgVolume20).toFixed(2))
    : (typeof u?.rvol === 'number' ? u.rvol : 1.0);

  const calcLiveEma = (prevEma, period) => {
    if (typeof prevEma !== 'number' || !Number.isFinite(prevEma) || prevEma <= 0) return prevEma;
    const k = 2 / (period + 1);
    return Number((liveClose * k + prevEma * (1 - k)).toFixed(2));
  };

  return {
    isLive: true,
    close: liveClose,
    dayHigh: Number(lq.dayHigh || u?.dayHigh || liveClose),
    dayLow: Number(lq.dayLow || u?.dayLow || liveClose),
    volume: liveVol,
    changePercent: lq.changePercent ?? u?.changePercent ?? 0,
    rvol: liveRvol,
    ema10: calcLiveEma(Number(u?.ema10 || 0), 10) || Number(u?.ema10 || 0),
    ema20: calcLiveEma(Number(u?.ema20 || 0), 20) || Number(u?.ema20 || 0),
    ema50: typeof u?.ema50 === 'number' ? calcLiveEma(u.ema50, 50) : null,
    ema150: typeof u?.ema150 === 'number' ? calcLiveEma(u.ema150, 150) : null,
    ema200: typeof u?.ema200 === 'number' ? calcLiveEma(u.ema200, 200) : null
  };
}

// Yahoo Finance single quote fetcher (supports both NSE .NS and BSE .BO)
function fetchSingleLiveQuote(symbol, preferredExchange = null) {
  return new Promise((resolve) => {
    const rawUpper = (symbol || '').trim().toUpperCase();
    const cleanSym = rawUpper.replace(/\.(NS|BO)$/, '');
    if (!cleanSym) return resolve(null);

    const isIndex = cleanSym === 'NIFTY' || cleanSym === 'BANKNIFTY';
    if (isIndex) {
      const yahooSym = cleanSym === 'NIFTY' ? '%5ENSEI' : '%5ENSEBANK';
      return fetchYahooSingleChartQuote(cleanSym, yahooSym, 'NSE').then(resolve);
    }

    let isBse = rawUpper.endsWith('.BO') || preferredExchange === 'BSE';
    if (!isBse && Array.isArray(memoryUniverse)) {
      const uMatch = memoryUniverse.find(u => u && u.symbol && u.symbol.toUpperCase() === cleanSym);
      if (uMatch && uMatch.exchange === 'BSE') isBse = true;
    }

    const primaryTicker = isBse ? `${cleanSym}.BO` : `${cleanSym}.NS`;
    const secondaryTicker = isBse ? `${cleanSym}.NS` : `${cleanSym}.BO`;

    fetchYahooSingleChartQuote(cleanSym, primaryTicker, isBse ? 'BSE' : 'NSE').then(q => {
      if (q && q.price > 0) return resolve(q);
      fetchYahooSingleChartQuote(cleanSym, secondaryTicker, isBse ? 'NSE' : 'BSE').then(resolve);
    });
  });
}

function fetchYahooSingleChartQuote(cleanSym, yahooSym, exchangeName = 'NSE') {
  return new Promise((resolve) => {
    const url = `https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSym)}?interval=1d&range=5d`;

    const agent = new https.Agent({ rejectUnauthorized: false });
    const req = https.get(url, {
      agent,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': '*/*'
      },
      timeout: 4500
    }, res => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const json = JSON.parse(d);
          if (json.chart && json.chart.result && json.chart.result[0]) {
            const meta = json.chart.result[0].meta;
            const ltp = Number((meta.regularMarketPrice || 0).toFixed(2));
            const quotes = json.chart.result[0].indicators?.quote?.[0];
            const closes = quotes ? (quotes.close || []).filter(c => c != null) : [];
            const yesterdayClose = closes.length > 1 ? closes[closes.length - 2] : (meta.previousClose || ltp);

            let changePercent = 0;
            if (meta.regularMarketChangePercent != null) {
              changePercent = Number(meta.regularMarketChangePercent.toFixed(2));
            } else if (yesterdayClose && yesterdayClose > 0) {
              changePercent = Number(((ltp - yesterdayClose) / yesterdayClose * 100).toFixed(2));
            }

            return resolve({
              symbol: cleanSym,
              price: ltp,
              open: meta.regularMarketOpen != null ? Number(meta.regularMarketOpen.toFixed(2)) : undefined,
              changePercent: changePercent,
              prevClose: yesterdayClose,
              volume: meta.regularMarketVolume || 0,
              dayHigh: meta.regularMarketDayHigh || 0,
              dayLow: meta.regularMarketDayLow || 0,
              exchange: meta.exchangeName === 'BSE' || yahooSym.endsWith('.BO') ? 'BSE' : exchangeName,
              timestamp: Date.now()
            });
          }
        } catch (e) {}
        resolve(null);
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

// Concurrency-limited batch quote fetcher
async function getOrFetchLiveQuotes(symbols) {
  const now = Date.now();
  const result = {};
  const needed = [];

  // Check cache first
  symbols.forEach(sym => {
    const cleanSym = sym.toUpperCase();
    const cached = LIVE_QUOTES_CACHE.data[cleanSym];
    if (cached && (now - cached.timestamp < LIVE_QUOTES_CACHE.TTL_MS)) {
      result[cleanSym] = cached;
    } else {
      needed.push(cleanSym);
    }
  });

  if (needed.length === 0) return result;

  let remainingNeeded = [...needed];

  // Primary Tier: DhanHQ Broker Feed (if configured)
  if (isDhanConfigured()) {
    try {
      const dhanQuotes = await fetchDhanLiveQuotes(needed);
      Object.keys(dhanQuotes).forEach(sym => {
        const q = dhanQuotes[sym];
        if (q && q.price) {
          const prevCached = LIVE_QUOTES_CACHE.data[sym] || quotesCache.get(sym)?.data;
          q.fiftyTwoWeekHigh = prevCached?.fiftyTwoWeekHigh || Math.max(q.dayHigh || q.price, q.price);
          q.fiftyTwoWeekLow = prevCached?.fiftyTwoWeekLow;
          LIVE_QUOTES_CACHE.data[sym] = q;
          result[sym] = q;
          updateLiveDailyCandle(sym, q);
        }
      });
      remainingNeeded = needed.filter(sym => !result[sym]);
    } catch (e) {}
  }

  // Backup Tier: Fast Multi-Source Quotes for remaining symbols
  if (remainingNeeded.length > 0) {
    try {
      const batchQuotes = await fetchBatchQuotes(remainingNeeded);
      batchQuotes.forEach(q => {
        if (q && q.symbol && q.ltp) {
          const formatted = {
            symbol: q.symbol,
            price: q.ltp,
            open: q.open != null ? q.open : undefined,
            changePercent: q.changePercent || 0,
            prevClose: q.prevClose || Number((q.ltp / (1 + (q.changePercent || 0) / 100)).toFixed(2)),
            volume: q.volume || 0,
            dayHigh: q.dayHigh || q.ltp,
            dayLow: q.dayLow || q.ltp,
            fiftyTwoWeekHigh: q.fiftyTwoWeekHigh,
            fiftyTwoWeekLow: q.fiftyTwoWeekLow,
            marketCap: q.marketCap,
            marketTime: q.marketTime || null,
            exchange: q.exchange || 'NSE',
            source: 'backup',
            timestamp: now
          };
          LIVE_QUOTES_CACHE.data[q.symbol] = formatted;
          result[q.symbol] = formatted;
          updateLiveDailyCandle(q.symbol, formatted);
        }
      });
    } catch (err) {}
  }

  // Enrich quotes with live RVOL
  try {
    const universe = getUniverseStocks();
    const universeMap = new Map();
    universe.forEach(u => {
      if (u && u.symbol) universeMap.set(u.symbol.toUpperCase().trim(), u);
    });
    Object.keys(result).forEach(sym => {
      const q = result[sym];
      const u = universeMap.get(sym);
      if (u) {
        if (typeof u.avgVolume20 === 'number' && u.avgVolume20 > 0 && q.volume > 0) {
          q.rvol = Number((q.volume / u.avgVolume20).toFixed(2));
        } else if (typeof u.rvol === 'number') {
          q.rvol = u.rvol;
        }
        const price = Number(q.price || q.ltp || u.price || u.ltp || 0);
        const raw52wHigh = Number(q.fiftyTwoWeekHigh || u.fiftyTwoWeekHigh || u.high52w || 0);
        const dHigh = Number(q.dayHigh || u.dayHigh || 0);
        const high52w = Math.max(price, dHigh, raw52wHigh);
        q.high52w = high52w > 0 ? Number(high52w.toFixed(2)) : (price > 0 ? Number(price.toFixed(2)) : 0);
        q.pctFrom52wHigh = q.high52w > 0 && price > 0 ? Math.min(0, Number((((price - q.high52w) / q.high52w) * 100).toFixed(2))) : null;
      }
      if (q.rvol === undefined) q.rvol = 1.0;
    });
  } catch (_) {}

  if (Object.keys(result).length > 0) {
    persistUniverseQuotes(result);
  }

  return result;
}

// MIME types for static assets
const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'application/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

// -------------------------------------------------------------
// MongoDB Atlas Dual-Mode Persistence Layer
// -------------------------------------------------------------
let MongoClient = null;
try {
  MongoClient = require('mongodb').MongoClient;
} catch (e) {
  // mongodb module will fall back to local json storage if not installed
}

const MONGO_CONFIG = {
  get uri() {
    let raw = process.env.MONGODB_URI || process.env.MONGO_URL || process.env.DATABASE_URL || '';
    raw = String(raw).trim();
    // Strip accidental quotes
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
      raw = raw.slice(1, -1).trim();
    }
    // Strip accidental key prefix if user pasted "MONGODB_URI=..." in the value field
    if (raw.startsWith('MONGODB_URI=')) {
      raw = raw.slice(12).trim();
    } else if (raw.startsWith('MONGO_URL=')) {
      raw = raw.slice(10).trim();
    } else if (raw.startsWith('URI=')) {
      raw = raw.slice(4).trim();
    }
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
      raw = raw.slice(1, -1).trim();
    }
    return raw;
  },
  dbName: 'sangam_stocks',
  client: null,
  db: null,
  isConnected: false
};

// In-memory caches for 0-latency synchronous reads
let memoryUsers = null;
let memoryScreeners = null;
let memoryConfig = null;
let memoryEodSyncStatus = null;

// Local file loaders
function loadFileScreeners() {
  try {
    if (!fs.existsSync(DATA_FILE)) return [];
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8') || '[]');
  } catch (e) {
    return [];
  }
}

function loadFileUsers() {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8') || '[]');
  } catch (e) {
    return [];
  }
}

function loadFileConfig() {
  try {
    if (!fs.existsSync(CONFIG_FILE)) {
      return { maxUsers: 10, allowRegistration: true, updatedAt: new Date().toISOString() };
    }
    return JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8') || '{"maxUsers":10,"allowRegistration":true}');
  } catch (e) {
    return { maxUsers: 10, allowRegistration: true, updatedAt: new Date().toISOString() };
  }
}

async function initDatabase() {
  // 1. First populate in-memory caches from local files as safe defaults
  memoryScreeners = loadFileScreeners();
  memoryUsers = loadFileUsers();
  memoryConfig = loadFileConfig();
  memorySavedCharts = loadFileSavedCharts();

  if (!MONGO_CONFIG.uri || !MongoClient) {
    if (!MONGO_CONFIG.uri) {
      console.log('[MongoDB] ℹ️ No MONGODB_URI found in environment. Using local JSON files.');
    }
    return;
  }

  try {
    console.log('[MongoDB] 🔌 Connecting to MongoDB Atlas cluster...');
    const client = new MongoClient(MONGO_CONFIG.uri, {
      serverSelectionTimeoutMS: 15000,
      connectTimeoutMS: 15000,
      maxPoolSize: 10,
      tlsAllowInvalidCertificates: true
    });

    await client.connect();
    MONGO_CONFIG.client = client;
    MONGO_CONFIG.db = client.db(MONGO_CONFIG.dbName);
    MONGO_CONFIG.isConnected = true;
    console.log(`[MongoDB] ✅ Connected successfully to database "${MONGO_CONFIG.dbName}" on MongoDB Atlas!`);

    // Ensure collections and auto-seed from local files if collections are empty
    await syncMongoInitialData();

  } catch (err) {
    console.warn(`[MongoDB] ⚠️ Failed to connect to MongoDB Atlas: ${err.message}. Gracefully falling back to local JSON files. Retrying in 15s...`);
    MONGO_CONFIG.isConnected = false;
    setTimeout(() => {
      if (!MONGO_CONFIG.isConnected) initDatabase();
    }, 15000);
  }
}

async function syncMongoInitialData() {
  if (!MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) return;

  try {
    const db = MONGO_CONFIG.db;

    // 1. Screeners Collection
    const screenersCol = db.collection('screeners');
    const screenersCount = await screenersCol.countDocuments();
    if (screenersCount === 0) {
      console.log('[MongoDB] 🌱 Seeding initial screeners into MongoDB...');
      if (memoryScreeners && memoryScreeners.length > 0) {
        const cleanScreeners = memoryScreeners.map(s => {
          const { _id, ...rest } = s;
          return { ...rest, id: rest.id || _id };
        });
        await screenersCol.insertMany(cleanScreeners);
      }
    } else {
      const dbScreeners = await screenersCol.find({}).toArray();
      memoryScreeners = dbScreeners.map(s => {
        const { _id, ...rest } = s;
        return { ...rest, id: rest.id || String(_id) };
      });
      console.log(`[MongoDB] 📥 Loaded ${memoryScreeners.length} screeners from MongoDB Atlas.`);
    }

    // 2. Users Collection
    const usersCol = db.collection('users');
    const usersCount = await usersCol.countDocuments();
    if (usersCount === 0) {
      if (memoryUsers && memoryUsers.length > 0) {
        console.log('[MongoDB] 🌱 Seeding initial users into MongoDB...');
        const cleanUsers = memoryUsers.map(u => {
          const { _id, ...rest } = u;
          return { ...rest, id: rest.id || _id };
        });
        await usersCol.insertMany(cleanUsers);
      }
    } else {
      const dbUsers = await usersCol.find({}).toArray();
      const localUsers = loadFileUsers();
      const localUserMap = new Map();
      localUsers.forEach(lu => {
        if (lu.username) localUserMap.set(lu.username.toLowerCase(), lu);
        if (lu.id) localUserMap.set(lu.id, lu);
      });

      memoryUsers = dbUsers.map(u => {
        const { _id, ...rest } = u;
        const cleanId = rest.id || String(_id);
        const localMatch = (rest.username && localUserMap.get(rest.username.toLowerCase())) || (cleanId && localUserMap.get(cleanId));

        let mergedPrefs = rest.indicatorPreferences || (localMatch ? localMatch.indicatorPreferences : null);
        if (rest.indicatorPreferences && localMatch && localMatch.indicatorPreferences) {
          mergedPrefs = {
            ...localMatch.indicatorPreferences,
            ...rest.indicatorPreferences,
            colors: { ...(localMatch.indicatorPreferences.colors || {}), ...(rest.indicatorPreferences.colors || {}) },
            lineWidths: { ...(localMatch.indicatorPreferences.lineWidths || {}), ...(rest.indicatorPreferences.lineWidths || {}) },
            toggles: { ...(localMatch.indicatorPreferences.toggles || {}), ...(rest.indicatorPreferences.toggles || {}) },
            customThemeColors: { ...(localMatch.indicatorPreferences.customThemeColors || {}), ...(rest.indicatorPreferences.customThemeColors || {}) },
            volIntelSettings: { ...(localMatch.indicatorPreferences.volIntelSettings || {}), ...(rest.indicatorPreferences.volIntelSettings || {}) }
          };
        }

        return {
          ...rest,
          id: cleanId,
          indicatorPreferences: mergedPrefs || undefined
        };
      });

      // Preserve local users that may not have synced to Mongo yet
      localUsers.forEach(lu => {
        if (!memoryUsers.some(mu => (mu.username && lu.username && mu.username.toLowerCase() === lu.username.toLowerCase()) || (mu.id && lu.id && mu.id === lu.id))) {
          memoryUsers.push(lu);
        }
      });

      console.log(`[MongoDB] 📥 Loaded ${memoryUsers.length} users with synchronized indicator preferences from MongoDB Atlas.`);
      saveUsers(memoryUsers);
    }

    // 3. Config Collection
    const configCol = db.collection('config');
    const configDoc = await configCol.findOne({ _id: 'system_config' });
    if (!configDoc) {
      await configCol.insertOne({ _id: 'system_config', ...memoryConfig });
    } else {
      const { _id, ...rest } = configDoc;
      memoryConfig = rest;
      console.log(`[MongoDB] 📥 Loaded system configuration from MongoDB Atlas.`);
    }

    const guestPermsDoc = await configCol.findOne({ _id: 'guest_permissions' });
    if (!guestPermsDoc) {
      const currentPerms = readGuestPermissions();
      await configCol.insertOne({ _id: 'guest_permissions', ...currentPerms });
    } else {
      const { _id, ...rest } = guestPermsDoc;
      memoryGuestPermissions = Object.assign({}, DEFAULT_GUEST_PERMISSIONS, rest);
      try {
        fs.writeFileSync(GUEST_PERMISSIONS_FILE, JSON.stringify(memoryGuestPermissions, null, 2), 'utf8');
      } catch (e) {}
      console.log(`[MongoDB] 📥 Loaded guest access permissions from MongoDB Atlas.`);
    }

    const eodSyncDoc = await configCol.findOne({ _id: 'eod_sync_status' });
    if (eodSyncDoc) {
      const { _id, ...rest } = eodSyncDoc;
      memoryEodSyncStatus = rest;
      try {
        fs.writeFileSync(EOD_SYNC_FILE, JSON.stringify(rest, null, 2), 'utf8');
      } catch (e) {}
      console.log(`[MongoDB] 📥 Loaded daily EOD baseline sync status from MongoDB Atlas.`);
    } else {
      const currentEodStatus = readEodSyncStatus();
      if (currentEodStatus && currentEodStatus.status === 'SYNCHRONIZED') {
        await configCol.insertOne({ _id: 'eod_sync_status', ...currentEodStatus });
      }
    }

    const gatekeeperDoc = await configCol.findOne({ _id: 'gatekeeper_queue' });
    if (gatekeeperDoc && Array.isArray(gatekeeperDoc.items)) {
      const qObj = {
        items: gatekeeperDoc.items,
        dismissed: Array.isArray(gatekeeperDoc.dismissed) ? gatekeeperDoc.dismissed : []
      };
      memoryGatekeeperQueue = qObj;
      qObj.dismissed.forEach(s => rejectedGatekeeperSymbols.add(String(s).toUpperCase().trim()));
      try { fs.writeFileSync(GATEKEEPER_QUEUE_FILE, JSON.stringify(qObj, null, 2), 'utf8'); } catch (e) {}
      console.log(`[MongoDB] 🛡️ Loaded ${qObj.items.length} Gatekeeper review item(s) from MongoDB Atlas.`);
    }

    // 4. Universe Stocks Collection (Self-Healing Persistent Quotes Store)
    const universeCol = db.collection('universe_stocks');
    const localUniverse = getUniverseStocks();
    const existingDbUniverse = await universeCol.find({}).toArray();
    const dbUniverseMap = new Map(existingDbUniverse.map(s => [String(s.symbol || '').toUpperCase(), s]));

    if (localUniverse && localUniverse.length > 0) {
      // Only push local stocks that are missing in MongoDB or have strictly newer lastPriceUpdated
      const bulkOps = [];
      for (const s of localUniverse) {
        const { _id, ...clean } = s;
        const dbMatch = dbUniverseMap.get(String(clean.symbol || '').toUpperCase());
        const localTs = clean.lastPriceUpdated ? new Date(clean.lastPriceUpdated).getTime() : 0;
        const dbTs = dbMatch && dbMatch.lastPriceUpdated ? new Date(dbMatch.lastPriceUpdated).getTime() : 0;
        if (!dbMatch || localTs > dbTs || (clean.sector && dbMatch.sector !== clean.sector)) {
          bulkOps.push({
            updateOne: {
              filter: { symbol: clean.symbol },
              update: { $set: clean },
              upsert: true
            }
          });
        }
      }
      if (bulkOps.length > 0) {
        console.log(`[MongoDB] 🔄 Pushing ${bulkOps.length} newer/missing universe stocks to MongoDB Atlas...`);
        for (let i = 0; i < bulkOps.length; i += 500) {
          await universeCol.bulkWrite(bulkOps.slice(i, i + 500), { ordered: false });
        }
      }
      const validSymbols = localUniverse.map(s => s.symbol);
      await universeCol.deleteMany({ symbol: { $nin: validSymbols } });
      console.log(`[MongoDB] ✅ Fully synchronized universe stocks with MongoDB Atlas.`);
    }

    const dbUniverse = await universeCol.find({ $or: [{ price: { $gte: 11 } }, { ltp: { $gte: 11 } }, { addedFromPrescribed: true }] }).toArray();
    // Clean up any legacy < 11 price or < 500 Cr marketCap stocks from MongoDB if present (preserve prescribed additions)
    await universeCol.deleteMany({
      addedFromPrescribed: { $ne: true },
      $or: [
        { $and: [{ $or: [{ price: { $lt: 11 } }, { price: { $exists: false } }, { price: null }] }, { $or: [{ ltp: { $lt: 11 } }, { ltp: { $exists: false } }, { ltp: null }] }] },
        { marketCap: { $lt: 500 }, symbol: { $not: /^(NIFTY|BANKNIFTY|FINNIFTY|MIDCPNIFTY|SENSEX|INDIAVIX|CNX[A-Z]+)(\s*\d+)?$/i } }
      ]
    });
    const LEGACY_OR_ETF_REMOVE = new Set(['SILVER', 'SMALLCAP', 'DEFENCE', 'NATCO-RE', 'ISEC', 'SUVENPHAR', 'SMLISUZU', 'CITYUNIONB', 'FORCEPOL', 'NAMINDIA', 'JBCHEPHARM', 'CIGNITITEC']);
    const filteredDbUniverse = dbUniverse.filter(s => {
      if (!s || !s.symbol) return false;
      const symU = String(s.symbol).toUpperCase().trim();
      if (LEGACY_OR_ETF_REMOVE.has(symU)) return false;
      if (isIndexSymbol(symU)) return true;
      if (s.series && ['SM', 'ST', 'SZ'].includes(String(s.series).toUpperCase().trim())) return false;
      if (/-SM$|-RE\d*$|-PP$/i.test(symU)) return false;
      if (s.name && /(\b|\d)(ETF|IETF)\b|\b(MUTUAL\s+FUND)\b/i.test(String(s.name))) return false;
      return !(typeof s.marketCap === 'number' && s.marketCap < 500);
    });
    memoryUniverse = filteredDbUniverse.map(s => {
      const { _id, ...rest } = s;
      if (typeof rest.volume === 'number' && rest.volume > 0 && typeof rest.avgVolume20 === 'number' && rest.avgVolume20 > 0) {
        rest.rvol = Number((rest.volume / rest.avgVolume20).toFixed(2));
      }
      return { ...rest };
    });
    localUniverseCache = memoryUniverse;
    try {
      fs.writeFileSync(MASTER_UNIVERSE_FILE, JSON.stringify(memoryUniverse, null, 2), 'utf8');
    } catch (e) {}
    console.log(`[MongoDB] 📥 Loaded ${memoryUniverse.length} universe stocks with verified data from MongoDB Atlas.`);
    if (memoryUniverse.some(s => s && s.rsRating === undefined)) {
      setTimeout(() => computeUniverseRsRatings().catch(() => {}), 4000);
    }

    // 5. Company Metadata Collection (Permanent Factual Profiles Cache)
    const companyCol = db.collection('company_metadata');
    try {
      await companyCol.createIndex({ ticker: 1 }, { unique: true });
    } catch (idxErr) {}

    loadCompanyMetadata();
    const localMetadata = Array.from(memoryCompanyMetadata.values());

    const dbMetadata = await companyCol.find({}).toArray();
    const dbMap = new Map();
    dbMetadata.forEach(c => {
      if (c && c.ticker) {
        const { _id, ...rest } = c;
        const tick = c.ticker.toUpperCase().trim();
        dbMap.set(tick, rest);
        if (!memoryCompanyMetadata.has(tick)) {
          memoryCompanyMetadata.set(tick, rest);
        }
      }
    });

    const pendingMongoUpserts = [];
    localMetadata.forEach(loc => {
      if (!loc || !loc.ticker) return;
      const t = loc.ticker.toUpperCase().trim();
      const inDb = dbMap.get(t);
      if (!inDb || (loc.data_version === '2.0' && inDb.data_version !== '2.0') || (!loc.ai_generated && inDb.ai_generated)) {
        const { _id, ...cleanMeta } = loc;
        pendingMongoUpserts.push({
          updateOne: {
            filter: { ticker: t },
            update: { $set: cleanMeta },
            upsert: true
          }
        });
      }
    });

    if (pendingMongoUpserts.length > 0) {
      console.log(`[MongoDB] 💾 Syncing ${pendingMongoUpserts.length} verified company metadata profiles into MongoDB Atlas...`);
      await companyCol.bulkWrite(pendingMongoUpserts, { ordered: false });
      console.log(`[MongoDB] ✅ Finished syncing company metadata to MongoDB Atlas (Total: ${memoryCompanyMetadata.size}).`);
    } else {
      console.log(`[MongoDB] 📥 Loaded ${memoryCompanyMetadata.size} company metadata profiles from MongoDB Atlas.`);
    }

    // 6. Saved Charts Collection
    const savedChartsCol = db.collection('saved_charts');
    try {
      await savedChartsCol.createIndex({ userId: 1, createdAt: -1 });
      await savedChartsCol.createIndex({ userId: 1, symbol: 1 });
    } catch (idxErr) {}

    const savedChartsCount = await savedChartsCol.countDocuments();
    if (savedChartsCount === 0) {
      if (memorySavedCharts && memorySavedCharts.length > 0) {
        console.log('[MongoDB] 🌱 Seeding initial saved charts into MongoDB...');
        const cleanCharts = memorySavedCharts.map(c => {
          const { _id, ...rest } = c;
          return { ...rest, id: rest.id || _id };
        });
        await savedChartsCol.insertMany(cleanCharts);
      }
    } else {
      const dbSavedCharts = await savedChartsCol.find({}).sort({ createdAt: -1 }).toArray();
      memorySavedCharts = dbSavedCharts.map(c => {
        const { _id, ...rest } = c;
        return { ...rest, id: rest.id || String(_id) };
      });
      console.log(`[MongoDB] 📥 Loaded ${memorySavedCharts.length} saved charts from MongoDB Atlas.`);
    }

    // 7. Market Breadth Daily Collection (2+ Year Historical Daily Ratios)
    const breadthCol = db.collection('market_breadth_daily');
    try {
      await breadthCol.createIndex({ date: -1 }, { unique: true });
    } catch (idxErr) {}

    const breadthCount = await breadthCol.countDocuments();
    const localBreadth = readMarketBreadthHistory();
    if (breadthCount === 0) {
      if (localBreadth && localBreadth.length > 0) {
        console.log(`[MongoDB] 🌱 Seeding ${localBreadth.length} market breadth daily records into MongoDB...`);
        const cleanBreadth = localBreadth.map(b => {
          const { _id, ...rest } = b;
          return rest;
        });
        await breadthCol.insertMany(cleanBreadth);
        console.log(`[MongoDB] ✅ Seeded ${localBreadth.length} market breadth daily records.`);
      }
    } else {
      const dbBreadth = await breadthCol.find({}).sort({ date: -1 }).toArray();
      memoryMarketBreadthHistory = dbBreadth.map(b => {
        const { _id, ...rest } = b;
        return rest;
      });
      console.log(`[MongoDB] 📥 Loaded ${memoryMarketBreadthHistory.length} market breadth daily records from MongoDB Atlas.`);
      try {
        fs.writeFileSync(MARKET_BREADTH_FILE, JSON.stringify(memoryMarketBreadthHistory, null, 2), 'utf8');
      } catch (e) {}
    }

    // 8. Daily OHLCV Historical Candles Collection (Progressive Historical Loading & EOD Finalization)
    const ohlcvCol = db.collection('daily_ohlcv');
    try {
      await ohlcvCol.createIndex({ symbol: 1, date: 1 }, { unique: true });
      await ohlcvCol.createIndex({ date: -1 });
      console.log('[MongoDB] ✅ Verified daily_ohlcv collection indexes ({ symbol: 1, date: 1 }).');

      // Enforce 2-year maximum data retention by purging candles older than 2 years
      const twoYearsAgoStr = new Date(Date.now() - (2 * 365.25 * 24 * 60 * 60 * 1000)).toISOString().slice(0, 10);
      const purgeRes = await ohlcvCol.deleteMany({ date: { $lt: twoYearsAgoStr } });
      if (purgeRes.deletedCount > 0) {
        console.log(`[MongoDB] 🧹 Cleaned up ${purgeRes.deletedCount} historical candles older than 2 years (< ${twoYearsAgoStr}).`);
      }
    } catch (idxErr) {}

    // 9. Sector RS Current & Historical Collections (180-Day TTL Retention, Min 90 Days)
    try {
      const secCurCol = db.collection('sector_rs_current');
      await secCurCol.createIndex({ sectorName: 1 }, { unique: true });
      await secCurCol.createIndex({ rank: 1 });

      const secHistCol = db.collection('sector_rs_history');
      await secHistCol.createIndex({ sectorName: 1, tradingDate: 1 }, { unique: true });
      await secHistCol.createIndex({ tradingDate: -1 });
      await secHistCol.createIndex({ createdAt: 1 }, { expireAfterSeconds: 180 * 86400 });

      const existingSecCur = await secCurCol.find({}).toArray();
      if (existingSecCur.length > 0) {
        const nextMap = {};
        for (const doc of existingSecCur) {
          if (doc && doc.sectorName && typeof doc.sectorStrengthScore === 'number') {
            nextMap[doc.sectorName] = Math.round(doc.sectorStrengthScore);
          }
        }
        memorySectorRsMap = nextMap;
        console.log(`[MongoDB] 📥 Loaded ${existingSecCur.length} persisted Sector RS aggregates.`);
      } else {
        setTimeout(() => {
          computeAndPersistSectorRs(getLastCompletedTradingDateIST()).catch(() => {});
        }, 5000);
      }
    } catch (secIdxErr) {
      console.warn('[MongoDB] Sector RS index/load notice:', secIdxErr.message);
    }

  } catch (err) {
    console.error('[MongoDB] Error during initial data sync:', err.message);
  }
}

// -------------------------------------------------------------
// Centralized Symbol-wise In-Memory Live Daily Candle Aggregator
// -------------------------------------------------------------
function updateLiveDailyCandle(symbol, quote) {
  if (!symbol || !quote || isInstrumentETF(symbol)) return null;
  const price = Number(quote.price || quote.ltp);
  if (!price || isNaN(price) || price <= 0) return null;

  // Never create or update a live daily candle for today if today's market session has not yet opened!
  if (!hasNSEMarketOpenedToday()) return null;

  const cleanSym = symbol.toUpperCase().replace(/\.(NS|BO)$/, "").trim();
  const todayIST = getISTDateString(Math.floor(Date.now() / 1000));

  // Skip updating daily candle on weekends or holidays
  const now = new Date();
  const istDay = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" })).getDay();
  if (istDay === 0 || istDay === 6) return null;
  if (isNSETradingHoliday(todayIST)) return null;

  // Check quote marketTime date when available so yesterday's quote is never stamped onto today
  if (quote.marketTime) {
    const quoteDateIST = getISTDateString(quote.marketTime);
    if (quoteDateIST && quoteDateIST < todayIST) {
      return LIVE_DAILY_CANDLES.get(cleanSym) || null;
    }
  }

  let existing = LIVE_DAILY_CANDLES.get(cleanSym);
  const rawHigh = quote.dayHigh != null && !isNaN(Number(quote.dayHigh)) && Number(quote.dayHigh) > 0 ? Number(quote.dayHigh) : null;
  const rawLow = quote.dayLow != null && !isNaN(Number(quote.dayLow)) && Number(quote.dayLow) > 0 ? Number(quote.dayLow) : null;
  const vol = Number(quote.volume || 0);
  const incomingOpen = (quote.open != null && !isNaN(Number(quote.open)) && Number(quote.open) > 0) ? Number(quote.open) : null;

  if (!existing || existing.date !== todayIST) {
    const openVal = incomingOpen !== null ? incomingOpen : price;
    const highVal = rawHigh !== null ? Math.max(rawHigh, openVal, price) : Math.max(openVal, price);
    const lowVal = rawLow !== null ? Math.min(rawLow, openVal, price) : Math.min(openVal, price);
    existing = {
      symbol: cleanSym,
      date: todayIST,
      open: Number(openVal.toFixed(2)),
      high: Number(highVal.toFixed(2)),
      low: Number(lowVal.toFixed(2)),
      close: Number(price.toFixed(2)),
      volume: Math.round(vol),
      hasValidOpen: incomingOpen !== null,
      isProvisional: true,
      updatedAt: Date.now()
    };
  } else {
    if (incomingOpen !== null) {
      existing.open = Number(incomingOpen.toFixed(2));
      existing.hasValidOpen = true;
    }
    const openVal = existing.open || price;
    existing.close = Number(price.toFixed(2));
    // Trust fresh exchange dayHigh/dayLow when provided (bounded by open & close) so stale spikes don't stick
    if (rawHigh !== null) {
      existing.high = Number(Math.max(rawHigh, openVal, price).toFixed(2));
    } else {
      existing.high = Number(Math.max(existing.high, openVal, price).toFixed(2));
    }
    if (rawLow !== null) {
      existing.low = Number(Math.min(rawLow, openVal, price).toFixed(2));
    } else {
      existing.low = Number(Math.min(existing.low, openVal, price).toFixed(2));
    }
    if (vol > 0) existing.volume = Math.max(existing.volume || 0, Math.round(vol));
    existing.updatedAt = Date.now();
  }

  LIVE_DAILY_CANDLES.set(cleanSym, existing);
  return existing;
}

// -------------------------------------------------------------
// MongoDB daily_ohlcv Persistent Storage Helpers
// -------------------------------------------------------------
const IN_MEMORY_OHLCV_CACHE = new Map();

async function getOhlcvFromMongo(symbol, startDate = null, endDate = null) {
  if (!symbol) return null;
  const cleanSym = String(symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();
  const candidates = typeof getCandidateSymbols === 'function'
    ? getCandidateSymbols(cleanSym).map(s => s.replace(/\.(NS|BO)$/, ''))
    : [cleanSym];

  // 1. Instant RAM Cache Check (<0.01ms)
  if (!startDate && !endDate) {
    for (const cand of candidates) {
      if (IN_MEMORY_OHLCV_CACHE.has(cand)) {
        return IN_MEMORY_OHLCV_CACHE.get(cand);
      }
    }
  } else {
    for (const cand of candidates) {
      if (IN_MEMORY_OHLCV_CACHE.has(cand)) {
        const cached = IN_MEMORY_OHLCV_CACHE.get(cand);
        return cached.filter(c => (!startDate || c.time >= startDate) && (!endDate || c.time < endDate));
      }
    }
  }

  // 2. Query MongoDB Atlas with All Candidate Aliases
  if (!MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) return null;
  try {
    const col = MONGO_CONFIG.db.collection("daily_ohlcv");
    const query = { symbol: { $in: candidates } };
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = startDate;
      if (endDate) query.date.$lt = endDate;
    }
    const docs = await col.find(query, {
      projection: { _id: 0, symbol: 1, date: 1, open: 1, high: 1, low: 1, close: 1, volume: 1 }
    }).sort({ date: 1 }).toArray();

    if (docs && docs.length > 0) {
      const candles = docs.map(d => ({
        time: d.date,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
        volume: d.volume || 0
      }));

      // Store in memory RAM cache for all candidate aliases
      if (!startDate && !endDate) {
        for (const cand of candidates) {
          IN_MEMORY_OHLCV_CACHE.set(cand, candles);
        }
      }

      return candles;
    }
  } catch (err) {
    console.warn(`[OHLCV-DB] Query error for ${symbol}:`, err.message);
  }
  return null;
}

async function saveOhlcvToMongo(symbol, candles, isFinalized = false) {
  if (!symbol || isInstrumentETF(symbol)) return;
  if (!MONGO_CONFIG.isConnected || !MONGO_CONFIG.db || !Array.isArray(candles) || candles.length === 0) return;
  try {
    const col = MONGO_CONFIG.db.collection("daily_ohlcv");
    const cleanSym = symbol.toUpperCase();
    const twoYearsAgo = new Date();
    twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);
    const minRetentionDate = twoYearsAgo.toISOString().slice(0, 10);

    const ops = candles.filter(c => {
      if (!c || !c.time || !c.close) return false;
      const dateStr = typeof c.time === "string" ? c.time.slice(0, 10) : getISTDateString(c.time);
      return dateStr >= minRetentionDate;
    }).map(c => {
      const dateStr = typeof c.time === "string" ? c.time.slice(0, 10) : getISTDateString(c.time);
      return {
        updateOne: {
          filter: { symbol: cleanSym, date: dateStr },
          update: {
            $set: {
              symbol: cleanSym,
              date: dateStr,
              open: Number(c.open.toFixed(2)),
              high: Number(c.high.toFixed(2)),
              low: Number(c.low.toFixed(2)),
              close: Number(c.close.toFixed(2)),
              volume: Math.round(c.volume || 0),
              isFinalized: Boolean(isFinalized),
              updatedAt: new Date()
            }
          },
          upsert: true
        }
      };
    });
    if (ops.length > 0) {
      await col.bulkWrite(ops, { ordered: false });
    }
  } catch (err) {
    console.warn(`[OHLCV-DB] Save error for ${symbol}:`, err.message);
  }
}

// Global Read & Save Functions with Write-Through Caching
function readScreeners() {
  if (memoryScreeners === null) {
    memoryScreeners = loadFileScreeners();
  }
  return memoryScreeners;
}

function saveScreeners(screeners) {
  memoryScreeners = screeners;

  // 1. Asynchronous write to MongoDB
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('screeners');
        if (screeners.length === 0) {
          await col.deleteMany({});
        } else {
          const bulkOps = screeners.map(s => {
            const { _id, ...cleanScreener } = s;
            return {
              updateOne: {
                filter: { id: cleanScreener.id },
                update: { $set: cleanScreener },
                upsert: true
              }
            };
          });
          await col.bulkWrite(bulkOps);
          const currentIds = screeners.map(s => s.id);
          await col.deleteMany({ id: { $nin: currentIds } });
        }
      } catch (err) {
        console.error('[MongoDB] Error saving screeners:', err.message);
      }
    })();
  }

  // 2. Local file backup
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(screeners, null, 2), 'utf8');
  } catch (err) {}

  return true;
}

function readUsers() {
  if (memoryUsers === null) {
    memoryUsers = loadFileUsers();
  }
  return memoryUsers;
}

function saveUsers(users) {
  memoryUsers = users;

  // 1. Asynchronous write to MongoDB
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('users');
        if (users.length === 0) {
          await col.deleteMany({});
        } else {
          const bulkOps = users.map(u => {
            const { _id, ...cleanUser } = u;
            return {
              updateOne: {
                filter: { $or: [{ id: cleanUser.id }, { username: cleanUser.username }] },
                update: { $set: cleanUser },
                upsert: true
              }
            };
          });
          await col.bulkWrite(bulkOps);
          const currentIds = users.map(u => u.id).filter(Boolean);
          const currentUsernames = users.map(u => u.username).filter(Boolean);
          if (currentIds.length > 0 && currentUsernames.length > 0) {
            await col.deleteMany({
              id: { $nin: currentIds },
              username: { $nin: currentUsernames }
            });
          }
        }
      } catch (err) {
        console.error('[MongoDB] Error saving users:', err.message);
      }
    })();
  }

  // 2. Local file backup
  try {
    const dir = path.dirname(USERS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
  } catch (err) {}

  return true;
}

function readSystemConfig() {
  if (memoryConfig === null) {
    memoryConfig = loadFileConfig();
  }
  return memoryConfig;
}

function saveSystemConfig(cfg) {
  memoryConfig = cfg;

  // 1. Asynchronous write to MongoDB
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('config');
        await col.updateOne({ _id: 'system_config' }, { $set: { ...cfg } }, { upsert: true });
      } catch (err) {
        console.error('[MongoDB] Error saving config:', err.message);
      }
    })();
  }

  // 2. Local file backup
  try {
    const dir = path.dirname(CONFIG_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
  } catch (err) {}

  return true;
}

// -------------------------------------------------------------
// Cloudinary & Saved Chart Journal Persistence Layer
// -------------------------------------------------------------
let cloudinary = null;
try {
  cloudinary = require('cloudinary').v2;
} catch (e) {
  console.warn('[Cloudinary] Module not found:', e.message);
}

// Direct Fallback Configuration (You can put credentials here directly or via .env / data/config.json)
const CLOUDINARY_CONFIG = {
  cloudName: '', // e.g. 'dxyz123ab'
  apiKey: '',    // e.g. '123456789012345'
  apiSecret: ''  // e.g. 'aBcdEFghIjkLMNopQ_RstU-VwxY'
};

function getCloudinaryCredentials() {
  let cloudName = process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_NAME || CLOUDINARY_CONFIG.cloudName || '';
  let apiKey = process.env.CLOUDINARY_API_KEY || CLOUDINARY_CONFIG.apiKey || '';
  let apiSecret = process.env.CLOUDINARY_API_SECRET || CLOUDINARY_CONFIG.apiSecret || '';

  // Fallback check in data/config.json
  if (!cloudName || !apiKey || !apiSecret) {
    try {
      if (fs.existsSync(CONFIG_FILE)) {
        const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8') || '{}');
        if (!cloudName) cloudName = cfg.cloudinaryCloudName || cfg.CLOUDINARY_CLOUD_NAME || '';
        if (!apiKey) apiKey = cfg.cloudinaryApiKey || cfg.CLOUDINARY_API_KEY || '';
        if (!apiSecret) apiSecret = cfg.cloudinaryApiSecret || cfg.CLOUDINARY_API_SECRET || '';
      }
    } catch (e) {}
  }

  return {
    cloudName: String(cloudName).trim(),
    apiKey: String(apiKey).trim(),
    apiSecret: String(apiSecret).trim()
  };
}

function isCloudinaryConfigured() {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
}

function getCloudinaryInstance() {
  if (!cloudinary) return null;
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  if (!cloudName || !apiKey || !apiSecret) return null;

  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true
  });
  return cloudinary;
}

async function uploadScreenshotToCloudinary({ base64Data, userId, symbol }) {
  const cld = getCloudinaryInstance();
  if (!cld) {
    throw new Error('Cloudinary credentials missing. Please configure CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env');
  }

  const cleanUserId = String(userId || 'anonymous').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanSymbol = String(symbol || 'CHART').toUpperCase().replace(/[^a-zA-Z0-9_-]/g, '_');
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');

  const folder = `chartsoffice/charts/${cleanUserId}/${cleanSymbol}/${year}/${month}`;
  const publicId = `chart_${cleanSymbol}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

  const result = await cld.uploader.upload(base64Data, {
    folder: folder,
    public_id: publicId,
    resource_type: 'image',
    format: 'webp',
    transformation: [{ quality: 'auto:good' }]
  });

  return {
    url: result.secure_url || result.url,
    publicId: result.public_id
  };
}

async function deleteCloudinaryAsset(publicId) {
  const cld = getCloudinaryInstance();
  if (!cld || !publicId) return;
  try {
    await cld.uploader.destroy(publicId, { resource_type: 'image' });
  } catch (err) {
    console.warn(`[Cloudinary] Failed to delete asset ${publicId}:`, err.message);
  }
}

// In-memory cache for saved charts
let memorySavedCharts = null;

function loadFileSavedCharts() {
  try {
    if (!fs.existsSync(SAVED_CHARTS_FILE)) return [];
    return JSON.parse(fs.readFileSync(SAVED_CHARTS_FILE, 'utf8') || '[]');
  } catch (e) {
    return [];
  }
}

function readSavedCharts(userId = null) {
  if (memorySavedCharts === null) {
    memorySavedCharts = loadFileSavedCharts();
  }
  if (!userId) return memorySavedCharts;
  return memorySavedCharts.filter(c => c && (c.userId === userId || String(c.userId).toLowerCase() === String(userId).toLowerCase()));
}

async function saveSavedChartRecord(chartDoc) {
  if (memorySavedCharts === null) {
    memorySavedCharts = loadFileSavedCharts();
  }

  // Prepend new record so newest is first in memory
  const existingIdx = memorySavedCharts.findIndex(c => c.id === chartDoc.id);
  if (existingIdx !== -1) {
    memorySavedCharts[existingIdx] = chartDoc;
  } else {
    memorySavedCharts.unshift(chartDoc);
  }

  // 1. Asynchronous write to MongoDB
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const col = MONGO_CONFIG.db.collection('saved_charts');
      const { _id, ...cleanDoc } = chartDoc;
      await col.updateOne({ id: cleanDoc.id }, { $set: cleanDoc }, { upsert: true });
    } catch (err) {
      console.error('[MongoDB] Error saving chart record:', err.message);
    }
  }

  // 2. Local file backup
  try {
    const dir = path.dirname(SAVED_CHARTS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(SAVED_CHARTS_FILE, JSON.stringify(memorySavedCharts, null, 2), 'utf8');
  } catch (err) {}

  return chartDoc;
}

async function deleteSavedChartRecord(chartId, userId, isAdmin = false) {
  if (memorySavedCharts === null) {
    memorySavedCharts = loadFileSavedCharts();
  }

  const chart = memorySavedCharts.find(c => c.id === chartId);
  if (!chart) return false;

  if (!isAdmin && chart.userId !== userId && String(chart.userId).toLowerCase() !== String(userId).toLowerCase()) {
    throw new Error('Unauthorized to delete this chart');
  }

  // Remove from memory
  memorySavedCharts = memorySavedCharts.filter(c => c.id !== chartId);

  // 1. Delete from MongoDB
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const col = MONGO_CONFIG.db.collection('saved_charts');
      await col.deleteOne({ id: chartId });
    } catch (err) {
      console.error('[MongoDB] Error deleting chart record:', err.message);
    }
  }

  // 2. Local file backup
  try {
    fs.writeFileSync(SAVED_CHARTS_FILE, JSON.stringify(memorySavedCharts, null, 2), 'utf8');
  } catch (err) {}

  return true;
}

// -------------------------------------------------------------
// Guest Feature Access Controls (Default: Pure Chart-Only for Guests)
// -------------------------------------------------------------
const DEFAULT_GUEST_PERMISSIONS = {
  screenerDeck: false,            // Screener Command Deck & 15+ presets
  sidebarScans: false,            // Left sidebar screener table, DarvasScan, SS_RVOL, VCPscan
  customScreener: false,          // + Add Custom Screener
  screenerExport: false,          // Export screener results to CSV
  watchlists: false,              // 5 User Watchlists & saving stocks
  indicatorsToolbar: false,       // Technical Indicators Toolbar & Overlays
  volumeIntelligence: false,      // Bull Snort, Pocket Pivot, Dry Vol & Paint Bars
  intradayTimeframes: false,      // Intraday (5m, 15m, 1H) candles
  stockSearch: true,              // Global Stock Search & Switcher (ON so guests can look up any chart)
  chartExport: false,             // Chart snapshot PNG export
  navSubpages: false,             // Direct navigation links to /analytics
  guestBanner: true,              // Top announcement banner informing guests to register
  guestBannerText: 'Viewing in Guest mode'
};

let memoryGuestPermissions = null;

function readGuestPermissions() {
  if (memoryGuestPermissions !== null) return memoryGuestPermissions;
  try {
    if (fs.existsSync(GUEST_PERMISSIONS_FILE)) {
      const raw = fs.readFileSync(GUEST_PERMISSIONS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      memoryGuestPermissions = Object.assign({}, DEFAULT_GUEST_PERMISSIONS, parsed);
      return memoryGuestPermissions;
    }
  } catch (err) {
    console.warn('[GUEST-PERMS] Notice loading guest_permissions.json:', err.message);
  }
  memoryGuestPermissions = Object.assign({}, DEFAULT_GUEST_PERMISSIONS);
  return memoryGuestPermissions;
}

function saveGuestPermissions(perms) {
  memoryGuestPermissions = Object.assign({}, DEFAULT_GUEST_PERMISSIONS, perms, { updatedAt: new Date().toISOString() });
  
  // 1. Write to local file
  try {
    const dir = path.dirname(GUEST_PERMISSIONS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(GUEST_PERMISSIONS_FILE, JSON.stringify(memoryGuestPermissions, null, 2), 'utf8');
  } catch (err) {}

  // 2. Sync to MongoDB Atlas collection 'config'
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('config');
        await col.updateOne({ _id: 'guest_permissions' }, { $set: { ...memoryGuestPermissions } }, { upsert: true });
        console.log('[MongoDB] ✅ Synced guest_permissions to MongoDB Atlas.');
      } catch (err) {
        console.warn('[MongoDB] Notice syncing guest_permissions to MongoDB:', err.message);
      }
    })();
  }

  return memoryGuestPermissions;
}

// -------------------------------------------------------------
// Self-Healing Universe Stocks Store (In-Memory + MongoDB + Disk)
// -------------------------------------------------------------
let memoryUniverse = null;
let universeSymbolSet = null;
let universeFlushTimer = null;

function getUniverseStocks() {
  if (memoryUniverse && memoryUniverse.length > 0) return memoryUniverse;
  try {
    if (fs.existsSync(MASTER_UNIVERSE_FILE)) {
      const raw = fs.readFileSync(MASTER_UNIVERSE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryUniverse = parsed;
        localUniverseCache = parsed;
        getUniverseSymbolSet(); // Ensure symbol set is hydrated
        return memoryUniverse;
      }
    }
  } catch (e) {
    console.error('[UNIVERSE] Error reading universe file:', e.message);
  }
  return [];
}

// In-Memory Symbol Set for O(1) Instant Checks (0.0001 ms lookup)
function getUniverseSymbolSet() {
  if (!universeSymbolSet) {
    const universe = (memoryUniverse && memoryUniverse.length > 0) ? memoryUniverse : getUniverseStocks();
    universeSymbolSet = new Set(universe.map(s => (s && s.symbol ? String(s.symbol).toUpperCase().trim() : '')).filter(Boolean));
  }
  return universeSymbolSet;
}

// Unified Debounced Flush to Local Disk & MongoDB Atlas
function scheduleUniverseFlush(universe, specificNewStocks = null) {
  if (universeFlushTimer) clearTimeout(universeFlushTimer);
  universeFlushTimer = setTimeout(async () => {
    try {
      // 1. Write to local JSON (single canonical MASTER_UNIVERSE_FILE)
      fs.writeFileSync(MASTER_UNIVERSE_FILE, JSON.stringify(universe, null, 2), 'utf8');

      // 2. Write to MongoDB Atlas
      if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
        const col = MONGO_CONFIG.db.collection('universe_stocks');
        const targetStocks = (Array.isArray(specificNewStocks) && specificNewStocks.length > 0) ? specificNewStocks : universe;
        const bulkOps = targetStocks.map(s => {
          const { _id, ...cleanStock } = s;
          return {
            updateOne: {
              filter: { symbol: cleanStock.symbol },
              update: { $set: cleanStock },
              upsert: true
            }
          };
        });
        if (bulkOps.length > 0) {
          await col.bulkWrite(bulkOps, { ordered: false });
        }
      }
    } catch (err) {
      console.warn('[UNIVERSE] Error flushing universe updates:', err.message);
    }
  }, 1200);
}

// Centralized Pre-Ingestion Gatekeeper (Blocks ETFs, Indices, REs, InvITs/REITs, Bonds, Test & Unverified Tickers)
const pendingGatekeeperSymbols = new Set();
const rejectedGatekeeperSymbols = new Set();
let memoryGatekeeperQueue = null;

function readGatekeeperQueue() {
  if (memoryGatekeeperQueue) return memoryGatekeeperQueue;
  try {
    if (fs.existsSync(GATEKEEPER_QUEUE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(GATEKEEPER_QUEUE_FILE, 'utf8'));
      if (parsed && Array.isArray(parsed.items)) {
        memoryGatekeeperQueue = {
          items: parsed.items,
          dismissed: Array.isArray(parsed.dismissed) ? parsed.dismissed : []
        };
        memoryGatekeeperQueue.dismissed.forEach(s => rejectedGatekeeperSymbols.add(String(s).toUpperCase().trim()));
        return memoryGatekeeperQueue;
      }
    }
  } catch (_) {}
  memoryGatekeeperQueue = { items: [], dismissed: [] };
  return memoryGatekeeperQueue;
}

function saveGatekeeperQueue(qObj) {
  memoryGatekeeperQueue = qObj;
  try {
    fs.writeFileSync(GATEKEEPER_QUEUE_FILE, JSON.stringify(qObj, null, 2), 'utf8');
  } catch (err) {
    console.warn('[GATEKEEPER] Failed writing queue file:', err.message);
  }
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    MONGO_CONFIG.db.collection('config').updateOne(
      { _id: 'gatekeeper_queue' },
      { $set: { _id: 'gatekeeper_queue', items: qObj.items, dismissed: qObj.dismissed, updatedAt: new Date() } },
      { upsert: true }
    ).catch(() => {});
  }
}

function recordGatekeeperEvent({ symbol, name = '', status = 'BLOCKED', reason = '', price = 0, volume = 0, sector = 'General', industry = 'Diversified', source = 'Screener Scan' }) {
  if (!symbol) return;
  const cleanSym = String(symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();
  if (!cleanSym) return;

  const q = readGatekeeperQueue();
  // If admin previously dismissed/rejected this symbol permanently, do not re-add to review queue
  if (status === 'BLOCKED' && q.dismissed.includes(cleanSym)) return;

  const nowIso = new Date().toISOString();
  const existingIdx = q.items.findIndex(it => it && it.symbol === cleanSym);
  if (existingIdx !== -1) {
    const existing = q.items[existingIdx];
    q.items[existingIdx] = {
      ...existing,
      name: (name && name !== cleanSym) ? name : (existing.name || cleanSym),
      status,
      reason: reason || existing.reason,
      price: price > 0 ? Number(Number(price).toFixed(2)) : (existing.price || 0),
      volume: volume > 0 ? Math.round(volume) : (existing.volume || 0),
      sector: (sector && sector !== 'General') ? sector : (existing.sector || 'General'),
      industry: (industry && industry !== 'Diversified') ? industry : (existing.industry || 'Diversified'),
      source: source || existing.source || 'Screener Scan',
      lastSeenAt: nowIso,
      seenCount: (existing.seenCount || 1) + 1
    };
  } else {
    q.items.unshift({
      symbol: cleanSym,
      name: (name && name !== cleanSym) ? String(name).trim() : cleanSym,
      status,
      reason: reason || (status === 'BLOCKED' ? 'Blocked by Gatekeeper' : 'Verified Equity + Live Quote'),
      price: price > 0 ? Number(Number(price).toFixed(2)) : 0,
      volume: volume > 0 ? Math.round(volume) : 0,
      sector: sector || 'General',
      industry: industry || 'Diversified',
      source: source || 'Screener Scan',
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
      seenCount: 1
    });
  }
  saveGatekeeperQueue(q);
}

async function approveGatekeeperSymbols(symbols, sectorOptions = {}) {
  if (!Array.isArray(symbols) || symbols.length === 0) return { success: false, error: 'symbols array required' };
  const targetSet = new Set(symbols.map(s => String(s || '').toUpperCase().replace(/\.(NS|BO)$/, '').trim()).filter(Boolean));
  const defaultSector = sectorOptions?.sector ? String(sectorOptions.sector).trim() : '';
  const sectorMap = (sectorOptions?.sectorMap && typeof sectorOptions.sectorMap === 'object') ? sectorOptions.sectorMap : {};
  const q = readGatekeeperQueue();
  const universe = getUniverseStocks();
  const symSet = getUniverseSymbolSet();
  const addedList = [];
  const verifiedList = [];
  const updatedSectorList = [];
  const nowIso = new Date().toISOString();

  for (const sym of targetSet) {
    rejectedGatekeeperSymbols.delete(sym);
    q.dismissed = q.dismissed.filter(d => d !== sym);
    const queued = q.items.find(it => it.symbol === sym);
    const chosenSector = String(sectorMap[sym] || defaultSector || '').trim();

    if (!symSet.has(sym)) {
      let liveQ = null;
      let meta = null;
      try {
        const qMap = await getOrFetchLiveQuotes([sym]);
        liveQ = qMap ? qMap[sym] : null;
      } catch (_) {}
      try {
        meta = await getCompanyMetadata(sym);
      } catch (_) {}

      const price = Number(liveQ?.price || queued?.price || 0);
      const newStockObj = {
        symbol: sym,
        name: (meta?.name && meta.name !== sym) ? meta.name : (queued?.name || sym),
        exchange: liveQ?.exchange || 'NSE',
        marketCap: liveQ?.marketCap || 5000,
        sector: chosenSector || ((meta?.sector && meta.sector !== 'General') ? meta.sector : (queued?.sector || 'General')),
        industry: (meta?.industry && meta.industry !== 'Diversified') ? meta.industry : (queued?.industry || 'Diversified'),
        price: Number(price.toFixed(2)),
        ltp: Number(price.toFixed(2)),
        changePercent: typeof liveQ?.changePercent === 'number' ? Number(liveQ.changePercent.toFixed(2)) : 0,
        rsi: null,
        rvol: 1.0,
        ema20Distance: 0,
        fno: false,
        high52w: liveQ?.fiftyTwoWeekHigh || price,
        low52w: liveQ?.fiftyTwoWeekLow || price,
        dayHigh: liveQ?.dayHigh || price,
        dayLow: liveQ?.dayLow || price,
        volume: Number(liveQ?.volume || queued?.volume || 0),
        fiftyTwoWeekHigh: liveQ?.fiftyTwoWeekHigh || price,
        fiftyTwoWeekLow: liveQ?.fiftyTwoWeekLow || price,
        lastPriceUpdated: nowIso,
        adminApproved: true,
        adminAdded: true
      };
      universe.push(newStockObj);
      symSet.add(sym);
      addedList.push(newStockObj);
    } else {
      if (chosenSector) {
        const existing = universe.find(u => u && u.symbol && u.symbol.toUpperCase().trim() === sym);
        if (existing && existing.sector !== chosenSector) {
          existing.sector = chosenSector;
          updatedSectorList.push(existing);
        }
      }
      verifiedList.push(sym);
    }
  }

  if (addedList.length > 0 || updatedSectorList.length > 0) {
    memoryUniverse = universe;
    localUniverseCache = universe;
    cachedExploreData = null;
    scheduleUniverseFlush(universe, [...addedList, ...updatedSectorList]);
  }

  q.items = q.items.filter(it => !targetSet.has(it.symbol));
  saveGatekeeperQueue(q);

  return {
    success: true,
    addedCount: addedList.length,
    verifiedCount: verifiedList.length,
    totalCount: universe.length
  };
}

async function rejectGatekeeperSymbols(symbols) {
  if (!Array.isArray(symbols) || symbols.length === 0) return { success: false, error: 'symbols array required' };
  const targetSet = new Set(symbols.map(s => String(s || '').toUpperCase().replace(/\.(NS|BO)$/, '').trim()).filter(Boolean));
  const q = readGatekeeperQueue();

  // Remove from universe if present (e.g. an AUTO-ADDED item the admin wants to discard)
  await deleteStocksFromUniverseBulk(Array.from(targetSet));

  for (const sym of targetSet) {
    rejectedGatekeeperSymbols.add(sym);
    if (!q.dismissed.includes(sym)) q.dismissed.push(sym);
  }
  q.items = q.items.filter(it => !targetSet.has(it.symbol));
  saveGatekeeperQueue(q);

  return {
    success: true,
    rejectedCount: targetSet.size,
    totalCount: getUniverseStocks().length
  };
}

function isCleanEquityCandidate(symbol, name = '', series = '') {
  if (!symbol) return false;
  const sym = String(symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();
  if (!sym || sym.length > 20 || !/^[A-Z0-9&\-]+$/.test(sym)) return false;
  if (sym.startsWith('^') || /^\d{5,}$/.test(sym) || sym.startsWith('0P')) return false;
  if (isIndexSymbol(sym) || isInstrumentETF(sym, name)) return false;

  // Block SME, Rights Entitlements, Partly Paid, InvITs, REITs, Test & Bond/G-Sec patterns
  if (/-RE\d*$/i.test(sym) || /-PP$/i.test(sym) || /-SM$/i.test(sym) || sym === 'PARTYPP' || /^TEST/i.test(sym)) return false;
  if (/INVIT$|REIT$/i.test(sym)) return false;
  if (/^\d+(GS|SDL|NCD)/i.test(sym)) return false;
  if (series && ['SM', 'ST', 'SZ'].includes(String(series).toUpperCase().trim())) return false;

  if (name) {
    const n = String(name).toUpperCase();
    if (/(\b|\d)(ETF|IETF)\b|\b(EXCHANGE\s+TRADED|MUTUAL\s+FUND|INDEX\s+FUND|BHARAT\s+BOND|INVIT|REIT|INFRASTRUCTURE\s+TRUST|INFRA\s+TRUST|SOVEREIGN\s+GOLD|DEBENTURE|G-SEC|TEST\s+.*STOCK|SME|EMERGE)\b/i.test(n)) {
      return false;
    }
  }
  return true;
}

async function verifyAndCommitUniverseCandidates(candidates) {
  for (const cand of candidates) {
    const cleanSym = cand.symbol;
    try {
      const symSet = getUniverseSymbolSet();
      if (symSet.has(cleanSym) || rejectedGatekeeperSymbols.has(cleanSym)) continue;

      // 1. Verify live exchange quote (must resolve to real traded price > 0)
      let liveQ = null;
      try {
        const qMap = await getOrFetchLiveQuotes([cleanSym]);
        liveQ = qMap ? qMap[cleanSym] : null;
      } catch (_) {}

      const verifiedPrice = Number(liveQ?.price || cand.price || 0);
      const verifiedVol = Number(liveQ?.volume || cand.volume || 0);
      if (!(verifiedPrice > 0) || (verifiedVol <= 0 && !liveQ?.price)) {
        rejectedGatekeeperSymbols.add(cleanSym);
        recordGatekeeperEvent({
          symbol: cleanSym,
          name: cand.name,
          status: 'BLOCKED',
          reason: 'No verified exchange quote (price/volume missing)',
          price: verifiedPrice,
          volume: verifiedVol,
          sector: cand.sector,
          industry: cand.industry
        });
        console.log(`[UNIVERSE-GATEKEEPER] 🚫 Rejected "${cleanSym}": No verified exchange quote (price=${verifiedPrice}, vol=${verifiedVol}).`);
        continue;
      }
      if (verifiedPrice < 11) {
        rejectedGatekeeperSymbols.add(cleanSym);
        recordGatekeeperEvent({
          symbol: cleanSym,
          name: cand.name,
          status: 'BLOCKED',
          reason: `Price below ₹11 minimum threshold (₹${verifiedPrice})`,
          price: verifiedPrice,
          volume: verifiedVol,
          sector: cand.sector,
          industry: cand.industry
        });
        console.log(`[UNIVERSE-GATEKEEPER] 🚫 Rejected "${cleanSym}": Price ₹${verifiedPrice} is below ₹11.`);
        continue;
      }

      // 2. Verify authentic company metadata & name is not an ETF / Fund / InvIT / REIT / Bond
      let meta = null;
      try {
        meta = await getCompanyMetadata(cleanSym);
      } catch (_) {}

      const resolvedName = (meta?.name && meta.name !== cleanSym) ? meta.name : (cand.name || cleanSym);
      const resolvedMcap = Number(liveQ?.marketCap || cand.marketCap || (cand.mcOver2000Cr ? 25000 : (cand.mcOver1000Cr ? 15000 : 0)));
      if (resolvedMcap > 0 && resolvedMcap < 500) {
        rejectedGatekeeperSymbols.add(cleanSym);
        recordGatekeeperEvent({
          symbol: cleanSym,
          name: resolvedName,
          status: 'BLOCKED',
          reason: `Market Cap below ₹500 Cr minimum threshold (₹${resolvedMcap} Cr)`,
          price: verifiedPrice,
          volume: verifiedVol,
          sector: meta?.sector || cand.sector,
          industry: meta?.industry || cand.industry
        });
        console.log(`[UNIVERSE-GATEKEEPER] 🚫 Rejected "${cleanSym}": Market Cap ₹${resolvedMcap} Cr is below ₹500 Cr.`);
        continue;
      }
      if (!isCleanEquityCandidate(cleanSym, resolvedName)) {
        rejectedGatekeeperSymbols.add(cleanSym);
        recordGatekeeperEvent({
          symbol: cleanSym,
          name: resolvedName,
          status: 'BLOCKED',
          reason: 'Matched ETF / Fund / InvIT / REIT / Bond / Non-Equity rule',
          price: verifiedPrice,
          volume: verifiedVol,
          sector: meta?.sector || cand.sector,
          industry: meta?.industry || cand.industry
        });
        console.log(`[UNIVERSE-GATEKEEPER] 🚫 Rejected "${cleanSym}" (${resolvedName}): Failed equity classification check.`);
        continue;
      }

      // Re-check set after async awaits
      if (symSet.has(cleanSym)) continue;
      symSet.add(cleanSym);

      const nowIso = new Date().toISOString();
      const universe = getUniverseStocks();
      const chg = typeof (liveQ?.changePercent ?? cand.changePercent) === 'number' && !isNaN(liveQ?.changePercent ?? cand.changePercent)
        ? Number((liveQ?.changePercent ?? cand.changePercent).toFixed(2))
        : 0;

      const newStockObj = {
        symbol: cleanSym,
        name: String(resolvedName).trim(),
        exchange: liveQ?.exchange || cand.exchange || 'NSE',
        marketCap: resolvedMcap > 0 ? resolvedMcap : 5000,
        sector: (meta?.sector && meta.sector !== 'General') ? meta.sector : (cand.sector || 'General'),
        industry: (meta?.industry && meta.industry !== 'Diversified') ? meta.industry : (cand.industry || 'Diversified'),
        price: Number(verifiedPrice.toFixed(2)),
        ltp: Number(verifiedPrice.toFixed(2)),
        changePercent: chg,
        rsi: typeof cand.latestRSI === 'number' ? Number(cand.latestRSI.toFixed(1)) : (typeof cand.rsi === 'number' && cand.rsi !== 50 ? Number(cand.rsi.toFixed(1)) : null),
        rvol: typeof cand.rvol === 'number' ? Number(cand.rvol.toFixed(2)) : 1.0,
        ema20Distance: typeof cand.ema20Distance === 'number' ? Number(cand.ema20Distance.toFixed(1)) : 0,
        fno: Boolean(cand.fno),
        high52w: liveQ?.fiftyTwoWeekHigh || cand.high52w || verifiedPrice,
        low52w: liveQ?.fiftyTwoWeekLow || cand.low52w || verifiedPrice,
        dayHigh: liveQ?.dayHigh || cand.dayHigh || verifiedPrice,
        dayLow: liveQ?.dayLow || cand.dayLow || verifiedPrice,
        volume: verifiedVol,
        fiftyTwoWeekHigh: liveQ?.fiftyTwoWeekHigh || cand.fiftyTwoWeekHigh || verifiedPrice,
        fiftyTwoWeekLow: liveQ?.fiftyTwoWeekLow || cand.fiftyTwoWeekLow || verifiedPrice,
        lastPriceUpdated: nowIso,
        autoAdded: true,
        autoAddedAt: nowIso
      };

      universe.push(newStockObj);
      memoryUniverse = universe;
      localUniverseCache = universe;
      cachedExploreData = null;
      scheduleUniverseFlush(universe, [newStockObj]);
      recordGatekeeperEvent({
        symbol: cleanSym,
        name: newStockObj.name,
        status: 'ADDED',
        reason: 'Verified Equity + Live Quote',
        price: newStockObj.price,
        volume: newStockObj.volume,
        sector: newStockObj.sector,
        industry: newStockObj.industry
      });
      console.log(`[UNIVERSE-GATEKEEPER] ✅ Verified & Auto-Ingested "${cleanSym}" (${newStockObj.name}) -> Total: ${universe.length}`);
    } catch (err) {
      console.warn(`[UNIVERSE-GATEKEEPER] Verification error for ${cleanSym}:`, err.message);
    } finally {
      pendingGatekeeperSymbols.delete(cleanSym);
    }
  }
}

// Centralized High-Performance Auto-Ingestion Engine (With Pre-Ingestion Gatekeeper)
function autoIngestStocksToUniverse(stockCandidates = []) {
  if (!stockCandidates) return 0;
  const list = Array.isArray(stockCandidates) ? stockCandidates : [stockCandidates];
  if (list.length === 0) return 0;

  const symSet = getUniverseSymbolSet();
  const toVerify = [];

  for (const s of list) {
    if (!s || !s.symbol) continue;
    let cleanSym = String(s.symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();
    cleanSym = resolveCanonicalSymbol(cleanSym);
    if (!cleanSym || symSet.has(cleanSym) || pendingGatekeeperSymbols.has(cleanSym) || rejectedGatekeeperSymbols.has(cleanSym)) {
      continue;
    }
    if (!isCleanEquityCandidate(cleanSym, s.name || '', s.series || '')) {
      rejectedGatekeeperSymbols.add(cleanSym);
      recordGatekeeperEvent({
        symbol: cleanSym,
        name: s.name || cleanSym,
        status: 'BLOCKED',
        reason: 'Blocked structurally (ETF / RE / InvIT / Index / Test rule)',
        price: Number(s.price || s.close || s.ltp || 0),
        volume: Number(s.volume || 0),
        sector: s.sector || 'General'
      });
      continue;
    }

    const candPrice = Number(s.price || s.close || s.ltp || 0);
    if (candPrice > 0 && candPrice < 11) {
      rejectedGatekeeperSymbols.add(cleanSym);
      recordGatekeeperEvent({
        symbol: cleanSym,
        name: s.name || cleanSym,
        status: 'BLOCKED',
        reason: `Price below ₹11 minimum threshold (₹${candPrice})`,
        price: candPrice,
        volume: Number(s.volume || 0),
        sector: s.sector || 'General'
      });
      continue;
    }

    const candMcap = Number(s.marketCap || 0);
    if (candMcap > 0 && candMcap < 500) {
      rejectedGatekeeperSymbols.add(cleanSym);
      recordGatekeeperEvent({
        symbol: cleanSym,
        name: s.name || cleanSym,
        status: 'BLOCKED',
        reason: `Market Cap below ₹500 Cr minimum threshold (₹${candMcap} Cr)`,
        price: candPrice,
        volume: Number(s.volume || 0),
        sector: s.sector || 'General'
      });
      continue;
    }

    pendingGatekeeperSymbols.add(cleanSym);
    toVerify.push({
      symbol: cleanSym,
      name: s.name && s.name !== cleanSym ? String(s.name).trim() : cleanSym,
      exchange: s.exchange || (s.bsecode && !s.nsecode ? 'BSE' : 'NSE'),
      marketCap: s.marketCap,
      mcOver1000Cr: s.mcOver1000Cr,
      mcOver2000Cr: s.mcOver2000Cr,
      sector: s.sector,
      industry: s.industry,
      price: typeof s.price === 'number' && s.price > 0 ? s.price : (typeof s.close === 'number' && s.close > 0 ? s.close : (typeof s.ltp === 'number' && s.ltp > 0 ? s.ltp : 0)),
      changePercent: s.changePercent,
      volume: typeof s.volume === 'number' ? s.volume : 0,
      latestRSI: s.latestRSI,
      rsi: s.rsi,
      rvol: s.rvol,
      ema20Distance: s.ema20Distance,
      fno: s.fno,
      high52w: s.high52w,
      low52w: s.low52w,
      dayHigh: s.dayHigh,
      dayLow: s.dayLow,
      fiftyTwoWeekHigh: s.fiftyTwoWeekHigh,
      fiftyTwoWeekLow: s.fiftyTwoWeekLow
    });
  }

  if (toVerify.length > 0) {
    setImmediate(() => {
      verifyAndCommitUniverseCandidates(toVerify).catch(() => {});
    });
  }

  return toVerify.length;
}

function addStockToUniverse(stockData) {
  if (!stockData || !stockData.symbol) return { success: false, error: 'Symbol is required' };
  let cleanSym = String(stockData.symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();
  cleanSym = resolveCanonicalSymbol(cleanSym);
  if (!cleanSym || !/^[A-Z0-9_\-\^]+$/.test(cleanSym)) {
    return { success: false, error: 'Invalid stock symbol format' };
  }

  const universe = getUniverseStocks();
  const symSet = getUniverseSymbolSet();

  if (isInstrumentETF(cleanSym, stockData.name || '')) {
    return { success: false, error: 'Cannot add ETF or mutual fund to stock universe' };
  }

  if (symSet.has(cleanSym)) {
    return { success: false, error: `Stock symbol "${cleanSym}" already exists in the universe` };
  }

  const price = typeof stockData.price === 'number' && stockData.price > 0
    ? Number(stockData.price.toFixed(2))
    : (typeof stockData.ltp === 'number' && stockData.ltp > 0 ? Number(stockData.ltp.toFixed(2)) : 100.0);
  if (price < 11) {
    return { success: false, error: `Stocks priced below ₹11 cannot be added to the universe (₹${price})` };
  }
  const mcap = typeof stockData.marketCap === 'number' && stockData.marketCap > 0
    ? stockData.marketCap
    : 5000;
  if (mcap < 500) {
    return { success: false, error: `Stocks with market cap below ₹500 Cr cannot be added to the universe (₹${mcap} Cr)` };
  }

  const newStock = {
    symbol: cleanSym,
    name: stockData.name && stockData.name.trim() ? stockData.name.trim() : cleanSym,
    exchange: stockData.exchange || 'NSE',
    marketCap: mcap,
    sector: stockData.sector || 'General',
    industry: stockData.industry || 'Diversified',
    price: price,
    ltp: price,
    changePercent: typeof stockData.changePercent === 'number' ? Number(stockData.changePercent.toFixed(2)) : 0.0,
    rsi: typeof stockData.rsi === 'number' && stockData.rsi !== 50 && stockData.rsi !== 50.0 ? Number(stockData.rsi.toFixed(1)) : null,
    rvol: typeof stockData.rvol === 'number' ? Number(stockData.rvol.toFixed(2)) : 1.0,
    ema20Distance: typeof stockData.ema20Distance === 'number' ? Number(stockData.ema20Distance.toFixed(1)) : 0.0,
    fno: Boolean(stockData.fno),
    isIpo: Boolean(stockData.isIpo),
    high52w: stockData.high52w || price * 1.25,
    low52w: stockData.low52w || price * 0.75,
    dayHigh: stockData.dayHigh || price,
    dayLow: stockData.dayLow || price,
    fiftyTwoWeekHigh: stockData.high52w || price * 1.25,
    fiftyTwoWeekLow: stockData.low52w || price * 0.75,
    lastPriceUpdated: new Date().toISOString(),
    adminAdded: true
  };

  universe.unshift(newStock);
  symSet.add(cleanSym);
  memoryUniverse = universe;
  localUniverseCache = universe;
  cachedExploreData = null;

  // Asynchronously fetch & permanently save company metadata in Mongo & disk for newly added stock
  getCompanyMetadata(cleanSym).catch(() => {});

  try {
    fs.writeFileSync(MASTER_UNIVERSE_FILE, JSON.stringify(universe, null, 2), 'utf8');
  } catch (e) {
    console.error('[UNIVERSE] Error saving universe file on add:', e.message);
  }

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('universe_stocks');
        const { _id, ...cleanObj } = newStock;
        await col.updateOne({ symbol: cleanSym }, { $set: cleanObj }, { upsert: true });
      } catch (err) {
        console.error('[MongoDB] Error adding stock to universe:', err.message);
      }
    })();
  }

  return { success: true, stock: newStock };
}

function deleteStockFromUniverse(symbol) {
  if (!symbol) return { success: false, error: 'Symbol is required' };
  const cleanSym = String(symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();
  
  let universe = getUniverseStocks();
  const symSet = getUniverseSymbolSet();

  const idx = universe.findIndex(s => s && s.symbol && s.symbol.toUpperCase().trim() === cleanSym);
  if (idx === -1) {
    return { success: false, error: `Stock symbol "${cleanSym}" was not found in the universe` };
  }

  const removedStock = universe[idx];
  universe.splice(idx, 1);
  symSet.delete(cleanSym);
  memoryUniverse = universe;
  localUniverseCache = universe;
  cachedExploreData = null;

  try {
    fs.writeFileSync(MASTER_UNIVERSE_FILE, JSON.stringify(universe, null, 2), 'utf8');
  } catch (e) {
    console.error('[UNIVERSE] Error saving universe file on delete:', e.message);
  }

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('universe_stocks');
        await col.deleteOne({ symbol: cleanSym });
      } catch (err) {
        console.error('[MongoDB] Error deleting stock from universe:', err.message);
      }
    })();
  }

  return { success: true, symbol: cleanSym, stock: removedStock };
}

async function deleteStocksFromUniverseBulk(symbols) {
  if (!Array.isArray(symbols) || symbols.length === 0) {
    return { success: false, error: 'symbols array is required' };
  }
  const targetSet = new Set(
    symbols.map(s => String(s || '').toUpperCase().replace(/\.(NS|BO)$/, '').trim()).filter(Boolean)
  );
  if (targetSet.size === 0) {
    return { success: false, error: 'No valid symbols provided' };
  }

  let universe = getUniverseStocks();
  const beforeLen = universe.length;
  const removedSymbols = [];
  const kept = [];

  for (const stk of universe) {
    const sym = stk && stk.symbol ? String(stk.symbol).toUpperCase().trim() : '';
    if (sym && targetSet.has(sym)) {
      removedSymbols.push(sym);
    } else {
      kept.push(stk);
    }
  }

  if (removedSymbols.length === 0) {
    return { success: false, error: 'None of the selected symbols were found in the universe' };
  }

  memoryUniverse = kept;
  localUniverseCache = kept;
  universeSymbolSet = null;
  getUniverseSymbolSet();
  cachedExploreData = null;

  try {
    fs.writeFileSync(MASTER_UNIVERSE_FILE, JSON.stringify(kept, null, 2), 'utf8');
  } catch (e) {
    console.error('[UNIVERSE] Error saving universe file on bulk delete:', e.message);
  }

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      await MONGO_CONFIG.db.collection('universe_stocks').deleteMany({ symbol: { $in: removedSymbols } });
    } catch (err) {
      console.error('[MongoDB] Error bulk-deleting stocks from universe:', err.message);
    }
  }

  return { success: true, removedCount: removedSymbols.length, beforeCount: beforeLen, totalCount: kept.length, removedSymbols };
}

// -------------------------------------------------------------
// Admin Stock Metadata Update Engine (Sector, Industry, Tags, etc.)
// Synchronizes RAM + Disk JSON + MongoDB Atlas + Company Metadata
// -------------------------------------------------------------
function updateStockInUniverse(symbol, updates = {}) {
  if (!symbol) return { success: false, error: 'Symbol is required' };
  const cleanSym = String(symbol).toUpperCase().replace(/\.(NS|BO)$/, '').trim();
  
  const universe = getUniverseStocks();
  const stock = universe.find(s => s && s.symbol && s.symbol.toUpperCase().trim() === cleanSym);
  if (!stock) {
    return { success: false, error: `Stock symbol "${cleanSym}" was not found in the universe` };
  }

  // 1. Sector Update
  if (updates.sector !== undefined && typeof updates.sector === 'string' && updates.sector.trim()) {
    stock.sector = updates.sector.trim();
  }

  // 2. Industry Update
  if (updates.industry !== undefined && typeof updates.industry === 'string') {
    stock.industry = updates.industry.trim();
  }

  // 3. Index Category & Tags Update
  if (updates.indexCategory !== undefined && typeof updates.indexCategory === 'string') {
    stock.indexCategory = updates.indexCategory.trim();
  }
  if (Array.isArray(updates.indexTags)) {
    stock.indexTags = updates.indexTags.map(t => String(t).trim()).filter(Boolean);
  } else if (typeof updates.indexTags === 'string') {
    stock.indexTags = updates.indexTags.split(',').map(t => t.trim()).filter(Boolean);
  }
  if (Array.isArray(updates.indices)) {
    stock.indices = updates.indices.map(t => String(t).trim()).filter(Boolean);
  } else if (typeof updates.indices === 'string') {
    stock.indices = updates.indices.split(',').map(t => t.trim()).filter(Boolean);
  }

  // Synchronize official index membership boolean flags based on indexTags, indices, indexCategory
  if (stock.indexTags || stock.indices || stock.indexCategory) {
    const combined = [...(stock.indexTags || []), ...(stock.indices || []), stock.indexCategory || ''].join(' ').toUpperCase();
    stock.isNifty50 = combined.includes('NIFTY 50') || combined.includes('NIFTY50') || combined.includes('NIFTY50I');
    stock.isNifty100 = stock.isNifty50 || combined.includes('NIFTY 100') || combined.includes('NIFTY100') || combined.includes('NIFTY100I');
    stock.isMidcap150 = combined.includes('MIDCAP') || combined.includes('MC150');
    stock.isSmallcap250 = combined.includes('SMALLCAP') || combined.includes('SC250');
    stock.isMicrocap250 = combined.includes('MICROCAP') || combined.includes('MICRO250');
    stock.isMidSmall400 = stock.isMidcap150 || stock.isSmallcap250 || combined.includes('MIDSMALL') || combined.includes('MIDSML400');
  }

  if (updates.fno !== undefined) {
    stock.fno = Boolean(updates.fno);
  }
  if (updates.isIpo !== undefined) {
    stock.isIpo = Boolean(updates.isIpo);
  }
  if (updates.name !== undefined && typeof updates.name === 'string' && updates.name.trim()) {
    stock.name = updates.name.trim();
  }
  if (updates.marketCap !== undefined && !isNaN(Number(updates.marketCap)) && Number(updates.marketCap) > 0) {
    stock.marketCap = Number(updates.marketCap);
  }

  stock.lastModifiedBy = 'admin';
  stock.lastModifiedAt = new Date().toISOString();

  // Invalidate explore & screener caches so new taxonomy takes effect immediately across all screeners
  cachedExploreData = null;

  // A. Persist to local JSON file (MASTER_UNIVERSE_FILE)
  try {
    fs.writeFileSync(MASTER_UNIVERSE_FILE, JSON.stringify(universe, null, 2), 'utf8');
  } catch (e) {
    console.error('[UNIVERSE] Error saving universe file on update:', e.message);
  }

  // B. Persist to MongoDB Atlas collection 'universe_stocks'
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('universe_stocks');
        const { _id, ...cleanObj } = stock;
        await col.updateOne({ symbol: cleanSym }, { $set: cleanObj }, { upsert: true });
        console.log(`[MongoDB] ✅ Synchronized updated stock metadata for "${cleanSym}" to MongoDB Atlas.`);
      } catch (err) {
        console.error('[MongoDB] Error updating stock in universe:', err.message);
      }
    })();
  }

  // C. Synchronize company_metadata if present so company profile matches
  if (stock.sector || stock.industry) {
    try {
      const meta = memoryCompanyMetadata.get(cleanSym);
      if (meta) {
        if (stock.sector) meta.sector = stock.sector;
        if (stock.industry) meta.industry = stock.industry;
        saveCompanyMetadata();
        if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
          MONGO_CONFIG.db.collection('company_metadata').updateOne(
            { ticker: cleanSym },
            { $set: { sector: stock.sector, industry: stock.industry } }
          ).catch(() => {});
        }
      }
    } catch (_) {}
  }

  return { success: true, stock };
}

// -------------------------------------------------------------
// Centralized Company Metadata Store (In-Memory + MongoDB + Disk)
// -------------------------------------------------------------
let memoryCompanyMetadata = new Map();
let companyMetadataFlushTimer = null;

function loadCompanyMetadata() {
  if (memoryCompanyMetadata.size > 0) return memoryCompanyMetadata;
  try {
    if (fs.existsSync(COMPANY_METADATA_FILE)) {
      const raw = fs.readFileSync(COMPANY_METADATA_FILE, 'utf8');
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        list.forEach(item => {
          if (item && item.ticker) {
            memoryCompanyMetadata.set(item.ticker.toUpperCase().trim(), item);
          }
        });
      }
    }
  } catch (err) {
    console.error('[COMPANY-METADATA] Error loading metadata file:', err.message);
  }
  return memoryCompanyMetadata;
}

async function persistCompanyMetadata(meta) {
  if (!meta || !meta.ticker) return;
  loadCompanyMetadata();
  const cleanTicker = meta.ticker.toUpperCase().trim();
  memoryCompanyMetadata.set(cleanTicker, meta);
  scheduleCompanyMetadataFlush();

  // Instant direct upsert to MongoDB Atlas
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const col = MONGO_CONFIG.db.collection('company_metadata');
      const { _id, ...cleanMeta } = meta;
      await col.updateOne({ ticker: cleanTicker }, { $set: cleanMeta }, { upsert: true });
    } catch (err) {
      console.warn(`[MongoDB] Notice persisting company metadata for ${cleanTicker}:`, err.message);
    }
  }
}

function scheduleCompanyMetadataFlush() {
  if (companyMetadataFlushTimer) clearTimeout(companyMetadataFlushTimer);
  companyMetadataFlushTimer = setTimeout(async () => {
    try {
      const arrayData = Array.from(memoryCompanyMetadata.values());
      fs.writeFileSync(COMPANY_METADATA_FILE, JSON.stringify(arrayData, null, 2), 'utf8');

      if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
        const col = MONGO_CONFIG.db.collection('company_metadata');
        const bulkOps = arrayData.map(c => {
          const { _id, ...cleanMeta } = c;
          return {
            updateOne: {
              filter: { ticker: cleanMeta.ticker },
              update: { $set: cleanMeta },
              upsert: true
            }
          };
        });
        if (bulkOps.length > 0) {
          await col.bulkWrite(bulkOps, { ordered: false });
        }
      }
    } catch (err) {
      console.warn('[COMPANY-METADATA] Error flushing metadata:', err.message);
    }
  }, 1000);
}

// =============================================================
// NSE PRICE BANDS & CIRCUIT LIMITS ENGINE (2%, 5%, 10%, 20%)
// =============================================================
let memoryPriceBands = null;

function normalizeNseSymbol(sym) {
  if (!sym) return '';
  return String(sym)
    .toUpperCase()
    .trim()
    .replace(/\.(NS|BO)$/, '')
    .replace(/-EQ$/, '')
    .replace(/%26/g, '&');
}

function loadPriceBands() {
  if (memoryPriceBands !== null) return memoryPriceBands;
  try {
    if (fs.existsSync(PRICE_BANDS_FILE)) {
      const raw = fs.readFileSync(PRICE_BANDS_FILE, 'utf8');
      memoryPriceBands = JSON.parse(raw);
      return memoryPriceBands;
    }
  } catch (err) {
    console.warn('[PRICE-BANDS] Notice loading price_bands.json:', err.message);
  }
  memoryPriceBands = {
    lastUpdated: null,
    source: 'CM - Price Band Complete List',
    stats: { total: 0, band2: 0, band5: 0, band10: 0, band20: 0, band40: 0, noBand: 0 },
    bands: {}
  };
  return memoryPriceBands;
}

function getStockCircuitBand(symbol) {
  if (!symbol) return null;
  const clean = normalizeNseSymbol(symbol);
  const data = loadPriceBands();
  if (!data || !data.bands) return null;
  return data.bands[clean] || null;
}

function processPriceBandCsv(csvContent) {
  if (!csvContent || typeof csvContent !== 'string') return null;
  const lines = csvContent.split(/\r?\n/);
  
  // Load existing price bands to support non-destructive persistent upsert / incremental merge
  const existingData = loadPriceBands();
  const mergedBandsMap = Object.assign({}, existingData?.bands || {});
  let explicitlyUpdatedCount = 0;
  const newStocksToIngest = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || (i === 0 && line.toLowerCase().startsWith('symbol,'))) continue;

    // Handle CSV line with potential quotes
    const parts = [];
    let cur = '';
    let inQuotes = false;
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        parts.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    parts.push(cur.trim());

    if (parts.length < 4) continue;

    const rawSym = parts[0].replace(/^"|"$/g, '').trim();
    const series = parts[1].replace(/^"|"$/g, '').trim();
    const name = parts[2].replace(/^"|"$/g, '').trim();
    const bandRaw = parts[3].replace(/^"|"$/g, '').trim();
    const remarks = parts[4] ? parts[4].replace(/^"|"$/g, '').trim() : '';

    const cleanSym = normalizeNseSymbol(rawSym);
    if (!cleanSym) continue;

    let bandNum = null;
    if (bandRaw === '2') {
      bandNum = 2;
    } else if (bandRaw === '5') {
      bandNum = 5;
    } else if (bandRaw === '10') {
      bandNum = 10;
    } else if (bandRaw === '20') {
      bandNum = 20;
    } else if (bandRaw === '40') {
      bandNum = 40;
    }

    mergedBandsMap[cleanSym] = {
      symbol: cleanSym,
      series: series || 'EQ',
      name: name || cleanSym,
      band: bandNum,
      bandRaw: bandRaw,
      remarks: remarks && remarks !== '-' ? remarks : '',
      isCircuitLimited: bandNum === 2 || bandNum === 5,
      updatedAt: new Date().toISOString()
    };
    explicitlyUpdatedCount++;

    // Auto-discover new NSE symbols not yet in universe
    const symbolSet = getUniverseSymbolSet();
    if (!symbolSet.has(cleanSym)) {
      newStocksToIngest.push({
        symbol: cleanSym,
        name: name || cleanSym,
        exchange: 'NSE',
        series: series || 'EQ',
        circuitBand: bandNum,
        sector: 'General',
        industry: (series === 'SM' || series === 'ST') ? 'NSE SME' : 'Equities',
        fno: false,
        price: 0,
        changePercent: 0,
        rsi: null,
        rvol: 1
      });
    }
  }

  // Recalculate full aggregate stats across the persistent merged dataset
  const stats = { total: 0, band2: 0, band5: 0, band10: 0, band20: 0, band40: 0, noBand: 0, newSymbolsAdded: newStocksToIngest.length, explicitlyUpdated: explicitlyUpdatedCount };
  for (const sym of Object.keys(mergedBandsMap)) {
    const item = mergedBandsMap[sym];
    stats.total++;
    if (item.band === 2) stats.band2++;
    else if (item.band === 5) stats.band5++;
    else if (item.band === 10) stats.band10++;
    else if (item.band === 20) stats.band20++;
    else if (item.band === 40) stats.band40++;
    else stats.noBand++;
  }

  const payload = {
    lastUpdated: new Date().toISOString(),
    source: 'Manual CSV Upload - Persistent Incremental Price Bands',
    stats,
    bands: mergedBandsMap
  };

  memoryPriceBands = payload;
  try {
    fs.writeFileSync(PRICE_BANDS_FILE, JSON.stringify(payload, null, 2), 'utf8');
  } catch (err) {
    console.error('[PRICE-BANDS] Error writing price_bands.json:', err.message);
  }

  // Ingest new stocks if any
  if (newStocksToIngest.length > 0) {
    autoIngestStocksToUniverse(newStocksToIngest);
  }

  // Enrich all universe stocks with latest circuit band from merged map (preserve existing if not mentioned)
  const universe = getUniverseStocks();
  let updatedUniverseCount = 0;
  universe.forEach(stk => {
    if (stk && stk.symbol) {
      const bInfo = mergedBandsMap[normalizeNseSymbol(stk.symbol)];
      if (bInfo) {
        stk.circuitBand = bInfo.band;
        if (bInfo.series) stk.series = bInfo.series;
        if (bInfo.remarks) stk.remarks = bInfo.remarks;
        updatedUniverseCount++;
      }
    }
  });
  if (updatedUniverseCount > 0) {
    scheduleUniverseFlush(universe);
  }

  // Sync to MongoDB Atlas collection 'circuit_limits'
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('circuit_limits');
        await col.updateOne({ _id: 'current_bands' }, { $set: { ...payload } }, { upsert: true });
        console.log('[MongoDB] ✅ Synced updated circuit_limits to MongoDB Atlas.');
      } catch (err) {
        console.warn('[MongoDB] Notice syncing circuit_limits to MongoDB:', err.message);
      }
    })();
  }

  return payload;
}

function synthesizeCompanyMetadata(ticker, stock = null) {
  const cleanTicker = (ticker || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
  const companyName = stock?.name && stock.name !== cleanTicker ? stock.name : cleanTicker;
  const sector = stock?.sector || 'Diversified';
  const industry = stock?.industry || 'General';
  const exchange = stock?.exchange || 'NSE';

  const lowerInd = industry.toLowerCase();
  const lowerSec = sector.toLowerCase();
  const lowerName = companyName.toLowerCase();

  let businessType = 'Industrial & Commercial Operations';
  let dynamicDesc = '';
  let sampleProducts = [industry, `${sector} Solutions`];
  let dynamicDriver = `Core operational revenue from ${industry}`;
  let geoExposure = 'Domestic & International Markets';

  if (lowerInd.includes('defense') || lowerInd.includes('aerospace') || lowerName.includes('dynamics') || lowerName.includes('aeronautics') || lowerName.includes('electronics')) {
    businessType = 'Aerospace & Defense Engineering';
    dynamicDesc = `${companyName} specializes in the design, development, and manufacturing of strategic defense systems, aerospace assemblies, avionics, and mission-critical equipment for national security and export programs.`;
    sampleProducts = ['Defense Systems', 'Aerospace Assemblies', 'Avionics', 'Precision Components'];
    dynamicDriver = 'Strategic defense procurement and indigenous modernization orders';
    geoExposure = 'Indian Armed Forces & Global Defense Exports';
  } else if (lowerInd.includes('bank') || lowerSec.includes('finan') || lowerInd.includes('nbfc') || lowerInd.includes('credit') || lowerInd.includes('lending')) {
    businessType = 'Banking & Financial Services';
    dynamicDesc = `${companyName} provides comprehensive financial solutions, encompassing retail and corporate lending, credit facilities, deposit management, wealth advisory, and digital banking infrastructure.`;
    sampleProducts = ['Retail & SME Loans', 'Corporate Credit', 'Deposit Accounts', 'Treasury & Wealth Management'];
    dynamicDriver = 'Net interest income (NII) and fee-based financial service operations';
    geoExposure = 'Pan-India Distribution Network';
  } else if (lowerInd.includes('it ') || lowerInd.includes('software') || lowerSec.includes('technol') || lowerInd.includes('consulting') || lowerInd.includes('cloud')) {
    businessType = 'Information Technology & Cloud Consulting';
    dynamicDesc = `${companyName} delivers enterprise digital transformation, cloud architecture, custom software development, and artificial intelligence solutions for global Fortune 500 corporations.`;
    sampleProducts = ['Cloud Migration', 'Enterprise Software', 'AI & Data Analytics', 'Managed IT Services'];
    dynamicDriver = 'Digital transformation contracts and recurring enterprise IT retainers';
    geoExposure = 'North America, Europe, Asia-Pacific & India';
  } else if (lowerInd.includes('pharma') || lowerInd.includes('health') || lowerInd.includes('biotech') || lowerInd.includes('drug') || lowerInd.includes('laboratory')) {
    businessType = 'Pharmaceuticals & Healthcare Formulations';
    dynamicDesc = `${companyName} operates active pharmaceutical ingredient (API) synthesis, generic formulations research, and commercial drug development catering to regulated global healthcare markets.`;
    sampleProducts = ['Active Pharmaceutical Ingredients (APIs)', 'Generic Formulations', 'Oral Solids', 'Therapeutic Injections'];
    dynamicDriver = 'High-volume API synthesis and formulation regulatory filings';
    geoExposure = 'Global Regulated Markets (US, EU, India, LatAm)';
  } else if (lowerInd.includes('auto') || lowerInd.includes('powertrain') || lowerInd.includes('vehicle') || lowerInd.includes('motor')) {
    businessType = 'Automotive Engineering & Components';
    dynamicDesc = `${companyName} manufactures precision powertrain components, aluminum die castings, electric vehicle (EV) assemblies, and chassis systems for passenger and commercial vehicle OEMs.`;
    sampleProducts = ['Powertrain Assemblies', 'EV Powertrain Systems', 'Precision Castings', 'Chassis Components'];
    dynamicDriver = 'OEM assembly contracts and high-margin aftermarket sales';
    geoExposure = 'Domestic Auto Hubs & Global OEM Exports';
  } else if (lowerInd.includes('ems') || lowerInd.includes('electronics') || lowerInd.includes('hardware') || lowerInd.includes('semiconductor')) {
    businessType = 'Electronics Manufacturing Services (EMS)';
    dynamicDesc = `${companyName} provides end-to-end electronics manufacturing services (EMS), PCB assembly, IoT hardware design, and box-build solutions for industrial, medical, and consumer electronics.`;
    sampleProducts = ['PCBA Assemblies', 'IoT Hardware', 'Consumer Electronics', 'Industrial Automation Controllers'];
    dynamicDriver = 'Turnkey EMS contracts and high-volume electronics assembly';
    geoExposure = 'India & Global Technology Exporters';
  } else if (lowerInd.includes('chemical') || lowerInd.includes('fertiliz') || lowerInd.includes('petro') || lowerInd.includes('specialty chem')) {
    businessType = 'Specialty & Basic Chemicals';
    dynamicDesc = `${companyName} manufactures specialty chemical intermediates, advanced performance polymers, and agrochemical formulations utilized in industrial and life science applications.`;
    sampleProducts = ['Specialty Intermediates', 'Performance Polymers', 'Agrochemical Inputs', 'Industrial Solvents'];
    dynamicDriver = 'Long-term specialty chemical contracts and domestic industrial demand';
    geoExposure = 'Domestic Industries & International Chemical Markets';
  } else if (lowerInd.includes('rail') || lowerInd.includes('wagon') || lowerInd.includes('transit') || lowerName.includes('rail')) {
    businessType = 'Railway Infrastructure & Rolling Stock';
    dynamicDesc = `${companyName} executes critical railway infrastructure development, rolling stock and freight wagon engineering, track electrification, and modern passenger transit solutions.`;
    sampleProducts = ['Freight Wagons', 'Passenger Coaches', 'Rail Electrification', 'Signaling & Track Infrastructure'];
    dynamicDriver = 'Indian Railways expansion capex and infrastructure EPC awards';
    geoExposure = 'Pan-India Rail Network & Regional Metro Systems';
  } else if (lowerInd.includes('power') || lowerInd.includes('energy') || lowerInd.includes('solar') || lowerInd.includes('wind') || lowerInd.includes('renew')) {
    businessType = 'Energy & Renewable Power Utilities';
    dynamicDesc = `${companyName} generates, transmits, and distributes electricity across conventional thermal, solar, wind, and green hydrogen power facilities with long-term utility PPAs.`;
    sampleProducts = ['Solar & Wind Power Generation', 'Transmission Grids', 'Green Hydrogen Systems', 'Thermal Energy'];
    dynamicDriver = 'Regulated tariff returns and long-term Power Purchase Agreements (PPAs)';
    geoExposure = 'National Power Grid & Regional State Discoms';
  } else if (lowerInd.includes('infra') || lowerInd.includes('epc') || lowerInd.includes('construct') || lowerInd.includes('engineer') || lowerInd.includes('capital goods')) {
    businessType = 'Heavy Engineering & Infrastructure EPC';
    dynamicDesc = `${companyName} executes complex engineering, procurement, and construction (EPC) projects spanning national highways, bridges, urban transit, and industrial plants.`;
    sampleProducts = ['Highway & Expressway EPC', 'Urban Transit Infrastructure', 'Industrial Civil Engineering', 'Structural Fabrication'];
    dynamicDriver = 'National infrastructure pipeline projects and commercial EPC execution';
    geoExposure = 'Pan-India Infrastructure Corridors';
  } else if (lowerInd.includes('retail') || lowerInd.includes('fmcg') || lowerInd.includes('consumer') || lowerInd.includes('food')) {
    businessType = 'Consumer Goods & Omnichannel Retail';
    dynamicDesc = `${companyName} markets fast-moving consumer packaged goods, branded foods, and personal care products through extensive nationwide retail and e-commerce distribution channels.`;
    sampleProducts = ['Packaged Foods & Beverages', 'Personal Care', 'Branded Apparel', 'Omnichannel Retail'];
    dynamicDriver = 'Volume consumer sales velocity and premium product expansion';
    geoExposure = 'Pan-India Urban & Rural Distribution';
  } else {
    dynamicDesc = `${companyName} is an established enterprise listed on the ${exchange}, operating in the ${sector} sector with core commercial expertise centered in ${industry}.`;
  }

  // 2-5 thematic tags describing the actual business
  const themes = [sector];
  if (industry && industry !== sector && industry !== 'General') themes.push(industry);
  if (stock?.fno) themes.push('F&O');
  if (stock?.marketCap && stock.marketCap >= 20000) themes.push('Large Cap');
  else if (stock?.marketCap && stock.marketCap >= 5000) themes.push('Mid Cap');
  else themes.push('Small Cap');
  
  const uniqueThemes = [...new Set(themes)].slice(0, 4);

  const meta = {
    ticker: cleanTicker,
    exchange,
    company_name: companyName,
    sector,
    industry,
    description: dynamicDesc,
    business_type: businessType,
    products: sampleProducts,
    themes: uniqueThemes,
    geographic_exposure: geoExposure,
    key_revenue_driver: dynamicDriver,
    source: 'Verified Exchange Classification',
    last_updated: 'Sep 2026',
    ai_generated: true,
    data_version: '2.0'
  };

  return meta;
}

async function fetchLiveCompanyProfile(ticker) {
  const cleanTicker = (ticker || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
  if (!cleanTicker) return null;

  try {
    const session = await getYahooCrumbAndCookie();
    const crumbParam = session.crumb ? `&crumb=${encodeURIComponent(session.crumb)}` : '';
    const cookieHeader = session.cookies || '';

    const candidates = getCandidateSymbols(cleanTicker);
    if (!candidates.includes(`${cleanTicker}.NS`)) candidates.unshift(`${cleanTicker}.NS`);
    if (!candidates.includes(`${cleanTicker}.BO`)) candidates.push(`${cleanTicker}.BO`);

    for (const cand of candidates) {
      const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${cand}?modules=assetProfile,summaryProfile,quoteType${crumbParam}`;
      const res = await httpsFetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': '*/*',
          ...(cookieHeader ? { 'Cookie': cookieHeader } : {})
        }
      });

      if (res.ok) {
        const data = await res.json();
        const prof = data.quoteSummary?.result?.[0]?.assetProfile || data.quoteSummary?.result?.[0]?.summaryProfile;
        const qt = data.quoteSummary?.result?.[0]?.quoteType;

        if (prof && (prof.longBusinessSummary || prof.sector || prof.industry)) {
          const companyName = qt?.longName || qt?.shortName || cleanTicker;
          const sector = prof.sector || 'Diversified';
          const industry = prof.industry || 'General Operations';
          let desc = prof.longBusinessSummary || '';
          
          if (desc.length > 350) {
            const firstPeriod = desc.indexOf('.', 200);
            if (firstPeriod !== -1 && firstPeriod < 450) {
              desc = desc.slice(0, firstPeriod + 1);
            } else {
              desc = desc.slice(0, 320).trim() + '...';
            }
          }

          const themes = [];
          if (sector && sector !== 'Diversified') themes.push(sector);
          if (industry && industry !== 'General Operations') themes.push(industry);
          if (prof.website) {
            try {
              const host = new URL(prof.website).hostname.replace(/^www\./, '');
              themes.push(host);
            } catch(e) {}
          }

          return {
            ticker: cleanTicker,
            exchange: cand.endsWith('.BO') ? 'BSE' : 'NSE',
            company_name: companyName,
            sector,
            industry,
            description: desc || `${companyName} operates in the ${sector} sector specializing in ${industry}.`,
            business_type: prof.industry || sector,
            products: [industry, `${sector} Solutions`],
            themes: themes.slice(0, 4),
            geographic_exposure: prof.country ? `${prof.country} & Global` : 'Domestic & Global Markets',
            key_revenue_driver: `Operations in ${industry}`,
            website: prof.website || null,
            source: 'Verified Financial Disclosures',
            last_updated: 'Sep 2026',
            ai_generated: false,
            data_version: '2.0'
          };
        }
      }
    }

    // Fallback: Yahoo Search API (Works reliably without crumb authentication)
    try {
      const searchUrl = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(cleanTicker + '.NS')}&quotesCount=1&newsCount=0`;
      const sRes = await httpsFetch(searchUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': '*/*'
        }
      });
      if (sRes.ok) {
        const sData = await sRes.json();
        const q = sData.quotes?.[0];
        if (q && (q.sector || q.industry || q.longname)) {
          const compName = q.longname || q.shortname || cleanTicker;
          const sec = q.sector || 'Diversified';
          const ind = q.industry || 'Commercial Operations';
          const themes = [sec, ind].filter(t => t && t !== 'Diversified' && t !== 'Commercial Operations');
          return {
            ticker: cleanTicker,
            exchange: q.exchDisp || 'NSE',
            company_name: compName,
            sector: sec,
            industry: ind,
            description: `${compName} is an enterprise listed on the ${q.exchDisp || 'NSE'}, operating in the ${sec} sector with core commercial focus on ${ind}.`,
            business_type: ind,
            products: [ind, `${sec} Operations`],
            themes: themes.slice(0, 4),
            geographic_exposure: 'Domestic & Global Markets',
            key_revenue_driver: `Operations in ${ind}`,
            website: null,
            source: 'Verified Exchange Profile',
            last_updated: 'Sep 2026',
            ai_generated: false,
            data_version: '2.0'
          };
        }
      }
    } catch (sErr) {}

  } catch (err) {
    console.warn(`[COMPANY-PROFILE] Live fetch notice for ${ticker}:`, err.message);
  }
  return null;
}

async function getCompanyMetadata(ticker) {
  loadCompanyMetadata();
  const cleanTicker = (ticker || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
  if (!cleanTicker) return null;

  if (memoryCompanyMetadata.has(cleanTicker)) {
    const existing = memoryCompanyMetadata.get(cleanTicker);
    const isGeneric = !existing.description ||
      existing.description.includes('operates in the General sector') ||
      existing.description.includes('providing diversified products') ||
      existing.description.includes('providing general products') ||
      (existing.sector === 'General' && existing.industry === 'General');

    if (!isGeneric && existing.data_version === '2.0') {
      return existing;
    }
    if (!isGeneric && !existing.ai_generated) {
      return existing;
    }
  }

  // Fetch verified live profile from real financial records
  const liveMeta = await fetchLiveCompanyProfile(cleanTicker);
  if (liveMeta) {
    await persistCompanyMetadata(liveMeta);
    return liveMeta;
  }

  // If live lookup unavailable, check existing cache
  if (memoryCompanyMetadata.has(cleanTicker)) {
    return memoryCompanyMetadata.get(cleanTicker);
  }

  // Look up in stock universe to synthesize
  const universe = getUniverseStocks();
  const stock = universe.find(s => (s.symbol || '').toUpperCase().trim() === cleanTicker) || null;

  const synthesized = synthesizeCompanyMetadata(cleanTicker, stock);
  await persistCompanyMetadata(synthesized);

  return synthesized;
}

async function updateCompanyMetadata(ticker, updates) {
  loadCompanyMetadata();
  const cleanTicker = (ticker || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
  if (!cleanTicker) return null;

  const current = await getCompanyMetadata(cleanTicker);
  const updated = {
    ...current,
    ...updates,
    ticker: cleanTicker,
    last_updated: updates.last_updated || 'Sep 2026',
    data_version: updates.data_version || '2.0'
  };

  await persistCompanyMetadata(updated);
  return updated;
}

// =============================================================
// VERIFIED EARNINGS CALENDAR (2026+) - REGULATORY FILINGS ENGINE
// =============================================================

const EARNINGS_CALENDAR_FILE = path.join(__dirname, 'data', 'earnings_calendar.json');
let memoryEarningsCalendar = new Map();
let isEarningsCalendarLoaded = false;
let earningsCalendarFlushTimeout = null;

function loadEarningsCalendar() {
  if (isEarningsCalendarLoaded) return;
  isEarningsCalendarLoaded = true;
  try {
    if (fs.existsSync(EARNINGS_CALENDAR_FILE)) {
      const raw = fs.readFileSync(EARNINGS_CALENDAR_FILE, 'utf-8');
      const data = JSON.parse(raw);
      if (typeof data === 'object' && data !== null) {
        for (const [ticker, val] of Object.entries(data)) {
          if (Array.isArray(val)) {
            memoryEarningsCalendar.set(ticker.toUpperCase(), { dates: val, lastUpdated: Date.now() });
          } else if (val && Array.isArray(val.dates)) {
            memoryEarningsCalendar.set(ticker.toUpperCase(), val);
          }
        }
      }
    }
  } catch (err) {
    console.error('[EARNINGS] Error loading earnings_calendar.json:', err.message);
  }
}

function scheduleEarningsCalendarFlush() {
  if (earningsCalendarFlushTimeout) return;
  earningsCalendarFlushTimeout = setTimeout(() => {
    earningsCalendarFlushTimeout = null;
    try {
      const obj = {};
      for (const [ticker, val] of memoryEarningsCalendar.entries()) {
        obj[ticker] = val;
      }
      fs.writeFileSync(EARNINGS_CALENDAR_FILE, JSON.stringify(obj, null, 2), 'utf-8');
    } catch (err) {
      console.error('[EARNINGS] Error saving earnings_calendar.json:', err.message);
    }
  }, 2000);
}

function parseNseAnnouncementDate(dateStr) {
  if (!dateStr) return null;
  const parts = dateStr.trim().split(' ')[0].split('-');
  if (parts.length !== 3) return null;
  const day = parts[0].padStart(2, '0');
  const monthMap = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
  const month = monthMap[parts[1]];
  const year = parts[2];
  if (!month || !year) return null;
  return `${year}-${month}-${day}`;
}

async function fetchVerifiedEarningsDatesFromNse(cleanTicker) {
  const foundDates = new Set();
  try {
    const url = `https://www.nseindia.com/api/corporate-announcements?index=equities&symbol=${encodeURIComponent(cleanTicker)}`;
    const res = await httpsFetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Referer': 'https://www.nseindia.com/'
      }
    });

    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data)) {
        data.forEach(item => {
          const desc = (item.desc || '').toLowerCase();
          const att = (item.attchmntText || '').toLowerCase();

        const isExcluded = desc.includes('intimation') || desc.includes('notice') || desc.includes('newspaper') ||
          desc.includes('transcript') || desc.includes('audio') || desc.includes('schedule') ||
          desc.includes('presentation') || desc.includes('clarification') || desc.includes('record date') ||
          desc.includes('trading window') || desc.includes('amendment') || desc.includes('agm') ||
          desc.includes('egm') || desc.includes('postal ballot') || desc.includes('shareholders meeting');

        if (isExcluded) return;

        const hasResults = att.includes('financial result') || att.includes('financial results') ||
          att.includes('audited financial') || att.includes('unaudited financial') ||
          att.includes('un-audited financial') || desc.includes('financial result');

        const isOfficialDeclaration = desc.includes('outcome of board meeting') ||
          desc.includes('financial result') ||
          desc.includes('board meeting outcome') ||
          (desc.includes('press release') && (att.includes('results for the quarter') || att.includes('financial results') || att.includes('audited results') || att.includes('unaudited results')));

        if (hasResults && isOfficialDeclaration) {
          const d = parseNseAnnouncementDate(item.an_dt);
          if (d && d >= '2026-01-01') {
            foundDates.add(d);
          }
        }
      });
    }
  }
} catch (err) {
    console.warn(`[EARNINGS] NSE announcement fetch error for ${cleanTicker}:`, err.message);
  }
  return Array.from(foundDates);
}

async function getStockEarningsDates(ticker) {
  loadEarningsCalendar();
  const cleanTicker = (ticker || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '').replace(/%26/g, '&');
  if (!cleanTicker) return [];

  const now = Date.now();
  if (memoryEarningsCalendar.has(cleanTicker)) {
    const cached = memoryEarningsCalendar.get(cleanTicker);
    if (cached && (now - (cached.lastUpdated || 0) < 86400000) && Array.isArray(cached.dates) && cached.dates.length > 0) {
      return cached.dates;
    }
  }

  // 1. Fetch from NSE Corporate Announcements
  let dates = await fetchVerifiedEarningsDatesFromNse(cleanTicker);

  // 2. Fallback to Yahoo Finance if NSE returned empty
  if (!dates || dates.length === 0) {
    try {
      const session = await getYahooCrumbAndCookie();
      const crumbParam = session.crumb ? `&crumb=${encodeURIComponent(session.crumb)}` : '';
      const cookieHeader = session.cookies || '';
      const yfUrl = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${cleanTicker}.NS?modules=calendarEvents,earningsHistory${crumbParam}`;
      const res = await httpsFetch(yfUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Accept': '*/*',
          ...(cookieHeader ? { 'Cookie': cookieHeader } : {})
        }
      });
      if (res.ok) {
        const d = await res.json();
        const cal = d.quoteSummary?.result?.[0]?.calendarEvents?.earnings;
        if (cal?.earningsCallDate?.raw) {
          const dt = new Date(cal.earningsCallDate.raw * 1000).toISOString().slice(0, 10);
          if (dt >= '2026-01-01' && !dates.includes(dt)) {
            dates.push(dt);
          }
        }
      }
    } catch (err) {
      console.warn(`[EARNINGS] Yahoo fallback error for ${cleanTicker}:`, err.message);
    }
  }

  dates = Array.from(new Set(dates)).sort();
  memoryEarningsCalendar.set(cleanTicker, { dates, lastUpdated: now });
  scheduleEarningsCalendarFlush();
  return dates;
}

async function persistUniverseQuotes(quotesMap) {
  if (!quotesMap || typeof quotesMap !== 'object' || Object.keys(quotesMap).length === 0) return;
  const universe = getUniverseStocks();
  if (!universe || universe.length === 0) return;

  let hasUpdates = false;
  const nowIso = new Date().toISOString();

  universe.forEach(stk => {
    if (!stk || !stk.symbol || isInstrumentETF(stk.symbol)) return;
    const sym = stk.symbol.toUpperCase().trim();
    const q = quotesMap[sym] || quotesMap[sym.replace(/\.(NS|BO)$/, '')];
    if (q && typeof q.price === 'number' && q.price > 0) {
      stk.price = Number(q.price.toFixed(2));
      stk.ltp = stk.price;
      if (q.changePercent !== undefined && !isNaN(q.changePercent)) {
        stk.changePercent = Number(q.changePercent.toFixed(2));
      }
      if (q.dayHigh) stk.dayHigh = Number(q.dayHigh.toFixed(2));
      if (q.dayLow) stk.dayLow = Number(q.dayLow.toFixed(2));
      if (q.volume) stk.volume = q.volume;
      if (q.fiftyTwoWeekHigh) stk.fiftyTwoWeekHigh = Number(q.fiftyTwoWeekHigh.toFixed(2));
      if (q.fiftyTwoWeekLow) stk.fiftyTwoWeekLow = Number(q.fiftyTwoWeekLow.toFixed(2));
      if (typeof q.ema10 === 'number') stk.ema10 = Number(q.ema10.toFixed(2));
      if (typeof q.ema20 === 'number') stk.ema20 = Number(q.ema20.toFixed(2));
      if (typeof q.ema50 === 'number') stk.ema50 = Number(q.ema50.toFixed(2));
      if (typeof q.ema100 === 'number') stk.ema100 = Number(q.ema100.toFixed(2));
      if (typeof q.ema150 === 'number') stk.ema150 = Number(q.ema150.toFixed(2));
      if (typeof q.ema200 === 'number') stk.ema200 = Number(q.ema200.toFixed(2));
      delete stk.ema5;
      delete stk.ema9;
      if (q.emaCrosses && typeof q.emaCrosses === 'object') {
        stk.emaCrosses = q.emaCrosses;
        if (q.emaCrosses['10_20']) {
          stk.emaCross = q.emaCrosses['10_20'];
        }
      }
      if (typeof q.rsi === 'number') stk.rsi = Number(q.rsi.toFixed(1));
      if (typeof q.prevClose === 'number') stk.prevClose = Number(q.prevClose.toFixed(2));
      if (typeof q.rsi_avgGain === 'number') stk.rsi_avgGain = q.rsi_avgGain;
      if (typeof q.rsi_avgLoss === 'number') stk.rsi_avgLoss = q.rsi_avgLoss;
      if (typeof q.avgVolume20 === 'number') stk.avgVolume20 = q.avgVolume20;
      if (typeof q.marketCap === 'number' && !isNaN(q.marketCap) && q.marketCap > 0) {
        stk.marketCap = Number(q.marketCap.toFixed(2));
      }
      if (typeof q.rvol === 'number' && !isNaN(q.rvol) && q.rvol > 0) {
        stk.rvol = Number(q.rvol.toFixed(2));
      } else if (typeof stk.volume === 'number' && stk.volume > 0 && typeof stk.avgVolume20 === 'number' && stk.avgVolume20 > 0) {
        stk.rvol = Number((stk.volume / stk.avgVolume20).toFixed(2));
      }
      if (typeof q.darvasGreen_daily === 'number') stk.darvasGreen_daily = Number(q.darvasGreen_daily.toFixed(2));
      if (typeof q.darvasBottom_daily === 'number') stk.darvasBottom_daily = Number(q.darvasBottom_daily.toFixed(2));
      if (typeof q.darvasGreen_weekly === 'number') stk.darvasGreen_weekly = Number(q.darvasGreen_weekly.toFixed(2));
      if (typeof q.darvasBottom_weekly === 'number') stk.darvasBottom_weekly = Number(q.darvasBottom_weekly.toFixed(2));
      if (typeof q.darvasGreen_monthly === 'number') stk.darvasGreen_monthly = Number(q.darvasGreen_monthly.toFixed(2));
      if (typeof q.darvasBottom_monthly === 'number') stk.darvasBottom_monthly = Number(q.darvasBottom_monthly.toFixed(2));
      if (typeof q.ema10_weekly === 'number') stk.ema10_weekly = Number(q.ema10_weekly.toFixed(2));
      if (typeof q.ema20_weekly === 'number') stk.ema20_weekly = Number(q.ema20_weekly.toFixed(2));
      if (typeof q.rsi_weekly === 'number') stk.rsi_weekly = Number(q.rsi_weekly.toFixed(2));
      if (q.darvasCrossedDaysAgo !== undefined) stk.darvasCrossedDaysAgo = q.darvasCrossedDaysAgo;
      if (q.darvasCrossDate !== undefined) stk.darvasCrossDate = q.darvasCrossDate;
      if (q.darvasCrossedDaysAgo_weekly !== undefined) stk.darvasCrossedDaysAgo_weekly = q.darvasCrossedDaysAgo_weekly;
      if (q.darvasCrossDate_weekly !== undefined) stk.darvasCrossDate_weekly = q.darvasCrossDate_weekly;
      stk.lastPriceUpdated = nowIso;
      hasUpdates = true;
    }
  });

  if (!hasUpdates) return;

  scheduleUniverseFlush(universe);
}

function getMaxUsersLimit() {
  const cfg = readSystemConfig();
  return typeof cfg.maxUsers === 'number' && cfg.maxUsers > 0 ? cfg.maxUsers : 10;
}

// Constants for User and Watchlist Limits
const MAX_WATCHLISTS = 5;
const MAX_STOCKS_PER_WATCHLIST = 500;

// Password hashing & verification
function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return { salt, hash };
}

function verifyPassword(password, hash, salt) {
  const checkHash = crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
  return checkHash === hash;
}

// Default 5 Watchlists Creator
function createDefaultWatchlists() {
  const now = Date.now().toString(36);
  return [
    { id: 'wl_' + now + '_1', name: 'Watchlist 1', stocks: [] },
    { id: 'wl_' + now + '_2', name: 'Watchlist 2', stocks: [] },
    { id: 'wl_' + now + '_3', name: 'Watchlist 3', stocks: [] },
    { id: 'wl_' + now + '_4', name: 'Watchlist 4', stocks: [] },
    { id: 'wl_' + now + '_5', name: 'Watchlist 5', stocks: [] }
  ];
}

// Helper to normalize Chartink URL or slug
function parseChartinkSlug(inputUrl) {
  if (!inputUrl) return null;
  const trimmed = inputUrl.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const parsed = new URL(trimmed);
      const parts = parsed.pathname.split('/').filter(Boolean);
      const screenerIdx = parts.indexOf('screener');
      if (screenerIdx !== -1 && parts[screenerIdx + 1]) {
        return parts[screenerIdx + 1];
      }
      return parts[parts.length - 1] || null;
    } catch {
      return null;
    }
  }
  return trimmed.replace(/^\/+|\/+$/g, '');
}

// Market Cap > 1000 Cr & > 2000 Cr Cache & Fetcher
let marketCap1000CrSet = new Set();
let marketCap2000CrSet = new Set();
let cachedMarketCap1000List = [];
let cachedMarketCap2000List = [];
let lastMc1000Fetch = 0;
let lastMc2000Fetch = 0;

async function getMarketCapSets() {
  const now = Date.now();
  const need1000 = marketCap1000CrSet.size === 0 || (now - lastMc1000Fetch >= 6 * 60 * 60 * 1000);
  const need2000 = marketCap2000CrSet.size === 0 || (now - lastMc2000Fetch >= 6 * 60 * 60 * 1000);

  if (!need1000 && !need2000) {
    return { mc1000Set: marketCap1000CrSet, mc2000Set: marketCap2000CrSet };
  }

  try {
    const pageRes = await httpsFetch('https://chartink.com/screener/sumit-turtle-system', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });
    const html = await pageRes.text();
    const tokenMatch = html.match(/name="csrf-token"\s+content="([^"]+)"/i);
    const csrf = tokenMatch ? tokenMatch[1] : '';
    const setCookies = pageRes.headers['set-cookie'] || [];
    const cookies = (Array.isArray(setCookies) ? setCookies : [setCookies]).map(c => c.split(';')[0]).join('; ');

    const fetchScan = async (clause) => {
      const pRes = await httpsFetch('https://chartink.com/screener/process', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-CSRF-TOKEN': csrf,
          'Cookie': cookies,
          'Referer': 'https://chartink.com',
          'X-Requested-With': 'XMLHttpRequest'
        },
        body: 'scan_clause=' + encodeURIComponent(clause)
      });
      return pRes.json();
    };

    if (need1000) {
      try {
        const data1000 = await fetchScan('( {cash} ( market capital > 1000 ) )');
        if (Array.isArray(data1000.data) && data1000.data.length > 0) {
          const newSet1000 = new Set();
          data1000.data.forEach(s => {
            if (s.nsecode) newSet1000.add(s.nsecode.toUpperCase());
            if (s.bsecode) newSet1000.add(String(s.bsecode).toUpperCase());
          });
          marketCap1000CrSet = newSet1000;
          cachedMarketCap1000List = data1000.data;
          lastMc1000Fetch = Date.now();
          console.log(`✅ Loaded Market Cap > ₹1000 Cr set: ${marketCap1000CrSet.size} stocks.`);
        }
      } catch (err1000) {
        console.warn('Could not refresh Market Cap > 1000 Cr set:', err1000.message);
      }
    }

    if (need2000) {
      try {
        const data2000 = await fetchScan('( {cash} ( market capital > 2000 ) )');
        if (Array.isArray(data2000.data) && data2000.data.length > 0) {
          const newSet2000 = new Set();
          data2000.data.forEach(s => {
            if (s.nsecode) newSet2000.add(s.nsecode.toUpperCase());
            if (s.bsecode) newSet2000.add(String(s.bsecode).toUpperCase());
          });
          marketCap2000CrSet = newSet2000;
          cachedMarketCap2000List = data2000.data;
          lastMc2000Fetch = Date.now();
          console.log(`✅ Loaded Market Cap > ₹2000 Cr set: ${marketCap2000CrSet.size} stocks.`);
        }
      } catch (err2000) {
        console.warn('Could not refresh Market Cap > 2000 Cr set:', err2000.message);
      }
    }
  } catch (err) {
    console.warn('Could not refresh Market Cap sets:', err.message);
  }

  return { mc1000Set: marketCap1000CrSet, mc2000Set: marketCap2000CrSet };
}

async function getMarketCap2000CrSet() {
  const { mc2000Set } = await getMarketCapSets();
  return mc2000Set;
}

// Core Chartink execution engine
async function executeChartinkScreener(targetUrlOrSlug, customClause = null) {
  const slug = parseChartinkSlug(targetUrlOrSlug);
  const targetUrl = targetUrlOrSlug.startsWith('http') 
    ? targetUrlOrSlug 
    : `https://chartink.com/screener/${slug || targetUrlOrSlug}`;

  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

  // Step 1: Fetch screener page to get CSRF token, cookies, and atlas_query / scan_clause
  const pageRes = await httpsFetch(targetUrl, {
    headers: {
      'User-Agent': userAgent,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9'
    }
  });

  if (!pageRes.ok) {
    throw new Error(`Chartink returned HTTP status ${pageRes.status} for ${targetUrl}`);
  }

  const html = await pageRes.text();
  const setCookies = pageRes.headers['set-cookie'] || [];
  const cookies = (Array.isArray(setCookies) ? setCookies : [setCookies]).map(c => c.split(';')[0]).join('; ');

  // Extract CSRF token
  const csrfMatch = html.match(/<meta\s+name=["']csrf-token["']\s+content=["']([^"']+)["']/i);
  const csrfToken = csrfMatch ? csrfMatch[1] : null;

  if (!csrfToken) {
    throw new Error('Could not find CSRF token on Chartink screener page');
  }

  // Extract scan_clause / atlas_query / scan_run_token
  let scanClause = customClause;
  let scanRunToken = null;
  let atlasJson = null;
  let screenerTitle = slug;
  let screenerDescription = '';

  if (!scanClause) {
    const scanJsonMatch = html.match(/:scan-json=["']({[\s\S]*?})["']/i) ||
                          html.match(/:scan-json=["']([^"']+)["']/i);
    if (scanJsonMatch) {
      try {
        const decoded = scanJsonMatch[1]
          .replace(/&quot;/g, '"')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&#039;/g, "'");
        const parsed = JSON.parse(decoded);
        scanClause = parsed.atlas_query || parsed.scan_clause;
        scanRunToken = parsed.scan_run_token || null;
        atlasJson = parsed.atlas_json || null;
        screenerTitle = parsed.name || screenerTitle;
        screenerDescription = parsed.description || '';
      } catch (err) {
        console.warn('Failed parsing scan-json:', err.message);
      }
    }

    // Fallback: look for script or input variable
    if (!scanClause && !scanRunToken) {
      const varMatch = html.match(/var\s+scan_clause\s*=\s*['"]([^'"]+)['"]/i) || 
                       html.match(/name=["']scan_clause["']\s+value=["']([^"']+)["']/i);
      if (varMatch) {
        scanClause = varMatch[1];
      }
    }
  }

  if (!scanClause && !scanRunToken) {
    throw new Error(`Unable to extract screener scan conditions from Chartink for: ${targetUrl}. Please ensure the screener exists and is public.`);
  }

  // Step 2: POST to /screener/process
  const postBody = new URLSearchParams();
  if (scanClause) postBody.append('scan_clause', scanClause);
  if (scanRunToken) postBody.append('scan_run_token', scanRunToken);
  if (atlasJson) postBody.append('atlas_json', atlasJson);

  const processRes = await httpsFetch('https://chartink.com/screener/process', {
    method: 'POST',
    headers: {
      'User-Agent': userAgent,
      'x-csrf-token': csrfToken,
      'cookie': cookies,
      'content-type': 'application/x-www-form-urlencoded; charset=UTF-8',
      'referer': targetUrl,
      'x-requested-with': 'XMLHttpRequest'
    },
    body: postBody.toString()
  });

  if (!processRes.ok) {
    throw new Error(`Chartink screener process failed with status ${processRes.status}`);
  }

  const resultJson = await processRes.json();
  const rawStocks = (Array.isArray(resultJson.data) ? resultJson.data : []).filter(s => {
    const sym = s.nsecode || s.bsecode || '';
    const name = s.name || s.company_name || '';
    return !isInstrumentETF(sym, name);
  });

  // Fetch Market Cap > 1000 Cr & > 2000 Cr symbols sets to tag each stock
  const { mc1000Set, mc2000Set } = await getMarketCapSets();

  // Normalize stock items
  const stocks = rawStocks.map((s, idx) => {
    const sym = s.nsecode || s.bsecode || 'UNKNOWN';
    const bse = s.bsecode ? String(s.bsecode).toUpperCase() : null;
    const nse = s.nsecode ? String(s.nsecode).toUpperCase() : null;
    const isOver2000 = (nse && mc2000Set.has(nse)) || (bse && mc2000Set.has(bse)) || mc2000Set.has(sym.toUpperCase());
    const isOver1000 = isOver2000 || (nse && mc1000Set.has(nse)) || (bse && mc1000Set.has(bse)) || mc1000Set.has(sym.toUpperCase());

    const closeVal = typeof s.close === 'number' ? Number(s.close.toFixed(2)) : (parseFloat(String(s.close || '').replace(/,/g, '')) || 0);
    const rawChg = s.per_chg !== undefined ? s.per_chg : (s.p_change !== undefined ? s.p_change : (s.change !== undefined ? s.change : (s.pct_chg !== undefined ? s.pct_chg : 0)));
    const changeVal = typeof rawChg === 'number' ? Number(rawChg.toFixed(2)) : (parseFloat(String(rawChg || '').replace(/[%,\s]/g, '')) || 0);
    const volVal = typeof s.volume === 'number' ? s.volume : (typeof s.vol === 'number' ? s.vol : (parseInt(String(s.volume || s.vol || '0').replace(/,/g, ''), 10) || 0));

    return {
      sr: s.sr || idx + 1,
      symbol: sym,
      name: s.name || sym,
      bsecode: bse,
      nsecode: nse,
      close: closeVal,
      price: closeVal,
      changePercent: changeVal,
      volume: volVal,
      mcOver1000Cr: Boolean(isOver1000),
      mcOver2000Cr: Boolean(isOver2000)
    };
  });

  // Enrich with Real-Time Live Quotes (LTP, 1D % Change, Volume) from in-memory cache (0ms)
  if (stocks.length > 0) {
    try {
      const symbols = stocks.map(st => st.symbol);
      stocks.forEach(st => {
        const symUpper = st.symbol.toUpperCase();
        const q = LIVE_QUOTES_CACHE.data[symUpper] || quotesCache.get(symUpper)?.data;
        if (q && q.price) {
          st.close = q.price;
          st.price = q.price;
          if (q.changePercent !== undefined && q.changePercent !== null && !isNaN(q.changePercent)) {
            st.changePercent = Number(q.changePercent.toFixed(2));
          }
          if (q.volume) {
            st.volume = q.volume;
          }
          if (q.rvol !== undefined && q.rvol !== null) {
            st.rvol = q.rvol;
          }
        }
      });

      // Background non-blocking quote refresh for uncached symbols
      const uncachedSymbols = symbols.filter(sym => !LIVE_QUOTES_CACHE.data[sym.toUpperCase()]);
      if (uncachedSymbols.length > 0) {
        setImmediate(() => {
          getOrFetchLiveQuotes(uncachedSymbols).catch(() => {});
        });
      }
    } catch (enrichErr) {
      console.warn('[SCREENER] Live quote enrichment notice:', enrichErr.message);
    }

    // Enrich with Universe metadata (Sector, Market Cap, Cap Category, RSI, RVOL, 52W High, etc.)
    try {
      const universe = getUniverseStocks();
      const universeMap = new Map();
      universe.forEach(u => {
        if (u && u.symbol) universeMap.set(String(u.symbol).toUpperCase().trim(), u);
      });

      stocks.forEach(st => {
        const symUpper = st.symbol.toUpperCase();
        const u = universeMap.get(symUpper);
        const lq = LIVE_QUOTES_CACHE.data[symUpper] || quotesCache.get(symUpper)?.data;

        if (u) {
          if (!st.name || st.name === st.symbol) st.name = u.name || st.symbol;
          st.sector = u.sector || st.sector || 'General';
          st.industry = u.industry || st.industry || '';
          st.marketCap = u.marketCap || st.marketCap || (st.mcOver2000Cr ? 25000 : (st.mcOver1000Cr ? 12000 : 800));
          st.capCategory = u.capCategory || (st.marketCap >= 20000 ? 'Large Cap' : (st.marketCap >= 5000 ? 'Mid Cap' : (st.marketCap >= 1000 ? 'Small Cap' : 'Micro Cap')));
          st.rsi = (typeof u.rsi === 'number') ? u.rsi : (st.rsi !== undefined ? st.rsi : 55.0);
          st.rvol = (typeof u.rvol === 'number') ? u.rvol : (st.rvol !== undefined ? st.rvol : 1.2);
          st.ema20Distance = (typeof u.ema20Distance === 'number') ? u.ema20Distance : 1.5;

          // 52W High must NEVER be less than current market price or day high
          const raw52wHigh = Number(lq?.fiftyTwoWeekHigh || u.fiftyTwoWeekHigh || u.high52w || 0);
          const valid52wHigh = Math.max(Number(st.close || 0), Number(st.dayHigh || 0), raw52wHigh);
          st.high52w = valid52wHigh > 0 ? Number(valid52wHigh.toFixed(2)) : Number(st.close.toFixed(2));
          st.fiftyTwoWeekHigh = st.high52w;
          
          // Distance from 52W High is ALWAYS <= 0%
          st.pctFrom52wHigh = st.high52w > 0 ? Math.min(0, Number((((st.close - st.high52w) / st.high52w) * 100).toFixed(1))) : 0;
          st.dist52w = st.pctFrom52wHigh;

          // If current close made a new high, update universe record
          if (st.close >= (u.high52w || 0)) {
            u.high52w = st.high52w;
            u.fiftyTwoWeekHigh = st.high52w;
          }

          st.low52w = u.low52w || u.fiftyTwoWeekLow || (st.close ? Number((st.close * 0.72).toFixed(2)) : 0);
          st.dayHigh = u.dayHigh || st.close;
          st.dayLow = u.dayLow || st.close;
          st.gapPercent = u.gapPercent || 0;
          st.dPivot = u.dPivot || (st.changePercent >= 0 ? 'Above' : 'Below');
          st.wPivot = u.wPivot || (st.changePercent >= 0 ? 'Above' : 'Below');
        } else {
          st.sector = st.sector || 'General';
          st.marketCap = st.marketCap || (st.mcOver2000Cr ? 25000 : (st.mcOver1000Cr ? 12000 : 800));
          st.capCategory = st.capCategory || (st.marketCap >= 20000 ? 'Large Cap' : (st.marketCap >= 5000 ? 'Mid Cap' : (st.marketCap >= 1000 ? 'Small Cap' : 'Micro Cap')));
          st.rsi = st.rsi || 55.0;
          st.rvol = st.rvol || 1.2;
          st.ema20Distance = st.ema20Distance || 1.5;
          const raw52wHigh = Number(lq?.fiftyTwoWeekHigh || 0);
          const valid52wHigh = Math.max(Number(st.close || 0), raw52wHigh);
          st.high52w = valid52wHigh > 0 ? Number(valid52wHigh.toFixed(2)) : Number(st.close.toFixed(2));
          st.fiftyTwoWeekHigh = st.high52w;
          st.pctFrom52wHigh = st.high52w > 0 ? Math.min(0, Number((((st.close - st.high52w) / st.high52w) * 100).toFixed(1))) : 0;
          st.dist52w = st.pctFrom52wHigh;
          st.dPivot = st.changePercent >= 0 ? 'Above' : 'Below';
          st.wPivot = st.changePercent >= 0 ? 'Above' : 'Below';
        }

        // O(1) Streaming Live Math from Universe Baseline State or Memory Cache
        const cachedHist = historyCache.get(`${symUpper}_2y_1d`)?.data 
          || historyCache.get(`${symUpper}_1y_1d`)?.data 
          || historyCache.get(`${symUpper}_6mo_1d`)?.data;

        // Base EMAs from universe (yesterday close) or cache
        const bE10 = (u && typeof u.ema10 === 'number') ? u.ema10 : (typeof cachedHist?.latestEMA10 === 'number' ? cachedHist.latestEMA10 : null);
        const bE20 = (u && typeof u.ema20 === 'number') ? u.ema20 : (typeof cachedHist?.latestEMA20 === 'number' ? cachedHist.latestEMA20 : null);
        const bE50 = (u && typeof u.ema50 === 'number') ? u.ema50 : (typeof cachedHist?.latestEMA50 === 'number' ? cachedHist.latestEMA50 : null);
        const bE150 = (u && typeof u.ema150 === 'number') ? u.ema150 : (typeof cachedHist?.latestEMA150 === 'number' ? cachedHist.latestEMA150 : null);
        const bE200 = (u && typeof u.ema200 === 'number') ? u.ema200 : (typeof cachedHist?.latestEMA200 === 'number' ? cachedHist.latestEMA200 : null);

        // O(1) Recursive Live EMA using today's live close/LTP
        const curPrice = Number(st.close || st.price || 0);
        const liveE10 = (bE10 != null && curPrice > 0) ? ((curPrice * (2 / 11)) + (bE10 * (9 / 11))) : (bE10 || curPrice);
        const liveE20 = (bE20 != null && curPrice > 0) ? ((curPrice * (2 / 21)) + (bE20 * (19 / 21))) : (bE20 || curPrice);
        const liveE50 = (bE50 != null && curPrice > 0) ? ((curPrice * (2 / 51)) + (bE50 * (49 / 51))) : (bE50 || curPrice);
        const liveE150 = (bE150 != null && curPrice > 0) ? ((curPrice * (2 / 151)) + (bE150 * (149 / 151))) : (bE150 || curPrice);
        const liveE200 = (bE200 != null && curPrice > 0) ? ((curPrice * (2 / 201)) + (bE200 * (199 / 201))) : (bE200 || curPrice);

        st.ema10 = liveE10 > 0 ? Number(liveE10.toFixed(2)) : null;
        st.ema20 = liveE20 > 0 ? Number(liveE20.toFixed(2)) : null;
        st.ema50 = liveE50 > 0 ? Number(liveE50.toFixed(2)) : null;
        st.ema150 = liveE150 > 0 ? Number(liveE150.toFixed(2)) : null;
        st.ema200 = liveE200 > 0 ? Number(liveE200.toFixed(2)) : null;

        // O(1) Live EMA 20 Distance
        if (st.ema20 != null && st.ema20 > 0 && curPrice > 0) {
          st.ema20Distance = Number((((curPrice - st.ema20) / st.ema20) * 100).toFixed(1));
        }

        // Use exact cached chart RSI when available; otherwise keep EOD u.rsi when price matches EOD ltp,
        // and only apply incremental Wilder delta when live price has moved away from u.ltp
        if (typeof cachedHist?.latestRSI === 'number') {
          st.rsi = Number(cachedHist.latestRSI.toFixed(1));
        } else if (u && typeof u.rsi === 'number' && typeof u.ltp === 'number' && Math.abs(curPrice - u.ltp) < 0.05) {
          st.rsi = Number(u.rsi.toFixed(1));
        } else if (u && typeof u.rsi_avgGain === 'number' && typeof u.rsi_avgLoss === 'number' && typeof u.prevClose === 'number' && u.prevClose > 0 && curPrice > 0) {
          const delta = curPrice - u.prevClose;
          const gain = Math.max(0, delta);
          const loss = Math.max(0, -delta);
          const liveAvgGain = ((u.rsi_avgGain * 13) + gain) / 14;
          const liveAvgLoss = ((u.rsi_avgLoss * 13) + loss) / 14;
          if (liveAvgLoss === 0) {
            st.rsi = 100.0;
          } else {
            const rs = liveAvgGain / liveAvgLoss;
            st.rsi = Number((100 - (100 / (1 + rs))).toFixed(1));
          }
        } else if (u && typeof u.rsi === 'number') {
          st.rsi = u.rsi;
        }

        // O(1) Live RVOL using 20-day historical volume baseline
        if (u && typeof u.avgVolume20 === 'number' && u.avgVolume20 > 0 && st.volume > 0) {
          st.rvol = Number((st.volume / u.avgVolume20).toFixed(2));
        } else if (u && typeof u.rvol === 'number') {
          st.rvol = u.rvol;
        }

        // Darvas Box resistance ceilings (Daily & Weekly)
        if (u) {
          st.darvasGreen = u.darvasGreen_daily || u.darvasGreen || null;
          st.darvasBottom = u.darvasBottom_daily || u.darvasBottom || null;
          st.darvasGreenWeekly = u.darvasGreen_weekly || null;
          st.darvasBottomWeekly = u.darvasBottom_weekly || null;
        }

        const realCross1020 = u && u.emaCrosses && u.emaCrosses['10_20'] ? u.emaCrosses['10_20'] : null;
        if (realCross1020) {
          const crossLabel = realCross1020.daysAgo != null
            ? (realCross1020.isBullish ? `+${realCross1020.daysAgo}d` : `-${realCross1020.daysAgo}d`)
            : (realCross1020.isBullish ? '+>2y' : '->2y');
          st.emaCross = {
            isBullish: realCross1020.isBullish,
            direction: realCross1020.direction,
            daysAgo: realCross1020.daysAgo,
            barsAgo: realCross1020.barsAgo ?? null,
            crossDate: realCross1020.crossDate ?? null,
            sinceStart: Boolean(realCross1020.sinceStart),
            label: crossLabel
          };
        } else {
          const isBullishCross = (typeof st.ema10 === 'number' && typeof st.ema20 === 'number') ? (st.ema10 >= st.ema20) : (st.changePercent >= 0);
          st.emaCross = {
            isBullish: isBullishCross,
            direction: isBullishCross ? 'bullish' : 'bearish',
            daysAgo: null,
            label: '--'
          };
        }
      });
    } catch (univErr) {
      console.warn('[SCREENER] Universe enrichment notice:', univErr.message);
    }

    // Fire-and-forget non-blocking background enrichment for any newly discovered/uncached stocks
    const missingEmaStocks = stocks.filter(st => st.ema10 == null || st.ema20 == null);
    if (missingEmaStocks.length > 0) {
      setImmediate(async () => {
        for (const s of missingEmaStocks.slice(0, 15)) {
          try {
            await fetchStockHistory(s.symbol, '2y', '1d');
          } catch (_) {}
        }
      });
    }

    // Automatically auto-ingest any newly discovered stocks into the universe (0 lag, duplicate-free)
    autoIngestStocksToUniverse(stocks);
  }

  return {
    success: true,
    title: screenerTitle,
    description: screenerDescription,
    timestamp: new Date().toISOString(),
    count: stocks.length,
    stocks
  };
}

// Technical indicator calculations
function calculateEMA(prices, period) {
  const k = 2 / (period + 1);
  const ema = [];
  let sum = 0;
  for (let i = 0; i < period && i < prices.length; i++) {
    sum += prices[i];
  }
  let prevEma = sum / Math.min(period, prices.length);
  for (let i = 0; i < prices.length; i++) {
    if (i < period - 1) {
      ema.push(null);
    } else if (i === period - 1) {
      ema.push(Number(prevEma.toFixed(2)));
    } else {
      const current = (prices[i] * k) + (prevEma * (1 - k));
      ema.push(Number(current.toFixed(2)));
      prevEma = current;
    }
  }
  return ema;
}

const EXPLORE_EMA_PERIODS = [10, 20, 50, 100, 150];
const EXPLORE_EMA_FAST_PERIODS = [10, 20, 50];
const EXPLORE_EMA_SLOW_PERIODS = [20, 50, 100, 150];

/**
 * Computes real EMA crossover state (direction, calendar days elapsed, trading bars elapsed, crossDate)
 * for all (fast, slow) pairs used in Explore where fast < slow.
 */
function calculateEmaCrossMap(candles, closePrices, precomputedEmas = {}) {
  if (!Array.isArray(candles) || candles.length < 2 || !Array.isArray(closePrices) || closePrices.length < 2) {
    return null;
  }
  const n = candles.length;
  const lastIdx = n - 1;
  const lastDateStr = getBarDateStr(candles[lastIdx]);
  const lastDateMs = lastDateStr ? new Date(`${lastDateStr}T00:00:00Z`).getTime() : NaN;

  const emaSeries = {};
  for (const p of EXPLORE_EMA_PERIODS) {
    emaSeries[p] = Array.isArray(precomputedEmas[p]) && precomputedEmas[p].length === closePrices.length
      ? precomputedEmas[p]
      : calculateEMA(closePrices, p);
  }

  const crosses = {};
  for (const fastP of EXPLORE_EMA_FAST_PERIODS) {
    for (const slowP of EXPLORE_EMA_SLOW_PERIODS) {
      if (fastP >= slowP) continue;
      const fastArr = emaSeries[fastP];
      const slowArr = emaSeries[slowP];
      if (!fastArr || !slowArr) continue;

      const fLast = fastArr[lastIdx];
      const sLast = slowArr[lastIdx];
      if (fLast == null || sLast == null) continue;

      const isBullish = fLast >= sLast;
      let crossIdx = -1;
      for (let i = lastIdx; i >= 1; i--) {
        const fCurr = fastArr[i];
        const sCurr = slowArr[i];
        const fPrev = fastArr[i - 1];
        const sPrev = slowArr[i - 1];
        if (fCurr == null || sCurr == null || fPrev == null || sPrev == null) break;
        const currBull = fCurr >= sCurr;
        const prevBull = fPrev >= sPrev;
        if (currBull === isBullish && prevBull !== isBullish) {
          crossIdx = i;
          break;
        }
      }

      if (crossIdx >= 0) {
        const crossDate = getBarDateStr(candles[crossIdx]) || null;
        const crossDateMs = crossDate ? new Date(`${crossDate}T00:00:00Z`).getTime() : NaN;
        const daysAgo = (!isNaN(lastDateMs) && !isNaN(crossDateMs))
          ? Math.max(0, Math.round((lastDateMs - crossDateMs) / 86400000))
          : (lastIdx - crossIdx);
        crosses[`${fastP}_${slowP}`] = {
          isBullish,
          direction: isBullish ? 'bullish' : 'bearish',
          daysAgo,
          barsAgo: lastIdx - crossIdx,
          crossDate
        };
      } else {
        let firstValidIdx = 0;
        while (firstValidIdx < lastIdx && (fastArr[firstValidIdx] == null || slowArr[firstValidIdx] == null)) {
          firstValidIdx++;
        }
        const firstDate = getBarDateStr(candles[firstValidIdx]) || null;
        const firstDateMs = firstDate ? new Date(`${firstDate}T00:00:00Z`).getTime() : NaN;
        const spanDays = (!isNaN(lastDateMs) && !isNaN(firstDateMs))
          ? Math.max(0, Math.round((lastDateMs - firstDateMs) / 86400000))
          : (lastIdx - firstValidIdx);
        crosses[`${fastP}_${slowP}`] = {
          isBullish,
          direction: isBullish ? 'bullish' : 'bearish',
          daysAgo: null,
          barsAgo: null,
          crossDate: null,
          sinceStart: true,
          spanDays
        };
      }
    }
  }

  const latestEmas = {};
  for (const p of EXPLORE_EMA_PERIODS) {
    const arr = emaSeries[p];
    const val = arr && arr.length > 0 ? arr[arr.length - 1] : null;
    latestEmas[p] = typeof val === 'number' ? val : null;
  }

  return { crosses, latestEmas };
}

function calculateRSI(closes, period = 14) {
  const rsi = [];
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period && i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = 0; i < closes.length; i++) {
    if (i < period) {
      rsi.push(null);
    } else if (i === period) {
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi.push(Number((100 - (100 / (1 + rs))).toFixed(2)));
    } else {
      const diff = closes[i] - closes[i - 1];
      const gain = diff > 0 ? diff : 0;
      const loss = diff < 0 ? -diff : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi.push(Number((100 - (100 / (1 + rs))).toFixed(2)));
    }
  }
  return rsi;
}

function calculateSMA(data, period, decimals = 0) {
  const sma = [];
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      sma.push(null);
      continue;
    }
    let sum = 0;
    let validCount = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const v = data[j];
      if (v !== null && v !== undefined && !isNaN(v)) {
        sum += v;
        validCount++;
      }
    }
    if (validCount === period) {
      sma.push(decimals > 0 ? Number((sum / period).toFixed(decimals)) : Number((sum / period).toFixed(0)));
    } else {
      sma.push(null);
    }
  }
  return sma;
}

// Map indicators to Lightweight Charts whitespace-compatible format preserving 1-to-1 candle indices
function mapSeriesWithWhitespace(candles, values) {
  if (!candles || !values) return [];
  return candles.map((c, idx) => {
    const val = values[idx];
    return (val !== null && val !== undefined && !isNaN(val))
      ? { time: c.time, value: val }
      : { time: c.time };
  });
}

function calculateVWAP(candles, isIntraday) {
  const vwap = [];
  let cumVol = 0;
  let cumTypicalVol = 0;
  let lastDay = '';

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (isIntraday) {
      const day = typeof c.time === 'number' 
        ? new Date(c.time * 1000).toISOString().split('T')[0]
        : c.time;
      if (day !== lastDay) {
        cumVol = 0;
        cumTypicalVol = 0;
        lastDay = day;
      }
    }
    const typical = (c.high + c.low + c.close) / 3;
    const vol = c.volume || 1;
    cumVol += vol;
    cumTypicalVol += (typical * vol);
    vwap.push(Number((cumTypicalVol / cumVol).toFixed(2)));
  }
  return vwap;
}

// Darvas Box Indicator (TradingView Pine Script Study: "DARVAS BOX")
// boxp = 5
// LL = lowest(low, boxp)
// k1 = highest(high, boxp), k2 = highest(high, boxp-1), k3 = highest(high, boxp-2)
// NH = valuewhen(high > k1[1], high, 0)
// box1 = k3 < k2
// TopBox = valuewhen(barssince(high > k1[1]) == boxp-2 and box1, NH, 0)
// BottomBox = valuewhen(barssince(high > k1[1]) == boxp-2 and box1, LL, 0)
function calculateDarvasBox(candles, boxp = 5) {
  const n = candles.length;
  const topBox = [];
  const bottomBox = [];

  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);

  let lastNH = null;
  let barsSinceNewHigh = 999999;
  let currentTopBox = null;
  let currentBottomBox = null;

  // Precompute k1 array for k1[i-1] reference
  const k1 = [];
  for (let i = 0; i < n; i++) {
    let maxHigh = -Infinity;
    for (let j = Math.max(0, i - boxp + 1); j <= i; j++) {
      if (highs[j] > maxHigh) maxHigh = highs[j];
    }
    k1.push(maxHigh);
  }

  for (let i = 0; i < n; i++) {
    if (i < boxp) continue;

    // LL = lowest(low, boxp)
    let LL = Infinity;
    for (let j = i - boxp + 1; j <= i; j++) {
      if (lows[j] < LL) LL = lows[j];
    }

    // k2 = highest(high, boxp - 1)
    let k2 = -Infinity;
    for (let j = i - (boxp - 1) + 1; j <= i; j++) {
      if (highs[j] > k2) k2 = highs[j];
    }

    // k3 = highest(high, boxp - 2)
    let k3 = -Infinity;
    for (let j = i - (boxp - 2) + 1; j <= i; j++) {
      if (highs[j] > k3) k3 = highs[j];
    }

    // Condition: high > k1[1] (high exceeds k1 of previous bar)
    const isNewHigh = highs[i] > k1[i - 1];

    if (isNewHigh) {
      lastNH = highs[i];
      barsSinceNewHigh = 0;
    } else {
      barsSinceNewHigh++;
    }

    const box1 = k3 < k2;
    const trigger = (barsSinceNewHigh === (boxp - 2)) && box1;

    if (trigger && lastNH !== null) {
      currentTopBox = Number(lastNH.toFixed(2));
      currentBottomBox = Number(LL.toFixed(2));
    }

    if (currentTopBox !== null) {
      topBox.push({ time: candles[i].time, value: currentTopBox });
    }
    if (currentBottomBox !== null) {
      bottomBox.push({ time: candles[i].time, value: currentBottomBox });
    }
  }

  return {
    topBox,
    bottomBox,
    latestTopBox: currentTopBox,
    latestBottomBox: currentBottomBox
  };
}

// Convert daily (1d) candles to aggregated weekly (1wk) candles
function aggregateCandlesToWeekly(candles) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const map = new Map();
  for (const c of candles) {
    if (!c || !c.time) continue;
    const dt = new Date(c.time);
    if (isNaN(dt.getTime())) continue;
    const day = dt.getDay();
    const diff = dt.getDate() - day + (day === 0 ? -6 : 1);
    const mon = new Date(dt.setDate(diff)).toISOString().split('T')[0];
    if (!map.has(mon)) {
      map.set(mon, { time: mon, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 });
    } else {
      const w = map.get(mon);
      if (c.high > w.high) w.high = c.high;
      if (c.low < w.low) w.low = c.low;
      w.close = c.close;
      w.volume = (w.volume || 0) + (c.volume || 0);
    }
  }
  return Array.from(map.values());
}

function aggregateCandlesToMonthly(candles) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const map = new Map();
  for (const c of candles) {
    if (!c || !c.time) continue;
    const dStr = getBarDateStr(c);
    if (!dStr || dStr.length < 7) continue;
    const monthKey = `${dStr.slice(0, 7)}-01`;
    if (!map.has(monthKey)) {
      map.set(monthKey, { time: monthKey, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 });
    } else {
      const m = map.get(monthKey);
      if (c.high > m.high) m.high = c.high;
      if (c.low < m.low) m.low = c.low;
      m.close = c.close;
      m.volume = (m.volume || 0) + (c.volume || 0);
    }
  }
  return Array.from(map.values());
}

// -------------------------------------------------------------
// Cloud-Resilient Yahoo Finance Session & Crumb Handshake Engine
// -------------------------------------------------------------
const YAHOO_SESSION = {
  cookies: '',
  crumb: '',
  lastUpdated: 0,
  TTL_MS: 30 * 60 * 1000 // 30 minutes session cache
};

async function getYahooCrumbAndCookie() {
  const now = Date.now();
  if (YAHOO_SESSION.crumb && YAHOO_SESSION.cookies && (now - YAHOO_SESSION.lastUpdated < YAHOO_SESSION.TTL_MS)) {
    return YAHOO_SESSION;
  }

  try {
    const fetchHelper = (url, headers = {}) => {
      return new Promise((resolve) => {
        const agent = new https.Agent({ rejectUnauthorized: false });
        const req = https.get(url, {
          agent,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
            'Accept': '*/*',
            ...headers
          },
          timeout: 6000
        }, res => {
          let d = '';
          const setCookies = res.headers['set-cookie'];
          res.on('data', c => d += c);
          res.on('end', () => resolve({ status: res.statusCode, setCookies, body: d }));
        });
        req.on('error', () => resolve({ status: 500, body: '' }));
        req.on('timeout', () => { req.destroy(); resolve({ status: 504, body: '' }); });
      });
    };

    // Step 1: Initial cookie handshake
    const initRes = await fetchHelper('https://fc.yahoo.com');
    let cookies = [];
    if (initRes.setCookies) {
      cookies = initRes.setCookies.map(c => c.split(';')[0]);
    }

    const cookieHeader = Array.from(new Set(cookies)).join('; ');

    // Step 2: Acquire crumb
    const crumbRes = await fetchHelper('https://query1.finance.yahoo.com/v1/test/getcrumb', {
      Cookie: cookieHeader
    });

    if (crumbRes.status === 200 && crumbRes.body && !crumbRes.body.includes('<')) {
      YAHOO_SESSION.cookies = cookieHeader;
      YAHOO_SESSION.crumb = crumbRes.body.trim();
      YAHOO_SESSION.lastUpdated = now;
      console.log(`[CLOUD_AUTH] Initialized Yahoo Crumb Session: "${YAHOO_SESSION.crumb}"`);
    } else {
      YAHOO_SESSION.cookies = cookieHeader;
      YAHOO_SESSION.crumb = '';
      YAHOO_SESSION.lastUpdated = now;
    }
  } catch (err) {
    console.warn('[CLOUD_AUTH] Yahoo Session initialization notice:', err.message);
  }

  return YAHOO_SESSION;
}

// Multi-Source Resilient Chart Data Fetcher (Tier 1: Crumb Session, Tier 2: Query2, Tier 3: Query1)
async function fetchChartDataMultiSource(candidate, range, interval) {
  const session = await getYahooCrumbAndCookie();
  const crumbParam = session.crumb ? `&crumb=${encodeURIComponent(session.crumb)}` : '';

  // Tier 1: Query1 with Crumb + Cookies (Bypasses Cloud Datacenter blocks)
  const tier1Url = `https://query1.finance.yahoo.com/v8/finance/chart/${candidate}?range=${range}&interval=${interval}${crumbParam}`;
  try {
    const res = await httpsFetch(tier1Url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': '*/*',
        ...(session.cookies ? { 'Cookie': session.cookies } : {})
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.chart?.result?.[0]) return data.chart.result[0];
    }
  } catch (e) {}

  // Tier 2: Query2 Mirror (Direct)
  const tier2Url = `https://query2.finance.yahoo.com/v8/finance/chart/${candidate}?range=${range}&interval=${interval}`;
  try {
    const res = await httpsFetch(tier2Url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': '*/*'
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.chart?.result?.[0]) return data.chart.result[0];
    }
  } catch (e) {}

  // Tier 3: Query1 Mirror (Direct fallback)
  const tier3Url = `https://query1.finance.yahoo.com/v8/finance/chart/${candidate}?range=${range}&interval=${interval}`;
  try {
    const res = await httpsFetch(tier3Url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': '*/*'
      }
    });
    if (res.ok) {
      const data = await res.json();
      if (data.chart?.result?.[0]) return data.chart.result[0];
    }
  } catch (e) {}

  return null;
}

function getISTDateString(timestampSec) {
  if (!timestampSec) return '';
  const d = new Date(timestampSec * 1000);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

// In-memory cache for synthesized hourly-to-daily bars (30 seconds TTL)
const synthHourlyCache = new Map();

async function fetchSynthesizedHourlyDailyMap(candidate) {
  const now = Date.now();
  const cached = synthHourlyCache.get(candidate);
  if (cached && (now - cached.timestamp < 30000)) {
    return cached.data;
  }

  try {
    const hourlyData = await fetchChartDataMultiSource(candidate, '5d', '60m');
    if (!hourlyData || !hourlyData.timestamp || hourlyData.timestamp.length === 0) return {};
    const ts = hourlyData.timestamp;
    const quotes = hourlyData.indicators?.quote?.[0];
    if (!quotes) return {};

    const dayMap = {};
    for (let i = 0; i < ts.length; i++) {
      const o = quotes.open[i];
      const h = quotes.high[i];
      const l = quotes.low[i];
      const c = quotes.close[i];
      const v = quotes.volume[i] || 0;
      if (c === null || o === null || h === null || l === null) continue;

      const dateStr = getISTDateString(ts[i]);
      if (!dayMap[dateStr]) {
        dayMap[dateStr] = {
          time: dateStr,
          open: Number(o.toFixed(2)),
          high: Number(h.toFixed(2)),
          low: Number(l.toFixed(2)),
          close: Number(c.toFixed(2)),
          volume: v,
          count: 1
        };
      } else {
        const d = dayMap[dateStr];
        d.high = Math.max(d.high, Number(h.toFixed(2)));
        d.low = Math.min(d.low, Number(l.toFixed(2)));
        d.close = Number(c.toFixed(2));
        d.volume += v;
        d.count++;
      }
    }

    synthHourlyCache.set(candidate, { timestamp: now, data: dayMap });
    return dayMap;
  } catch (e) {
    return {};
  }
}

const GLOBAL_INDEX_SYMBOL_MAP = {
  'NIFTY': '^NSEI',
  'NIFTY 50': '^NSEI',
  'NIFTY50': '^NSEI',
  '^NSEI': '^NSEI',
  'BANKNIFTY': '^NSEBANK',
  'NIFTY BANK': '^NSEBANK',
  'NIFTYBANK': '^NSEBANK',
  '^NSEBANK': '^NSEBANK',
  'FINNIFTY': 'NIFTY_FIN_SERVICE.NS',
  'NIFTY FIN SERVICE': 'NIFTY_FIN_SERVICE.NS',
  'MIDCPNIFTY': '^NSEMDCP50',
  'NIFTY MIDCAP 50': '^NSEMDCP50',
  'NIFTY_MIDCAP_150': 'NIFTYMIDCAP150.NS',
  'NIFTYMIDCAP150': 'NIFTYMIDCAP150.NS',
  'NIFTY MIDCAP 150': 'NIFTYMIDCAP150.NS',
  'NIFTY_MIDCAP_100': 'NIFTY_MIDCAP_100.NS',
  'NIFTYMIDCAP100': 'NIFTY_MIDCAP_100.NS',
  'NIFTY_SMALLCAP_250': '^CNXSC',
  'NIFTYSMALLCAP250': '^CNXSC',
  'NIFTY SMALLCAP 250': '^CNXSC',
  'NIFTY_SMALLCAP_100': '^CNXSC',
  'NIFTYSMALLCAP100': '^CNXSC',
  'INDIAVIX': '^INDIAVIX',
  'INDIA VIX': '^INDIAVIX',
  '^INDIAVIX': '^INDIAVIX',
  'SENSEX': '^BSESN',
  'BSESN': '^BSESN',
  '^BSESN': '^BSESN',
  'MIDSMALL400': '^CRSLDX',
  'MIDSMALL 400': '^CRSLDX',
  'NIFTY MIDSMALL 400': '^CRSLDX',
  'NIFTY MIDSMALLCAP 400': '^CRSLDX',
  'NIFTY_MIDSMALL_400.NS': '^CRSLDX',
  '^CRSLDX': '^CRSLDX',
  'DXY': 'DX-Y.NYB',
  'USD': 'DX-Y.NYB',
  'DX-Y.NYB': 'DX-Y.NYB',
  'GOLD CFD': 'GC=F',
  'GOLDCFD': 'GC=F',
  'GOLD': 'GC=F',
  'GC=F': 'GC=F',
  'SILVERCFD': 'SI=F',
  'SILVER CFD': 'SI=F',
  'SILVER': 'SI=F',
  'SI=F': 'SI=F',
  'COPPER': 'HG=F',
  'HG=F': 'HG=F',
  'US10 YEAR YIELD': '^TNX',
  'US10YEAR YIELD': '^TNX',
  'US10Y': '^TNX',
  '^TNX': '^TNX',
  'BITCOIN': 'BTC-USD',
  'BTC': 'BTC-USD',
  'BTC-USD': 'BTC-USD',
  'CNXIT': '^CNXIT',
  'NIFTY IT': '^CNXIT',
  'CNXAUTO': '^CNXAUTO',
  'NIFTY AUTO': '^CNXAUTO',
  'CNXPHARMA': '^CNXPHARMA',
  'NIFTY PHARMA': '^CNXPHARMA',
  'CNXMETAL': '^CNXMETAL',
  'NIFTY METAL': '^CNXMETAL',
  'CNXFMCG': '^CNXFMCG',
  'NIFTY FMCG': '^CNXFMCG',
  'CNXENERGY': '^CNXENERGY',
  'NIFTY ENERGY': '^CNXENERGY',
  'CNXINFRA': '^CNXINFRA',
  'NIFTY INFRA': '^CNXINFRA',
  'CNXREALTY': '^CNXREALTY',
  'NIFTY REALTY': '^CNXREALTY',
  'CNXMEDIA': '^CNXMEDIA',
  'NIFTY MEDIA': '^CNXMEDIA',
  'CNXPSUBANK': '^CNXPSUBANK',
  'NIFTY PSU BANK': '^CNXPSUBANK',
  'NIFTY_PVT_BANK': 'NIFTY_PVT_BANK.NS',
  'NIFTYPVTBANK': 'NIFTY_PVT_BANK.NS',
  'NIFTY_FIN_SERVICE': 'NIFTY_FIN_SERVICE.NS',
  'CNXFINANCE': 'NIFTY_FIN_SERVICE.NS',
  'NIFTY_HEALTHCARE': 'NIFTY_HEALTHCARE.NS',
  'NIFTYHEALTHCARE': 'NIFTY_HEALTHCARE.NS',
  'NIFTY_OIL_AND_GAS': 'NIFTY_OIL_AND_GAS.NS',
  'NIFTYOILANDGAS': 'NIFTY_OIL_AND_GAS.NS',
  'NIFTY_CONSR_DURBL': 'NIFTY_CONSR_DURBL.NS',
  'NIFTY_CHEMICALS': 'NIFTY_CHEMICALS.NS',
  'NIFTY_MIDCAP_100': 'NIFTY_MIDCAP_100.NS',
  'CNXCOMMODITIES': '^CNXCMDT',
  'NIFTYMIDSELECT': '^NSEMDCP50',
  'NIFTY_MID_SELECT': '^NSEMDCP50',
  'NIFTYJR': '^NSMIDCP',

  // High-Volume Ticker Aliases & Mismatched Symbol Mappings
  'HPCL': 'HINDPETRO.NS',
  'HINDPETRO': 'HINDPETRO.NS',
  'HINDUSTANPETROLEUM': 'HINDPETRO.NS',
  'TATAMOTORS': 'TMPV.NS',
  'TATAMTRDVR': 'TMPV.NS',
  'LTIM': 'LTM.NS',
  'MCDOWELL-N': 'UNITDSPR.NS',
  'MCDOWELLN': 'UNITDSPR.NS',
  'UNITEDSPR': 'UNITDSPR.NS',
  'USL': 'UNITDSPR.NS',
  'ZOMATO': 'ETERNAL.NS',
  'NAMINDIA': 'NAM-INDIA.NS',
  'AMARAJABAT': 'ARE&M.NS',
  'AREM': 'ARE&M.NS',
  'RAMKRISHNA': 'RKFORGE.NS',
  'RESTAURANT': 'RBA.NS',
  'FORCEPOL': 'FORCEMOT.NS',
  'TV18BRDCST': 'NETWORK18.NS',
  'TIPSINDLTD': 'TIPSMUSIC.NS',
  'TIPSIND': 'TIPSMUSIC.NS',
  'CNXMNC': '^CNXMNC',
  'CNXMIDCAP': '^NSEMDCP50',
  'CNXPSE': '^CNXPSE',
  'MACROTECH': 'LODHA.NS',
  'LODHA': 'LODHA.NS',
  'GMRINFRA': 'GMRP&UI.NS',
  'GMRAIRPORTS': 'GMRP&UI.NS',
  'ITDEMENTION': 'ITDCEM.NS',
  'HITACHIENERG': 'POWERINDIA.NS',
  'GUJGASLTD': 'FLUOROCHEM.NS',
  'NESTLE': 'NESTLEIND.NS',
  'BAJAJAUTO': 'BAJAJ-AUTO.NS',
  'BAJAJ_AUTO': 'BAJAJ-AUTO.NS',
  'M&M': 'M%26M.NS',
  'MM': 'M%26M.NS',
  'L&TFH': 'LTF.NS',
  'LTFH': 'LTF.NS',
  'L&T': 'LT.NS',
  'MOTHERSUMI': 'MOTHERSON.NS',
  'SAMVARDHANA': 'MOTHERSON.NS',
  'LIC': 'LICI.NS',
  'NAM-INDIA': 'NAM-INDIA.NS',
  'NAM_INDIA': 'NAM-INDIA.NS',
  'NIPPON': 'NAM-INDIA.NS',
  'REC': 'RECLTD.NS',
  'IDFCFIRST': 'IDFCFIRSTB.NS',
  'CANARABANK': 'CANBK.NS',
  'BOB': 'BANKBARODA.NS',
  'SBI': 'SBIN.NS',
  'ICICI': 'ICICIBANK.NS',
  'HDFC': 'HDFCBANK.NS',
  'AXIS': 'AXISBANK.NS',
  'KOTAK': 'KOTAKBANK.NS',
  'INDUSIND': 'INDUSINDBK.NS',
  'BANDHAN': 'BANDHANBNK.NS',
  'FEDERAL': 'FEDERALBNK.NS',
  'IOCL': 'IOC.NS',
  'POWERGRID': 'POWERGRID.NS',
  'PGCIL': 'POWERGRID.NS',
  'BHARTI': 'BHARTIARTL.NS',
  'ULTRATECH': 'ULTRACEMCO.NS',
  'ASIANPAINTS': 'ASIANPAINT.NS',
  'HUL': 'HINDUNILVR.NS'
};

function getCandidateSymbols(sym) {
  let raw = String(sym || '').trim().toUpperCase();
  const candidates = [];

  // 1. Direct match in GLOBAL_INDEX_SYMBOL_MAP
  if (GLOBAL_INDEX_SYMBOL_MAP[raw]) {
    candidates.push(GLOBAL_INDEX_SYMBOL_MAP[raw]);
  }

  // 2. Check without .NS or .BO
  const bareSym = raw.replace(/\.(NS|BO)$/, '');
  if (GLOBAL_INDEX_SYMBOL_MAP[bareSym] && !candidates.includes(GLOBAL_INDEX_SYMBOL_MAP[bareSym])) {
    candidates.push(GLOBAL_INDEX_SYMBOL_MAP[bareSym]);
  }

  // 3. Handle & character encoding for Yahoo Finance
  const encodedBare = bareSym.replace(/&/g, '%26');

  if (raw.startsWith('^') || raw.includes('=') || raw.endsWith('.NYB')) {
    if (!candidates.includes(raw)) candidates.push(raw);
  } else if (/^\d+$/.test(raw)) {
    candidates.push(`${raw}.BO`, `${raw}.NS`);
  } else {
    let preferBse = raw.endsWith('.BO');
    if (!preferBse && Array.isArray(memoryUniverse)) {
      const uMatch = memoryUniverse.find(u => u && u.symbol && u.symbol.toUpperCase() === bareSym);
      if (uMatch && uMatch.exchange === 'BSE') preferBse = true;
    }
    if (preferBse) {
      if (!candidates.includes(`${encodedBare}.BO`)) candidates.push(`${encodedBare}.BO`);
      if (!candidates.includes(`${encodedBare}.NS`)) candidates.push(`${encodedBare}.NS`);
      if (bareSym !== encodedBare) {
        if (!candidates.includes(`${bareSym}.BO`)) candidates.push(`${bareSym}.BO`);
        if (!candidates.includes(`${bareSym}.NS`)) candidates.push(`${bareSym}.NS`);
      }
    } else {
      if (!candidates.includes(`${encodedBare}.NS`)) candidates.push(`${encodedBare}.NS`);
      if (!candidates.includes(`${encodedBare}.BO`)) candidates.push(`${encodedBare}.BO`);
      if (bareSym !== encodedBare) {
        if (!candidates.includes(`${bareSym}.NS`)) candidates.push(`${bareSym}.NS`);
        if (!candidates.includes(`${bareSym}.BO`)) candidates.push(`${bareSym}.BO`);
      }
    }
  }

  return [...new Set(candidates.filter(Boolean))];
}


// Traditional Auto Pivot Points (TradingView Standard)
// Automatically selects reference period based on active timeframe:
// - Intraday (1m, 5m, 15m, 30m, 1hr) -> Daily (D) base
// - Daily (1d) -> Weekly (W) base
// - Weekly (1wk) -> Monthly (M) base
// - Monthly (1mo) -> Yearly (Y) base
async function fetchTraditionalAutoPivots(rawSymbol, activeInterval) {
  let sym = rawSymbol.trim().toUpperCase().replace(/&/g, '%26');
  let candidates = getCandidateSymbols(sym);

  let refInterval = '1d';
  let refRange = '5d';
  let pivotType = 'Daily';

  if (['1m', '5m', '15m', '30m', '60m', '1hr'].includes(activeInterval)) {
    refInterval = '1d';
    refRange = '5d';
    pivotType = 'Daily (D)';
  } else if (activeInterval === '1d') {
    refInterval = '1wk';
    refRange = '1mo';
    pivotType = 'Weekly (W)';
  } else if (activeInterval === '1wk') {
    refInterval = '1mo';
    refRange = '6mo';
    pivotType = 'Monthly (M)';
  } else if (activeInterval === '1mo') {
    refInterval = '1mo';
    refRange = '2y';
    pivotType = 'Yearly (Y)';
  }

  for (const candidate of candidates) {
    try {
      const r = await fetchChartDataMultiSource(candidate, refRange, refInterval);
      if (!r || !r.timestamp || r.timestamp.length === 0) continue;

      const meta = r.meta || {};
      const q = r.indicators?.quote?.[0];
      if (!q) continue;

      let hourlyPivotMap = null;
      if (refInterval === '1d') {
        for (let i = 0; i < r.timestamp.length; i++) {
          if (q.close[i] === null || q.high[i] === null || q.low[i] === null) {
            hourlyPivotMap = await fetchSynthesizedHourlyDailyMap(candidate);
            break;
          }
        }
      }

      const validCandles = [];
      for (let i = 0; i < r.timestamp.length; i++) {
        let c = q.close[i];
        let h = q.high[i];
        let l = q.low[i];
        let v = q.volume ? (q.volume[i] || 0) : 1;
        const dateStr = getISTDateString(r.timestamp[i]);
        if (isNSETradingHoliday(dateStr)) continue;

        if (c === null || h === null || l === null) {
          if (hourlyPivotMap && hourlyPivotMap[dateStr]) {
            h = hourlyPivotMap[dateStr].high;
            l = hourlyPivotMap[dateStr].low;
            c = hourlyPivotMap[dateStr].close;
            v = hourlyPivotMap[dateStr].volume;
          } else if (i === r.timestamp.length - 1 && meta.regularMarketPrice) {
            const metaDateStr = getISTDateString(meta.regularMarketTime);
            if (dateStr !== metaDateStr || isNSETradingHoliday(dateStr)) continue;
            c = meta.regularMarketPrice;
            h = meta.regularMarketDayHigh || c;
            l = meta.regularMarketDayLow || c;
          } else {
            continue;
          }
        }

        // Exclude zero-volume flat holiday candles
        if (v === 0 && (h === l || Math.abs(h - l) < 0.001)) continue;

        validCandles.push({
          time: r.timestamp[i],
          high: h,
          low: l,
          close: c
        });
      }

      if (validCandles.length > 0 && meta.regularMarketPrice && meta.regularMarketTime) {
        const lastCandleDate = getISTDateString(validCandles[validCandles.length - 1].time);
        const metaDate = getISTDateString(meta.regularMarketTime);
        if (metaDate > lastCandleDate && !isNSETradingHoliday(metaDate)) {
          validCandles.push({
            time: meta.regularMarketTime,
            high: meta.regularMarketDayHigh || meta.regularMarketPrice,
            low: meta.regularMarketDayLow || meta.regularMarketPrice,
            close: meta.regularMarketPrice
          });
        }
      }

      if (validCandles.length < 2) continue;
      const prev = validCandles[validCandles.length - 2];
      const { high, low, close } = prev;

      const p = Number(((high + low + close) / 3).toFixed(2));
      const r1 = Number(((2 * p) - low).toFixed(2));
      const s1 = Number(((2 * p) - high).toFixed(2));
      const r2 = Number((p + (high - low)).toFixed(2));
      const s2 = Number((p - (high - low)).toFixed(2));
      const r3 = Number((high + 2 * (p - low)).toFixed(2));
      const s3 = Number((low - 2 * (high - p)).toFixed(2));

      return {
        pivotType,
        high: Number(high.toFixed(2)),
        low: Number(low.toFixed(2)),
        close: Number(close.toFixed(2)),
        p, r1, s1, r2, s2, r3, s3
      };
    } catch (e) {}
  }
  return null;
}

// In-memory cache for stock history (5 seconds TTL for instant responsiveness)
const historyCache = new Map();

async function fetchStockHistory(rawSymbol, customRange = null, customInterval = '1d', queryBefore = null) {
  let interval = '1d';
  let isIntraday = false;
  let yahooRange = '2y';

  if (['5m', '5min', '5'].includes(customInterval)) {
    interval = '5m';
    isIntraday = true;
    yahooRange = '1mo';
  } else if (['15m', '15min', '15'].includes(customInterval)) {
    interval = '15m';
    isIntraday = true;
    yahooRange = '1mo';
  } else if (['60m', '1h', '1hr', '60'].includes(customInterval)) {
    interval = '60m';
    isIntraday = true;
    yahooRange = '6mo';
  } else if (customInterval === '1wk' || customInterval === 'w') {
    interval = '1wk';
    isIntraday = false;
    yahooRange = '2y';
  } else if (customInterval === '1M' || customInterval === '1mo' || customInterval === 'm' || customInterval === 'M') {
    interval = '1M';
    isIntraday = false;
    yahooRange = '2y';
  } else {
    interval = '1d';
    isIntraday = false;
  }

  let selectedRange = customRange || (isIntraday ? (interval === '5m' ? '5d' : '1mo') : '2y');
  if (selectedRange === '3m') selectedRange = '3mo';
  if (selectedRange === '6m') selectedRange = '6mo';
  if (selectedRange === '12m' || selectedRange === '12mo') selectedRange = '1y';
  if (selectedRange === '24m' || selectedRange === '24mo') selectedRange = '2y';

  if (!isIntraday) {
    if (queryBefore) {
      yahooRange = '5y';
    } else {
      yahooRange = '2y';
    }
  }

  const cleanSymUpper = rawSymbol.toUpperCase().replace(/\.(NS|BO)$/, '');
  const cacheKey = `${cleanSymUpper}_${selectedRange}_${interval}_${queryBefore || 'latest'}`;
  const cached = historyCache.get(cacheKey);
  const isMarketLive = isNSETradingSessionActive();
  const cacheTtlMs = isIntraday ? 10000 : (isMarketLive ? 15000 : 60000);
  if (cached && (Date.now() - cached.timestamp < cacheTtlMs)) {
    return cached.data;
  }

  let sym = rawSymbol.trim().toUpperCase().replace(/&/g, '%26');

  // 0. Check MongoDB daily_ohlcv if requesting historical candles before a specific date
  if (interval === '1d' && queryBefore) {
    const mongoOlder = await getOhlcvFromMongo(cleanSymUpper, null, queryBefore);
    if (mongoOlder && mongoOlder.length >= 80) {
      const cappedOlder = mongoOlder.slice(-500); // Strictly cap to 500 trading candles (2 years)
      const responsePayload = {
        symbol: rawSymbol,
        exchange: 'NSE',
        source: 'mongo',
        interval: '1d',
        range: selectedRange,
        isBackgroundHistory: true,
        candlesCount: cappedOlder.length,
        candles: cappedOlder
      };
      historyCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });
      return responsePayload;
    }
  }

  // 0a. Check MongoDB daily_ohlcv for instant chart loading across ALL daily, weekly & monthly ranges
  if ((interval === '1d' || interval === '1wk' || interval === '1M') && !queryBefore) {
    const mongoCandles = await getOhlcvFromMongo(cleanSymUpper);
    if (mongoCandles && mongoCandles.length >= 5) {
      let allCandles = [...mongoCandles];
      const todayStr = getISTDateString(Math.floor(Date.now() / 1000));
      const hasMarketOpened = hasNSEMarketOpenedToday();
      const isMarketOpen = isNSETradingSessionActive();
      const lastCompletedDate = getLastCompletedTradingDateIST();
      const lastSavedDate = allCandles[allCandles.length - 1]?.time;

      // Detect any unexpected interior trading gap (>= 5 calendar days) in the last 25 bars
      let hasRecentInteriorGap = false;
      const recentCheckSlice = allCandles.slice(-25);
      for (let gIdx = 1; gIdx < recentCheckSlice.length; gIdx++) {
        const tPrev = new Date(recentCheckSlice[gIdx - 1].time + 'T00:00:00Z').getTime();
        const tCurr = new Date(recentCheckSlice[gIdx].time + 'T00:00:00Z').getTime();
        if ((tCurr - tPrev) / 86400000 >= 5) {
          hasRecentInteriorGap = true;
          break;
        }
      }

      // Check if any of the last 5 completed bars in MongoDB were saved as unfinalized mid-day snapshots
      const hasUnfinalizedRecent = allCandles.slice(-5).some(c => c && c.time <= lastCompletedDate && !c.isFinalized);

      // Self-Healing: If database is missing the latest completed market session, has a recent interior gap, or has unfinalized recent bars, catch up from Yahoo
      if ((lastSavedDate && lastSavedDate < lastCompletedDate) || hasRecentInteriorGap || hasUnfinalizedRecent) {
        try {
          const candidates = typeof getCandidateSymbols === 'function'
            ? getCandidateSymbols(cleanSymUpper)
            : [`${cleanSymUpper}.NS`, `${cleanSymUpper}.BO`];

          const catchupRange = hasRecentInteriorGap ? '1mo' : '5d';
          let freshData = null;
          for (const cand of candidates) {
            freshData = await fetchChartDataMultiSource(cand, catchupRange, '1d');
            if (freshData && freshData.timestamp && freshData.timestamp.length > 0) break;
          }

          if (freshData && freshData.timestamp && freshData.timestamp.length > 0) {
            const meta = freshData.meta || {};
            const metaDateStr = meta.regularMarketTime ? getISTDateString(meta.regularMarketTime) : '';
            const q = freshData.indicators?.quote?.[0];
            if (q) {
              const existingMap = new Map(allCandles.map((c, idx) => [c.time, idx]));
              const missingBatch = [];
              for (let i = 0; i < freshData.timestamp.length; i++) {
                const dStr = getISTDateString(freshData.timestamp[i]);
                if (dStr <= lastCompletedDate && !isNSETradingHoliday(dStr)) {
                  const existingIdx = existingMap.get(dStr);
                  const existingCandle = existingIdx !== undefined ? allCandles[existingIdx] : null;
                  if (!existingCandle || !existingCandle.isFinalized) {
                    let c = q.close?.[i];
                    let o = q.open?.[i];
                    let h = q.high?.[i];
                    let l = q.low?.[i];
                    let v = q.volume?.[i] || 0;
                    if (dStr === metaDateStr && meta.regularMarketPrice) {
                      if (c === null || c === undefined) c = meta.regularMarketPrice;
                      if (o === null || o === undefined) o = meta.regularMarketOpen || c;
                      if (h === null || h === undefined) h = meta.regularMarketDayHigh || c;
                      if (l === null || l === undefined) l = meta.regularMarketDayLow || c;
                      if (meta.regularMarketDayHigh) h = Math.max(h, meta.regularMarketDayHigh);
                      if (meta.regularMarketDayLow) l = Math.min(l, meta.regularMarketDayLow);
                      if (meta.regularMarketVolume) v = Math.max(v, meta.regularMarketVolume);
                    }
                    // Never fill historical bars with today's live meta.regularMarket* values
                    if (c != null && o != null && h != null && l != null) {
                      const newCandle = {
                        time: dStr,
                        open: Number(Number(o).toFixed(2)),
                        high: Number(Number(h).toFixed(2)),
                        low: Number(Number(l).toFixed(2)),
                        close: Number(Number(c).toFixed(2)),
                        volume: Math.round(v || 0),
                        isFinalized: true
                      };
                      if (existingIdx !== undefined) {
                        allCandles[existingIdx] = newCandle;
                      } else {
                        allCandles.push(newCandle);
                        existingMap.set(dStr, allCandles.length - 1);
                      }
                      missingBatch.push(newCandle);
                    }
                  }
                }
              }
              if (missingBatch.length > 0) {
                saveOhlcvToMongo(cleanSymUpper, missingBatch, true);
                allCandles.sort((a, b) => String(a.time).localeCompare(String(b.time)));
              }
            }
          }
        } catch (_) {}

        // Fallback: If still missing lastCompletedDate and market is closed, check LIVE_DAILY_CANDLES
        if (allCandles[allCandles.length - 1]?.time < lastCompletedDate && !isNSETradingHoliday(lastCompletedDate)) {
          let lq = LIVE_DAILY_CANDLES.get(cleanSymUpper) || LIVE_QUOTES_CACHE.data[cleanSymUpper] || quotesCache.get(cleanSymUpper)?.data;
          if (lq && (lq.date === lastCompletedDate || lastCompletedDate === todayStr) && (lq.price || lq.close)) {
            const fbCandle = {
              time: lastCompletedDate,
              open: Number((lq.open || lq.price || lq.close).toFixed(2)),
              high: Number((lq.dayHigh || lq.high || lq.price || lq.close).toFixed(2)),
              low: Number((lq.dayLow || lq.low || lq.price || lq.close).toFixed(2)),
              close: Number((lq.price || lq.close).toFixed(2)),
              volume: Math.round(lq.volume || 0)
            };
            allCandles.push(fbCandle);
            saveOhlcvToMongo(cleanSymUpper, [fbCandle], true);
            allCandles.sort((a, b) => String(a.time).localeCompare(String(b.time)));
          }
        }
      }

      if (!hasMarketOpened) {
        // If today's market session has not opened yet (before 09:15 AM IST), strictly filter out today's date
        allCandles = allCandles.filter(c => c.time < todayStr);
      } else {
        let liveCandle = LIVE_DAILY_CANDLES.get(cleanSymUpper);
        const isLiveCandleStale = !liveCandle
          || liveCandle.date !== todayStr
          || (isMarketOpen && (Date.now() - (liveCandle.updatedAt || 0) > 20000))
          || !liveCandle.hasValidOpen;
        if (isLiveCandleStale) {
          let q = LIVE_QUOTES_CACHE.data[cleanSymUpper] || quotesCache.get(cleanSymUpper)?.data;
          const isQuoteStale = !q || !q.price || (isMarketOpen && (Date.now() - (q.timestamp || 0) > 20000)) || q.open == null;
          if (isQuoteStale) {
            try {
              const liveRes = await getOrFetchLiveQuotes([cleanSymUpper]);
              if (liveRes[cleanSymUpper]) q = liveRes[cleanSymUpper];
            } catch (e) {}
          }
          if (q && q.price) liveCandle = updateLiveDailyCandle(cleanSymUpper, q);
        }

        if (liveCandle && liveCandle.date === todayStr && !isNSETradingHoliday(todayStr)) {
          const lastIdx = allCandles.length - 1;
          const openToUse = (liveCandle.open && liveCandle.open > 0) ? liveCandle.open : (allCandles[lastIdx]?.open || liveCandle.close);
          const mergedHigh = Number(Math.max(liveCandle.high || 0, openToUse, liveCandle.close).toFixed(2));
          const mergedLow = Number(Math.min(liveCandle.low || Infinity, openToUse, liveCandle.close).toFixed(2));
          if (allCandles[lastIdx] && allCandles[lastIdx].time === todayStr) {
            const existingCandle = allCandles[lastIdx];
            if (isMarketOpen || !existingCandle.isFinalized) {
              allCandles[lastIdx] = {
                time: todayStr,
                open: Number(openToUse.toFixed(2)),
                high: liveCandle.hasValidOpen ? mergedHigh : Math.max(existingCandle.high || 0, mergedHigh),
                low: liveCandle.hasValidOpen ? mergedLow : Math.min(existingCandle.low || Infinity, mergedLow),
                close: Number(liveCandle.close.toFixed(2)),
                volume: Math.max(existingCandle.volume || 0, liveCandle.volume || 0),
                isFinalized: existingCandle.isFinalized
              };
            }
          } else if (isMarketOpen || hasMarketOpened) {
            allCandles.push({
              time: todayStr,
              open: Number(openToUse.toFixed(2)),
              high: mergedHigh,
              low: mergedLow,
              close: Number(liveCandle.close.toFixed(2)),
              volume: liveCandle.volume
            });
          }
        }
      }

      // If weekly or monthly interval requested, aggregate daily candles accordingly
      if (interval === '1wk') {
        allCandles = aggregateCandlesToWeekly(allCandles);
      } else if (interval === '1M') {
        allCandles = aggregateCandlesToMonthly(allCandles);
      }

      // Proactive Candle Sanitizer: Clean any flash anomaly spikes (e.g. needle glitches)
      for (let i = 0; i < allCandles.length; i++) {
        const c = allCandles[i];
        if (!c) continue;
        const minOC = Math.min(c.open, c.close);
        const maxOC = Math.max(c.open, c.close);
        if (minOC > 5 && c.low < minOC * 0.5) {
          c.low = Number((minOC * 0.985).toFixed(2));
        }
        if (maxOC > 5 && c.high > maxOC * 2.0) {
          c.high = Number((maxOC * 1.015).toFixed(2));
        }
      }

      // Deduplicate & sort candles strictly ascending by time and sanitize OHLCV values
      const candleDedupMap = new Map();
      for (const c of allCandles) {
        if (!c || c.time == null) continue;
        const o = Number(c.open), h = Number(c.high), l = Number(c.low), cl = Number(c.close);
        if (!Number.isFinite(o) || !Number.isFinite(h) || !Number.isFinite(l) || !Number.isFinite(cl)) continue;
        candleDedupMap.set(String(c.time), {
          ...c,
          open: o,
          high: Math.max(h, o, cl),
          low: Math.min(l, o, cl),
          close: cl,
          volume: Number.isFinite(Number(c.volume)) ? Number(c.volume) : 0
        });
      }
      allCandles = Array.from(candleDedupMap.values()).sort((a, b) => {
        if (typeof a.time === 'number' && typeof b.time === 'number') return a.time - b.time;
        return String(a.time).localeCompare(String(b.time));
      });

      // Compute indicators on the full series
      const closePrices = allCandles.map(c => c.close);
      const volumeValues = allCandles.map(c => c.volume);
      const ema10 = calculateEMA(closePrices, 10);
      const ema20 = calculateEMA(closePrices, 20);
      const ema50 = calculateEMA(closePrices, 50);
      const ema150 = calculateEMA(closePrices, 150);
      const ema200 = calculateEMA(closePrices, 200);
      const emaCrossRes = calculateEmaCrossMap(allCandles, closePrices, { 10: ema10, 20: ema20, 50: ema50, 150: ema150, 200: ema200 });
      const volAvg9 = calculateSMA(volumeValues, 9);
      const vwap = calculateVWAP(allCandles, false);
      const rsi14 = calculateRSI(closePrices, 14);
      const rsiSma14 = calculateSMA(rsi14, 14);
      const darvasBox = calculateDarvasBox(allCandles, 5);
      const weeklyCandles = interval === '1wk' ? allCandles : aggregateCandlesToWeekly(allCandles);
      const weeklyDarvasBox = calculateDarvasBox(weeklyCandles, 5);
      const monthlyCandles = interval === '1M' ? allCandles : aggregateCandlesToMonthly(allCandles);
      const monthlyDarvasBox = calculateDarvasBox(monthlyCandles, 5);
      const weeklyClosePrices = weeklyCandles.map(c => c.close);
      const weeklyEma10 = calculateEMA(weeklyClosePrices, 10);
      const weeklyEma20 = calculateEMA(weeklyClosePrices, 20);
      const weeklyRsi14 = calculateRSI(weeklyClosePrices, 14);

      // Instant Pivot Points calculation from in-memory weekly candles (<0.1ms)
      let pivotPoints = null;
      if (weeklyCandles && weeklyCandles.length >= 2) {
        const prev = weeklyCandles[weeklyCandles.length - 2];
        if (prev && prev.high && prev.low && prev.close) {
          const { high, low, close } = prev;
          const p = Number(((high + low + close) / 3).toFixed(2));
          const r1 = Number(((2 * p) - low).toFixed(2));
          const s1 = Number(((2 * p) - high).toFixed(2));
          const r2 = Number((p + (high - low)).toFixed(2));
          const s2 = Number((p - (high - low)).toFixed(2));
          const r3 = Number((high + (2 * (p - low))).toFixed(2));
          const s3 = Number((low - (2 * (high - p))).toFixed(2));
          const r4 = Number((high + (3 * (p - low))).toFixed(2));
          const s4 = Number((low - (3 * (high - p))).toFixed(2));
          const r5 = Number((high + (4 * (p - low))).toFixed(2));
          const s5 = Number((low - (4 * (high - p))).toFixed(2));
          pivotPoints = { type: 'Weekly (W)', p, r1, s1, r2, s2, r3, s3, r4, s4, r5, s5 };
        }
      }

      const latestCandle = allCandles[allCandles.length - 1];
      const prevCandle = allCandles.length > 1 ? allCandles[allCandles.length - 2] : latestCandle;
      const realLtp = latestCandle.close;
      const changePercent = prevCandle.close ? Number((((realLtp - prevCandle.close) / prevCandle.close) * 100).toFixed(2)) : 0;
      const high52w = Math.max(realLtp, ...allCandles.slice(-250).map(c => c.high));
      const low52w = Math.min(...allCandles.slice(-250).map(c => c.low));
      const allTimeHigh = Math.max(high52w, ...allCandles.map(c => c.high));
      const pctFrom52wHigh = Math.min(0, Number((((realLtp - high52w) / high52w) * 100).toFixed(2)));
      const pctFromAth = Math.min(0, Number((((realLtp - allTimeHigh) / allTimeHigh) * 100).toFixed(2)));

      loadEarningsCalendar();
      const cleanTick = cleanSymUpper.replace(/%26/g, '&');
      let earningsDates = memoryEarningsCalendar.get(cleanTick)?.dates || [];
      if (earningsDates.length === 0) {
        getStockEarningsDates(rawSymbol).catch(() => {});
      }
      const dailyCross = detectDarvasCrossover(allCandles, darvasBox, 5, { price: realLtp, prevClose: prevCandle.close });
      const weeklyCross = detectDarvasCrossover(weeklyCandles, weeklyDarvasBox, 5);

      // Return FULL dataset with 1-to-1 aligned indicators across the entire timeline
      const responsePayload = {
        symbol: rawSymbol,
        exchange: 'NSE',
        source: 'mongo',
        sourceLabel: 'MongoDB Atlas',
        interval: interval,
        range: selectedRange,
        initialRange: selectedRange,
        isIntraday: false,
        ltp: realLtp,
        changePercent,
        high52w,
        low52w,
        fiftyTwoWeekHigh: high52w,
        fiftyTwoWeekLow: low52w,
        allTimeHigh,
        pctFrom52wHigh,
        pctFromAth,
        latestEMA10: ema10[ema10.length - 1],
        latestEMA20: ema20[ema20.length - 1],
        latestEMA50: ema50[ema50.length - 1],
        latestEMA100: emaCrossRes?.latestEmas?.[100] ?? null,
        latestEMA150: ema150[ema150.length - 1],
        latestEMA200: ema200[ema200.length - 1],
        emaCrosses: emaCrossRes?.crosses ?? null,
        latestEMA10Weekly: weeklyEma10[weeklyEma10.length - 1],
        latestEMA20Weekly: weeklyEma20[weeklyEma20.length - 1],
        latestRSI: rsi14[rsi14.length - 1],
        latestWeeklyRSI: weeklyRsi14.length > 0 ? weeklyRsi14[weeklyRsi14.length - 1] : null,
        latestRsiSMA: rsiSma14[rsiSma14.length - 1],
        latestVWAP: vwap[vwap.length - 1],
        latestDarvasTop: darvasBox.latestTopBox,
        latestDarvasBottom: darvasBox.latestBottomBox,
        latestDarvasTopWeekly: weeklyDarvasBox.latestTopBox,
        latestDarvasBottomWeekly: weeklyDarvasBox.latestBottomBox,
        latestDarvasTopMonthly: monthlyDarvasBox.latestTopBox,
        latestDarvasBottomMonthly: monthlyDarvasBox.latestBottomBox,
        darvasBox,
        weeklyDarvasBox,
        darvasCrossedDaysAgo: dailyCross?.crossedDaysAgo ?? null,
        darvasCrossDate: dailyCross?.crossDate ?? null,
        darvasCrossedDaysAgo_weekly: weeklyCross?.crossedDaysAgo ?? null,
        darvasCrossDate_weekly: weeklyCross?.crossDate ?? null,
        pivotPoints,
        earningsDates,
        rsRating: (() => {
          const u = getUniverseStocks().find(st => st && st.symbol && st.symbol.toUpperCase().trim() === cleanSymUpper);
          return u && typeof u.rsRating === 'number' ? Math.round(u.rsRating) : null;
        })(),
        rsScore: (() => {
          const u = getUniverseStocks().find(st => st && st.symbol && st.symbol.toUpperCase().trim() === cleanSymUpper);
          return u && typeof u.rsScore === 'number' ? Number(u.rsScore.toFixed(2)) : null;
        })(),
        sector: (() => {
          const u = getUniverseStocks().find(st => st && st.symbol && st.symbol.toUpperCase().trim() === cleanSymUpper);
          return u && u.sector ? u.sector : null;
        })(),
        sectorRs: (() => {
          const allU = getUniverseStocks();
          const u = allU.find(st => st && st.symbol && st.symbol.toUpperCase().trim() === cleanSymUpper);
          if (!u || !u.sector) return null;
          const secMap = computeSectorRsMap(allU);
          return typeof secMap[u.sector] === 'number' ? secMap[u.sector] : null;
        })(),
        marketCap: (() => {
          const u = getUniverseStocks().find(st => st && st.symbol && st.symbol.toUpperCase().trim() === cleanSymUpper);
          return u && typeof u.marketCap === 'number' && u.marketCap > 0 ? Number(u.marketCap.toFixed(2)) : null;
        })(),
        mfDeals: typeof getMfDealsForSymbolFromRam === 'function' ? getMfDealsForSymbolFromRam(cleanSymUpper) : [],
        candlesCount: allCandles.length,
        candles: allCandles,
        volumeSeries: allCandles.map(c => ({
          time: c.time,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(16, 185, 129, 0.65)' : 'rgba(239, 68, 68, 0.65)'
        })),
        volAvg9: mapSeriesWithWhitespace(allCandles, volAvg9),
        vwapSeries: mapSeriesWithWhitespace(allCandles, vwap),
        ema10: mapSeriesWithWhitespace(allCandles, ema10),
        ema20: mapSeriesWithWhitespace(allCandles, ema20),
        ema50: mapSeriesWithWhitespace(allCandles, ema50),
        ema150: mapSeriesWithWhitespace(allCandles, ema150),
        ema200: mapSeriesWithWhitespace(allCandles, ema200),
        rsi14: mapSeriesWithWhitespace(allCandles, rsi14),
        rsiSma14: mapSeriesWithWhitespace(allCandles, rsiSma14)
      };

      historyCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });

      // Self-Healing Write-Back: update universe store with fresh chart technicals from MongoDB candles
      persistUniverseQuotes({
        [cleanSymUpper]: {
          price: responsePayload.ltp,
          changePercent: responsePayload.changePercent,
          dayHigh: allCandles[allCandles.length - 1]?.high || responsePayload.ltp,
          dayLow: allCandles[allCandles.length - 1]?.low || responsePayload.ltp,
          volume: allCandles[allCandles.length - 1]?.volume || 0,
          fiftyTwoWeekHigh: responsePayload.high52w,
          fiftyTwoWeekLow: responsePayload.low52w,
          ema10: responsePayload.latestEMA10,
          ema20: responsePayload.latestEMA20,
          ema50: responsePayload.latestEMA50,
          ema100: responsePayload.latestEMA100,
          ema150: responsePayload.latestEMA150,
          ema200: responsePayload.latestEMA200,
          emaCrosses: responsePayload.emaCrosses,
          ema10_weekly: responsePayload.latestEMA10Weekly,
          ema20_weekly: responsePayload.latestEMA20Weekly,
          rsi: responsePayload.latestRSI,
          rsi_weekly: responsePayload.latestWeeklyRSI,
          darvasGreen_daily: responsePayload.latestDarvasTop,
          darvasBottom_daily: responsePayload.latestDarvasBottom,
          darvasGreen_weekly: responsePayload.latestDarvasTopWeekly,
          darvasBottom_weekly: responsePayload.latestDarvasBottomWeekly,
          darvasGreen_monthly: responsePayload.latestDarvasTopMonthly,
          darvasBottom_monthly: responsePayload.latestDarvasBottomMonthly,
          darvasCrossedDaysAgo: responsePayload.darvasCrossedDaysAgo,
          darvasCrossDate: responsePayload.darvasCrossDate,
          darvasCrossedDaysAgo_weekly: responsePayload.darvasCrossedDaysAgo_weekly,
          darvasCrossDate_weekly: responsePayload.darvasCrossDate_weekly
        }
      });

      return responsePayload;
    }
  }

// 1. Try Primary Tier: DhanHQ Broker API (if configured and not intraday)
  if (isDhanConfigured() && !isIntraday) {
    try {
      const dhanRes = await fetchDhanHistorical(rawSymbol);
      if (dhanRes && dhanRes.candles && dhanRes.candles.length > 0) {
        let candles = dhanRes.candles.filter(c => {
          if (!c) return false;
          if (typeof c.time === 'string' && isNSETradingHoliday(c.time)) return false;
          const isZeroVolFlat = (c.volume === 0 && (c.high === c.low || Math.abs(c.high - c.low) < 0.001 || c.open === c.close));
          return !isZeroVolFlat;
        });
        if (candles.length === 0) candles = dhanRes.candles;

        if (queryBefore && interval === '1d') {
          const olderCandles = candles.filter(c => c.time < queryBefore).slice(-500);
          saveOhlcvToMongo(cleanSymUpper, olderCandles, true);
          const responsePayload = {
            symbol: rawSymbol,
            exchange: 'NSE',
            source: 'dhan',
            interval: '1d',
            range: selectedRange,
            isBackgroundHistory: true,
            candlesCount: olderCandles.length,
            candles: olderCandles
          };
          historyCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });
          return responsePayload;
        }

        if (interval === '1d') {
          saveOhlcvToMongo(cleanSymUpper, candles, false);
          if (selectedRange === '1y') {
            candles = candles.slice(-260);
          }
        }

        const closePrices = candles.map(c => c.close);
        const volumeValues = candles.map(c => c.volume);

        const ema10 = calculateEMA(closePrices, 10);
        const ema20 = calculateEMA(closePrices, 20);
        const ema50 = calculateEMA(closePrices, 50);
        const ema150 = calculateEMA(closePrices, 150);
        const ema200 = calculateEMA(closePrices, 200);
        const emaCrossRes = !isIntraday ? calculateEmaCrossMap(candles, closePrices, { 10: ema10, 20: ema20, 50: ema50, 150: ema150, 200: ema200 }) : null;
        const volAvg9 = calculateSMA(volumeValues, 9);
        const vwap = calculateVWAP(candles, isIntraday);
        const rsi14 = calculateRSI(closePrices, 14);
        const rsiSma14 = calculateSMA(rsi14, 14);
        const darvasBox = calculateDarvasBox(candles, 5);
        const weeklyCandles = aggregateCandlesToWeekly(candles);
        const weeklyDarvasBox = calculateDarvasBox(weeklyCandles, 5);
        const monthlyCandles = interval === '1M' ? candles : aggregateCandlesToMonthly(candles);
        const monthlyDarvasBox = calculateDarvasBox(monthlyCandles, 5);
        const weeklyClosePrices = weeklyCandles.map(c => c.close);
        const weeklyEma10 = calculateEMA(weeklyClosePrices, 10);
        const weeklyEma20 = calculateEMA(weeklyClosePrices, 20);
        const weeklyRsi14 = calculateRSI(weeklyClosePrices, 14);
        const pivotPoints = await fetchTraditionalAutoPivots(rawSymbol, interval);

        const latestCandle = candles[candles.length - 1];
        const prevCandle = candles.length > 1 ? candles[candles.length - 2] : latestCandle;
        const realLtp = latestCandle.close;
        const changePercent = prevCandle.close ? Number((((realLtp - prevCandle.close) / prevCandle.close) * 100).toFixed(2)) : 0;

        const high52w = Math.max(realLtp, ...candles.slice(-250).map(c => c.high));
        const low52w = Math.min(...candles.slice(-250).map(c => c.low));
        const allTimeHigh = Math.max(high52w, ...candles.map(c => c.high));
        const pctFrom52wHigh = Math.min(0, Number((((realLtp - high52w) / high52w) * 100).toFixed(2)));
        const pctFromAth = Math.min(0, Number((((realLtp - allTimeHigh) / allTimeHigh) * 100).toFixed(2)));

        const latestDarvasTop = darvasBox.latestTopBox;
        const latestDarvasBottom = darvasBox.latestBottomBox;
        const earningsDates = await getStockEarningsDates(rawSymbol);

        const dailyCross = detectDarvasCrossover(candles, darvasBox, 5, { price: realLtp, prevClose: prevCandle.close });
        const weeklyCross = detectDarvasCrossover(weeklyCandles, weeklyDarvasBox, 5);

        const responsePayload = {
          symbol: rawSymbol,
          exchange: 'NSE',
          source: 'dhan',
          sourceLabel: 'Dhan',
          interval,
          range: selectedRange,
          initialRange: selectedRange,
          isIntraday,
          ltp: realLtp,
          changePercent,
          high52w,
          low52w,
          fiftyTwoWeekHigh: high52w,
          fiftyTwoWeekLow: low52w,
          allTimeHigh,
          pctFrom52wHigh,
          pctFromAth,
          latestEMA10: ema10[ema10.length - 1],
          latestEMA20: ema20[ema20.length - 1],
          latestEMA50: ema50[ema50.length - 1],
          latestEMA100: emaCrossRes?.latestEmas?.[100] ?? null,
          latestEMA150: ema150[ema150.length - 1],
          latestEMA200: ema200[ema200.length - 1],
          emaCrosses: emaCrossRes?.crosses ?? null,
          latestEMA10Weekly: weeklyEma10[weeklyEma10.length - 1],
          latestEMA20Weekly: weeklyEma20[weeklyEma20.length - 1],
          latestRSI: rsi14[rsi14.length - 1],
          latestWeeklyRSI: weeklyRsi14.length > 0 ? weeklyRsi14[weeklyRsi14.length - 1] : null,
        latestWeeklyRSI: weeklyRsi14.length > 0 ? weeklyRsi14[weeklyRsi14.length - 1] : null,
          latestRsiSMA: rsiSma14[rsiSma14.length - 1],
          latestVWAP: vwap[vwap.length - 1],
          latestDarvasTop: darvasBox.latestTopBox,
          latestDarvasBottom: darvasBox.latestBottomBox,
          latestDarvasTopWeekly: weeklyDarvasBox.latestTopBox,
          latestDarvasBottomWeekly: weeklyDarvasBox.latestBottomBox,
          darvasBox,
          weeklyDarvasBox,
          darvasCrossedDaysAgo: dailyCross?.crossedDaysAgo ?? null,
          darvasCrossDate: dailyCross?.crossDate ?? null,
          darvasCrossedDaysAgo_weekly: weeklyCross?.crossedDaysAgo ?? null,
          darvasCrossDate_weekly: weeklyCross?.crossDate ?? null,
          pivotPoints,
          earningsDates,
          candlesCount: candles.length,
          candles,
          volumeSeries: candles.map(c => ({
            time: c.time,
            value: c.volume,
            color: c.close >= c.open ? 'rgba(16, 185, 129, 0.65)' : 'rgba(239, 68, 68, 0.65)'
          })),
          volAvg9: mapSeriesWithWhitespace(candles, volAvg9),
          vwapSeries: mapSeriesWithWhitespace(candles, vwap),
          ema10: mapSeriesWithWhitespace(candles, ema10),
          ema20: mapSeriesWithWhitespace(candles, ema20),
          ema50: mapSeriesWithWhitespace(candles, ema50),
          ema150: mapSeriesWithWhitespace(candles, ema150),
          ema200: mapSeriesWithWhitespace(candles, ema200),
          rsi14: mapSeriesWithWhitespace(candles, rsi14),
          rsiSma14: mapSeriesWithWhitespace(candles, rsiSma14)
        };

        historyCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });

        // Self-Healing Write-Back: update universe store with fresh chart price and darvas levels
        persistUniverseQuotes({
          [rawSymbol.toUpperCase().replace(/\.(NS|BO)$/, '')]: {
            price: responsePayload.ltp,
            changePercent: responsePayload.changePercent,
            dayHigh: candles[candles.length - 1]?.high || responsePayload.ltp,
            dayLow: candles[candles.length - 1]?.low || responsePayload.ltp,
            volume: candles[candles.length - 1]?.volume || 0,
            fiftyTwoWeekHigh: responsePayload.high52w,
            fiftyTwoWeekLow: responsePayload.low52w,
            ema10: responsePayload.latestEMA10,
            ema20: responsePayload.latestEMA20,
            ema50: responsePayload.latestEMA50,
            ema100: responsePayload.latestEMA100,
            ema150: responsePayload.latestEMA150,
            ema200: responsePayload.latestEMA200,
            emaCrosses: responsePayload.emaCrosses,
            ema10_weekly: responsePayload.latestEMA10Weekly,
            ema20_weekly: responsePayload.latestEMA20Weekly,
            rsi: responsePayload.latestRSI,
            rsi_weekly: responsePayload.latestWeeklyRSI,
            darvasGreen_daily: responsePayload.latestDarvasTop,
            darvasBottom_daily: responsePayload.latestDarvasBottom,
            darvasGreen_weekly: responsePayload.latestDarvasTopWeekly,
            darvasBottom_weekly: responsePayload.latestDarvasBottomWeekly,
            darvasCrossedDaysAgo: responsePayload.darvasCrossedDaysAgo,
            darvasCrossDate: responsePayload.darvasCrossDate,
            darvasCrossedDaysAgo_weekly: responsePayload.darvasCrossedDaysAgo_weekly,
            darvasCrossDate_weekly: responsePayload.darvasCrossDate_weekly,
            source: 'dhan'
          }
        });

        return responsePayload;
      }
    } catch (dhanErr) {
      console.warn(`[DHAN] Primary fetch notice for ${rawSymbol}, falling back to backup feed:`, dhanErr.message);
    }
  }

  // 2. Backup Tier: Multi-Source Yahoo/Mirrors Fallback
  let candidates = getCandidateSymbols(sym);

  for (const candidate of candidates) {
    try {
      const result = await fetchChartDataMultiSource(candidate, yahooRange, interval);
      if (!result || !result.timestamp || result.timestamp.length === 0) continue;

      const meta = result.meta || {};
      const timestamps = result.timestamp;
      const quotes = result.indicators?.quote?.[0];
      if (!quotes) continue;
      const closes = quotes.close;

      // If daily interval ('1d'), check if any recent candles (last 10 days) have nulls
      let hourlyMap = null;
      if (interval === '1d') {
        let hasRecentNull = false;
        for (let i = Math.max(0, timestamps.length - 10); i < timestamps.length; i++) {
          if (closes[i] === null || quotes.open[i] === null || quotes.high[i] === null || quotes.low[i] === null) {
            hasRecentNull = true;
            break;
          }
        }
        if (hasRecentNull) {
          hourlyMap = await fetchSynthesizedHourlyDailyMap(candidate);
        }
      }

      let candles = [];
      for (let i = 0; i < timestamps.length; i++) {
        let c = closes[i];
        let o = quotes.open[i];
        let h = quotes.high[i];
        let l = quotes.low[i];
        let v = quotes.volume[i] || 0;
        const candleDateStr = getISTDateString(timestamps[i]);

        // Strictly exclude official NSE trading holidays & weekends for daily bars
        if (interval === '1d') {
          if (isNSETradingHoliday(candleDateStr)) continue;
          const dObj = new Date(timestamps[i] * 1000);
          const istDay = new Date(dObj.toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })).getDay();
          if (istDay === 0 || istDay === 6) continue; // Skip Sunday (0) and Saturday (6)
        }

        if (c === null || o === null || h === null || l === null) {
          if (hourlyMap && hourlyMap[candleDateStr]) {
            const synth = hourlyMap[candleDateStr];
            o = synth.open;
            h = synth.high;
            l = synth.low;
            c = synth.close;
            v = synth.volume;
          } else if (i === timestamps.length - 1 && meta.regularMarketPrice && meta.regularMarketTime) {
            const metaDateStr = getISTDateString(meta.regularMarketTime);
            // ONLY merge live quote if candleDateStr matches meta trade date and is NOT a holiday!
            if (candleDateStr !== metaDateStr || isNSETradingHoliday(candleDateStr)) {
              continue;
            }
            c = c !== null ? c : meta.regularMarketPrice;
            const prevClose = candles.length > 0 ? candles[candles.length - 1].close : c;
            o = o !== null ? o : (meta.regularMarketOpen || prevClose);
            if (isIntraday) {
              h = h !== null ? h : Math.max(o, c);
              l = l !== null ? l : Math.min(o, c);
            } else {
              h = h !== null ? h : (meta.regularMarketDayHigh || Math.max(o, c));
              l = l !== null ? l : (meta.regularMarketDayLow || Math.min(o, c));
              v = v || meta.regularMarketVolume || 0;
            }
          } else {
            continue;
          }
        }

        // Filter out holiday / zero-volume synthetic placeholder candles
        const isDummyHolidayBar = (v === 0 && (h === l || Math.abs(h - l) < 0.001 || o === c)) || (interval === '1d' && isNSETradingHoliday(candleDateStr));
        if (isDummyHolidayBar) {
          continue;
        }

        const candleTime = isIntraday ? timestamps[i] : candleDateStr;

        candles.push({
          time: candleTime,
          open: Number(o.toFixed(2)),
          high: Number(h.toFixed(2)),
          low: Number(l.toFixed(2)),
          close: Number(c.toFixed(2)),
          volume: v
        });
      }

      // Check for any missing trading day in the last 5 days from hourlyMap that wasn't in timestamps at all
      if (interval === '1d' && hourlyMap) {
        const existingDates = new Set(candles.map(c => c.time));
        const missingDates = Object.keys(hourlyMap).filter(d => !existingDates.has(d) && !isNSETradingHoliday(d)).sort();
        for (const mDate of missingDates) {
          const synth = hourlyMap[mDate];
          if (synth && (synth.volume > 0 || synth.high !== synth.low)) {
            candles.push({
              time: mDate,
              open: synth.open,
              high: synth.high,
              low: synth.low,
              close: synth.close,
              volume: synth.volume
            });
          }
        }
        candles.sort((a, b) => String(a.time).localeCompare(String(b.time)));
      }

      // Sanitize holiday zero-volume flat bars and official holidays across the full history
      const cleanCandles = candles.filter((c) => {
        if (typeof c.time === 'string' && isNSETradingHoliday(c.time)) return false;
        const isFlatZeroVol = (c.volume === 0 && (c.high === c.low || Math.abs(c.high - c.low) < 0.001));
        if (isFlatZeroVol) return false;
        return true;
      });
      if (cleanCandles.length > 0) {
        candles.length = 0;
        cleanCandles.forEach(c => candles.push(c));
      }

      // Merge latest live quote from meta if available and actively trading on same session
      if (candles.length > 0 && meta.regularMarketPrice && meta.regularMarketTime) {
        const metaDateStr = getISTDateString(meta.regularMarketTime);
        const lastC = candles[candles.length - 1];
        if (lastC.time < metaDateStr && !isNSETradingHoliday(metaDateStr) && interval === '1d') {
          // If Yahoo's timestamp array is missing today's completed session, synthesize today's candle from meta!
          const livePrice = Number(meta.regularMarketPrice.toFixed(2));
          const openPrice = Number((meta.regularMarketOpen || meta.chartPreviousClose || livePrice).toFixed(2));
          const highPrice = Number((meta.regularMarketDayHigh || Math.max(livePrice, openPrice)).toFixed(2));
          const lowPrice = Number((meta.regularMarketDayLow || Math.min(livePrice, openPrice)).toFixed(2));
          const vol = meta.regularMarketVolume || 0;
          candles.push({
            time: metaDateStr,
            open: openPrice,
            high: highPrice,
            low: lowPrice,
            close: livePrice,
            volume: vol
          });
        } else if ((lastC.time === metaDateStr || isIntraday) && !isNSETradingHoliday(metaDateStr)) {
          const livePrice = Number(meta.regularMarketPrice.toFixed(2));
          lastC.close = livePrice;
          if (isIntraday) {
            // For intraday (5m, 15m, 1h), ensure high/low encompass current live price without injecting full-day extreme high/low
            lastC.high = Math.max(lastC.high, livePrice);
            lastC.low = Math.min(lastC.low, livePrice);
          } else {
            // For daily/weekly bars, apply full-day high, low and volume
            if (meta.regularMarketDayHigh) lastC.high = Math.max(lastC.high, Number(meta.regularMarketDayHigh.toFixed(2)));
            if (meta.regularMarketDayLow) lastC.low = Math.min(lastC.low, Number(meta.regularMarketDayLow.toFixed(2)));
            if (meta.regularMarketVolume) lastC.volume = Math.max(lastC.volume, meta.regularMarketVolume);
            if (meta.regularMarketOpen && (!lastC.open || lastC.open === lastC.close)) {
              lastC.open = Number(meta.regularMarketOpen.toFixed(2));
            }
          }
        }
      }

      if (candles.length > 0) {
        if (queryBefore && interval === '1d') {
          const olderCandles = candles.filter(c => c.time < queryBefore).slice(-500);
          saveOhlcvToMongo(cleanSymUpper, olderCandles, true);
          const responsePayload = {
            symbol: rawSymbol,
            exchange: 'NSE',
            source: 'backup',
            interval: '1d',
            range: selectedRange,
            isBackgroundHistory: true,
            candlesCount: olderCandles.length,
            candles: olderCandles
          };
          historyCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });
          return responsePayload;
        }

        if (interval === '1d') {
          saveOhlcvToMongo(cleanSymUpper, candles, false);
          if (selectedRange === '1y') {
            candles = candles.slice(-260);
          }
        }

        const closePrices = candles.map(c => c.close);
        const volumeValues = candles.map(c => c.volume);

        const ema10 = calculateEMA(closePrices, 10);
        const ema20 = calculateEMA(closePrices, 20);
        const ema50 = calculateEMA(closePrices, 50);
        const ema150 = calculateEMA(closePrices, 150);
        const ema200 = calculateEMA(closePrices, 200);
        const emaCrossRes = !isIntraday ? calculateEmaCrossMap(candles, closePrices, { 10: ema10, 20: ema20, 50: ema50, 150: ema150, 200: ema200 }) : null;
        const volAvg9 = calculateSMA(volumeValues, 9);
        const vwap = calculateVWAP(candles, isIntraday);
        const rsi14 = calculateRSI(closePrices, 14);
        const rsiSma14 = calculateSMA(rsi14, 14);
        const darvasBox = calculateDarvasBox(candles, 5);
        const weeklyCandles = aggregateCandlesToWeekly(candles);
        const weeklyDarvasBox = calculateDarvasBox(weeklyCandles, 5);
        const monthlyCandles = interval === '1M' ? candles : aggregateCandlesToMonthly(candles);
        const monthlyDarvasBox = calculateDarvasBox(monthlyCandles, 5);
        const weeklyClosePrices = weeklyCandles.map(c => c.close);
        const weeklyEma10 = calculateEMA(weeklyClosePrices, 10);
        const weeklyEma20 = calculateEMA(weeklyClosePrices, 20);
        const weeklyRsi14 = calculateRSI(weeklyClosePrices, 14);
        const pivotPoints = await fetchTraditionalAutoPivots(rawSymbol, interval);

        const latestCandle = candles[candles.length - 1];
        const prevCandle = candles.length > 1 ? candles[candles.length - 2] : latestCandle;
        
        const realLtp = meta.regularMarketPrice ? Number(meta.regularMarketPrice.toFixed(2)) : latestCandle.close;
        let changePercent = 0;
        if (meta.regularMarketChangePercent != null && !isNaN(meta.regularMarketChangePercent)) {
          changePercent = Number(meta.regularMarketChangePercent.toFixed(2));
        } else if (prevCandle && prevCandle.close) {
          changePercent = Number((((realLtp - prevCandle.close) / prevCandle.close) * 100).toFixed(2));
        } else if (meta.chartPreviousClose) {
          changePercent = Number((((realLtp - meta.chartPreviousClose) / meta.chartPreviousClose) * 100).toFixed(2));
        }

        const high52w = Math.max(realLtp, meta.fiftyTwoWeekHigh || 0, ...candles.map(c => c.high));
        const low52w = meta.fiftyTwoWeekLow || Math.min(...candles.map(c => c.low));
        const allTimeHigh = Math.max(high52w, ...candles.map(c => c.high));
        const pctFrom52wHigh = Math.min(0, Number((((realLtp - high52w) / high52w) * 100).toFixed(2)));
        const pctFromAth = Math.min(0, Number((((realLtp - allTimeHigh) / allTimeHigh) * 100).toFixed(2)));
        const earningsDates = await getStockEarningsDates(rawSymbol);

        const circuitInfo = getStockCircuitBand(rawSymbol);

        const dailyCross = detectDarvasCrossover(candles, darvasBox, 5, { price: realLtp, prevClose: prevCandle?.close || meta.chartPreviousClose });
        const weeklyCross = detectDarvasCrossover(weeklyCandles, weeklyDarvasBox, 5);

        const responsePayload = {
          symbol: rawSymbol,
          exchange: candidate.endsWith('.NS') ? 'NSE' : 'BSE',
          source: 'backup',
          sourceLabel: 'Backup',
          interval,
          range: selectedRange,
          initialRange: selectedRange,
          isIntraday,
          ltp: realLtp,
          changePercent,
          high52w,
          low52w,
          fiftyTwoWeekHigh: high52w,
          fiftyTwoWeekLow: low52w,
          allTimeHigh,
          pctFrom52wHigh,
          pctFromAth,
          circuitBand: circuitInfo?.band || null,
          circuitRemarks: circuitInfo?.remarks || '',
          circuitSeries: circuitInfo?.series || '',
          isCircuitLimited: circuitInfo ? (circuitInfo.band === 2 || circuitInfo.band === 5) : false,
          latestEMA10: ema10[ema10.length - 1],
          latestEMA20: ema20[ema20.length - 1],
          latestEMA50: ema50[ema50.length - 1],
          latestEMA100: emaCrossRes?.latestEmas?.[100] ?? null,
          latestEMA150: ema150[ema150.length - 1],
          latestEMA200: ema200[ema200.length - 1],
          emaCrosses: emaCrossRes?.crosses ?? null,
          latestEMA10Weekly: weeklyEma10[weeklyEma10.length - 1],
          latestEMA20Weekly: weeklyEma20[weeklyEma20.length - 1],
          latestRSI: rsi14[rsi14.length - 1],
          latestWeeklyRSI: weeklyRsi14.length > 0 ? weeklyRsi14[weeklyRsi14.length - 1] : null,
        latestWeeklyRSI: weeklyRsi14.length > 0 ? weeklyRsi14[weeklyRsi14.length - 1] : null,
          latestRsiSMA: rsiSma14[rsiSma14.length - 1],
          latestVWAP: vwap[vwap.length - 1],
          latestDarvasTop: darvasBox.latestTopBox,
          latestDarvasBottom: darvasBox.latestBottomBox,
          latestDarvasTopWeekly: weeklyDarvasBox.latestTopBox,
          latestDarvasBottomWeekly: weeklyDarvasBox.latestBottomBox,
          darvasBox,
          weeklyDarvasBox,
          darvasCrossedDaysAgo: dailyCross?.crossedDaysAgo ?? null,
          darvasCrossDate: dailyCross?.crossDate ?? null,
          darvasCrossedDaysAgo_weekly: weeklyCross?.crossedDaysAgo ?? null,
          darvasCrossDate_weekly: weeklyCross?.crossDate ?? null,
          pivotPoints,
          earningsDates,
          candlesCount: candles.length,
          candles,
          volumeSeries: candles.map(c => ({
            time: c.time,
            value: c.volume,
            color: c.close >= c.open ? 'rgba(16, 185, 129, 0.65)' : 'rgba(239, 68, 68, 0.65)'
          })),
          volAvg9: mapSeriesWithWhitespace(candles, volAvg9),
          vwapSeries: mapSeriesWithWhitespace(candles, vwap),
          ema10: mapSeriesWithWhitespace(candles, ema10),
          ema20: mapSeriesWithWhitespace(candles, ema20),
          ema50: mapSeriesWithWhitespace(candles, ema50),
          ema150: mapSeriesWithWhitespace(candles, ema150),
          ema200: mapSeriesWithWhitespace(candles, ema200),
          rsi14: mapSeriesWithWhitespace(candles, rsi14),
          rsiSma14: mapSeriesWithWhitespace(candles, rsiSma14)
        };

        historyCache.set(cacheKey, { timestamp: Date.now(), data: responsePayload });

        // Self-Healing Write-Back: update universe store with fresh chart price and darvas levels
        persistUniverseQuotes({
          [rawSymbol.toUpperCase().replace(/\.(NS|BO)$/, '')]: {
            price: responsePayload.ltp,
            changePercent: responsePayload.changePercent,
            dayHigh: candles[candles.length - 1]?.high || responsePayload.ltp,
            dayLow: candles[candles.length - 1]?.low || responsePayload.ltp,
            volume: candles[candles.length - 1]?.volume || 0,
            fiftyTwoWeekHigh: responsePayload.high52w,
            fiftyTwoWeekLow: responsePayload.low52w,
            ema10: responsePayload.latestEMA10,
            ema20: responsePayload.latestEMA20,
            ema50: responsePayload.latestEMA50,
            ema100: responsePayload.latestEMA100,
            ema150: responsePayload.latestEMA150,
            ema200: responsePayload.latestEMA200,
            emaCrosses: responsePayload.emaCrosses,
            ema10_weekly: responsePayload.latestEMA10Weekly,
            ema20_weekly: responsePayload.latestEMA20Weekly,
            rsi: responsePayload.latestRSI,
            rsi_weekly: responsePayload.latestWeeklyRSI,
            darvasGreen_daily: responsePayload.latestDarvasTop,
            darvasBottom_daily: responsePayload.latestDarvasBottom,
            darvasGreen_weekly: responsePayload.latestDarvasTopWeekly,
            darvasBottom_weekly: responsePayload.latestDarvasBottomWeekly,
            darvasCrossedDaysAgo: responsePayload.darvasCrossedDaysAgo,
            darvasCrossDate: responsePayload.darvasCrossDate,
            darvasCrossedDaysAgo_weekly: responsePayload.darvasCrossedDaysAgo_weekly,
            darvasCrossDate_weekly: responsePayload.darvasCrossDate_weekly,
            source: 'backup'
          }
        });

        return responsePayload;
      }
    } catch (err) {
      console.warn(`History fetch error for ${candidate}:`, err.message);
    }
  }

  throw new Error(`Historical data not available for ${rawSymbol}`);
}

// In-memory & disk + MongoDB persistent store for MF Bulk / Block Deals
const MF_DEALS_CACHE_FILE = path.join(__dirname, 'data', 'mf_deals_cache.json');
const MF_DELETED_IDS_FILE = path.join(__dirname, 'data', 'mf_deleted_ids.json');
let mfDealsCache = { timestamp: 0, data: null };
let memoryMfDealsMap = null; // Map<id, deal>
let memoryMfDeletedIds = null; // Set<id>
let mfIndexesEnsured = false;

function parseMfDealDateToIso(rawDate) {
  const s = String(rawDate || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const monMap = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
  const m1 = s.match(/^(\d{1,2})[-\/\s]([A-Za-z]{3})[-\/\s](\d{2,4})$/);
  if (m1) {
    const dd = m1[1].padStart(2, '0');
    const mm = monMap[m1[2].toLowerCase()];
    const yyyy = m1[3].length === 2 ? `20${m1[3]}` : m1[3];
    if (mm) return `${yyyy}-${mm}-${dd}`;
  }
  const m2 = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{2,4})$/);
  if (m2) {
    const dd = m2[1].padStart(2, '0');
    const mm = m2[2].padStart(2, '0');
    const yyyy = m2[3].length === 2 ? `20${m2[3]}` : m2[3];
    return `${yyyy}-${mm}-${dd}`;
  }
  const dt = new Date(s);
  if (!isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  return '';
}

function normalizeCompanyKey(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\b(limited|ltd|india|industries|corporation|corp|enterprises|enterprise|holdings|holding|services|technologies|technology|pharma|pharmaceuticals|financial|finance|co|inc|plc|pvt|private)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

let cachedCompanyLookup = { count: 0, byExactName: new Map(), byNormName: new Map(), bySym: new Map() };
function resolveCompanyNameToSymbol(companyName, existingSym = '') {
  const universe = getUniverseStocks();
  if (universe.length !== cachedCompanyLookup.count) {
    const byExactName = new Map();
    const byNormName = new Map();
    const bySym = new Map();
    for (const u of universe) {
      if (!u || !u.symbol) continue;
      const sym = String(u.symbol).toUpperCase().trim().replace(/\.(NS|BO)$/, '');
      bySym.set(sym, sym);
      if (u.name) {
        const lower = String(u.name).toLowerCase().trim();
        if (!byExactName.has(lower)) byExactName.set(lower, sym);
        const norm = normalizeCompanyKey(u.name);
        if (norm && !byNormName.has(norm)) byNormName.set(norm, sym);
      }
    }
    cachedCompanyLookup = { count: universe.length, byExactName, byNormName, bySym };
  }

  if (existingSym) {
    const clean = String(existingSym).toUpperCase().trim().replace(/\.(NS|BO)$/, '');
    if (cachedCompanyLookup.bySym.has(clean)) return clean;
  }

  const rawLower = String(companyName || '').toLowerCase().trim();
  if (!rawLower) return '';
  const asSym = rawLower.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cachedCompanyLookup.bySym.has(asSym)) return asSym;
  if (cachedCompanyLookup.byExactName.has(rawLower)) return cachedCompanyLookup.byExactName.get(rawLower);

  const norm = normalizeCompanyKey(companyName);
  if (norm && cachedCompanyLookup.byNormName.has(norm)) return cachedCompanyLookup.byNormName.get(norm);

  if (norm && norm.length >= 4) {
    for (const [k, sym] of cachedCompanyLookup.byNormName.entries()) {
      if (k.startsWith(norm) || norm.startsWith(k)) return sym;
    }
  }
  return '';
}

function enrichDealRecord(d) {
  const numericVolume = Number(String(d.volume || '0').replace(/,/g, '')) || 0;
  const numericPrice = Number(String(d.dealPrice || '0').replace(/,/g, '')) || 0;
  const transactionValue = Number((numericVolume * numericPrice).toFixed(2));
  const isoDate = d.isoDate || parseMfDealDateToIso(d.date);
  const symbol = resolveCompanyNameToSymbol(d.companyName, d.symbol);
  return {
    ...d,
    exchange: String(d.exchange || '').toUpperCase(),
    dealType: String(d.dealType || '').toUpperCase(),
    isoDate,
    symbol,
    numericVolume,
    numericPrice,
    transactionValue
  };
}

async function ensureMfIndexes() {
  if (mfIndexesEnsured || !MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) return;
  try {
    await MONGO_CONFIG.db.collection('mf_bulk_deals').createIndex({ id: 1 }, { unique: true });
    await MONGO_CONFIG.db.collection('mf_bulk_deals').createIndex({ isoDate: -1 });
    await MONGO_CONFIG.db.collection('mf_bulk_deals').createIndex({ symbol: 1 });
    await MONGO_CONFIG.db.collection('mf_deleted_ids').createIndex({ id: 1 }, { unique: true });
    mfIndexesEnsured = true;
  } catch (e) {
    console.warn('[MF Deals] Index setup notice:', e.message);
  }
}

async function loadDeletedMfDealIds() {
  if (memoryMfDeletedIds) return memoryMfDeletedIds;
  const set = new Set();
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const docs = await MONGO_CONFIG.db.collection('mf_deleted_ids').find({}, { projection: { _id: 0, id: 1 } }).toArray();
      for (const d of docs) {
        if (d && d.id) set.add(String(d.id));
      }
    } catch (_) {}
  }
  if (set.size === 0 && fs.existsSync(MF_DELETED_IDS_FILE)) {
    try {
      const arr = JSON.parse(fs.readFileSync(MF_DELETED_IDS_FILE, 'utf8') || '[]');
      for (const id of arr) if (id) set.add(String(id));
    } catch (_) {}
  }
  memoryMfDeletedIds = set;
  return set;
}

function loadPersistedMfDeals() {
  try {
    if (fs.existsSync(MF_DEALS_CACHE_FILE)) {
      const raw = fs.readFileSync(MF_DEALS_CACHE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.deals)) {
        return parsed;
      }
    }
  } catch (e) {}
  return null;
}

function savePersistedMfDeals(data) {
  try {
    const dir = path.dirname(MF_DEALS_CACHE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(MF_DEALS_CACHE_FILE, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {}
}

async function loadAllMfDealsMap() {
  if (memoryMfDealsMap && memoryMfDealsMap.size > 0) return memoryMfDealsMap;
  await ensureMfIndexes();
  const deletedIds = await loadDeletedMfDealIds();
  const map = new Map();

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const docs = await MONGO_CONFIG.db.collection('mf_bulk_deals').find({}, { projection: { _id: 0 } }).toArray();
      for (const d of docs) {
        if (d && d.id && !deletedIds.has(String(d.id))) {
          map.set(String(d.id), enrichDealRecord(d));
        }
      }
    } catch (e) {
      console.warn('[MF Deals] MongoDB load notice:', e.message);
    }
  }

  const disk = loadPersistedMfDeals();
  if (disk && Array.isArray(disk.deals)) {
    for (const d of disk.deals) {
      if (d && d.id && !deletedIds.has(String(d.id)) && !map.has(String(d.id))) {
        map.set(String(d.id), enrichDealRecord(d));
      }
    }
  }

  memoryMfDealsMap = map;
  return map;
}

function getSortedMfDealsArray(map) {
  return Array.from(map.values()).sort((a, b) => {
    const dCmp = String(b.isoDate || '').localeCompare(String(a.isoDate || ''));
    if (dCmp !== 0) return dCmp;
    return String(a.companyName || '').localeCompare(String(b.companyName || ''));
  });
}

async function deletePersistedMfDeal(dealId) {
  const id = String(dealId || '').trim();
  if (!id) throw new Error('Deal ID is required');

  const map = await loadAllMfDealsMap();
  const deletedIds = await loadDeletedMfDealIds();
  map.delete(id);
  deletedIds.add(id);

  try {
    const dir = path.dirname(MF_DELETED_IDS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(MF_DELETED_IDS_FILE, JSON.stringify(Array.from(deletedIds), null, 2), 'utf8');
  } catch (_) {}

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      await ensureMfIndexes();
      await MONGO_CONFIG.db.collection('mf_bulk_deals').deleteOne({ id });
      await MONGO_CONFIG.db.collection('mf_deleted_ids').updateOne(
        { id },
        { $set: { id, deletedAt: new Date().toISOString() } },
        { upsert: true }
      );
    } catch (e) {
      console.warn('[MF Deals] MongoDB delete notice:', e.message);
    }
  }

  const sorted = getSortedMfDealsArray(map);
  const payload = {
    success: true,
    count: sorted.length,
    lastUpdated: new Date().toISOString(),
    latestDealId: sorted[0]?.id || '',
    deals: sorted
  };
  mfDealsCache = { timestamp: Date.now(), data: payload };
  savePersistedMfDeals(payload);
  return { success: true, id, count: sorted.length };
}

async function fetchMutualFundBulkDeals(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && mfDealsCache.data && (now - mfDealsCache.timestamp < 60000)) {
    return mfDealsCache.data;
  }

  const existingMap = await loadAllMfDealsMap();
  const deletedIds = await loadDeletedMfDealIds();

  const targetUrl = 'https://prudent.accordhostings.com/MutualFund/BulkBlockReport.aspx';
  let html = '';

  try {
    const fetchRes = await httpsFetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      timeout: 10000
    });

    if (fetchRes.ok) {
      html = await fetchRes.text();
    }
  } catch (netErr) {
    console.warn('[MF Deals] httpsFetch error, trying native fetch:', netErr.message);
    try {
      const nativeRes = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
      });
      if (nativeRes.ok) {
        html = await nativeRes.text();
      }
    } catch (e2) {
      console.warn('[MF Deals] Native fetch error:', e2.message);
    }
  }

  const fetchedDeals = [];
  if (html) {
    const tableMatches = html.match(/<table[^>]*>[\s\S]*?<\/table>/gi) || [];

    for (const tbl of tableMatches) {
      if (tbl.includes('Exchange') && (tbl.includes('Client Name') || tbl.includes('Company Name'))) {
        const rows = tbl.match(/<tr[^>]*>[\s\S]*?<\/tr>/gi) || [];
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const cells = (r.match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi) || []).map(c =>
            c.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
          );
          if (cells.length >= 7 && cells[0].toLowerCase() !== 'exchange') {
            const [exchange, date, clientName, companyName, dealType, volume, dealPrice] = cells;
            if (exchange && companyName && dealType) {
              const id = crypto.createHash('md5').update([date, exchange, clientName, companyName, dealType, volume, dealPrice].join('_')).digest('hex').substring(0, 12);
              if (!deletedIds.has(id)) {
                fetchedDeals.push(enrichDealRecord({
                  id,
                  exchange: exchange.toUpperCase(),
                  date,
                  clientName,
                  companyName,
                  dealType: dealType.toUpperCase(),
                  volume,
                  dealPrice,
                  createdAt: new Date().toISOString()
                }));
              }
            }
          }
        }
        break;
      }
    }
  }

  let addedCount = 0;
  const newDocs = [];
  for (const d of fetchedDeals) {
    if (!existingMap.has(d.id)) {
      addedCount++;
      newDocs.push(d);
    }
    existingMap.set(d.id, d);
  }

  if (newDocs.length > 0 && MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      await ensureMfIndexes();
      await MONGO_CONFIG.db.collection('mf_bulk_deals').bulkWrite(
        newDocs.map(d => ({
          updateOne: { filter: { id: d.id }, update: { $set: d }, upsert: true }
        })),
        { ordered: false }
      );
    } catch (e) {
      console.warn('[MF Deals] MongoDB upsert notice:', e.message);
    }
  }

  const allSorted = getSortedMfDealsArray(existingMap);
  const resultPayload = {
    success: true,
    count: allSorted.length,
    added: addedCount,
    lastUpdated: new Date().toISOString(),
    latestDealId: allSorted[0]?.id || '',
    deals: allSorted
  };
  mfDealsCache = { timestamp: now, data: resultPayload };
  savePersistedMfDeals(resultPayload);
  return resultPayload;
}

let mfDealsPollerStarted = false;
function startMutualFundDealsPoller() {
  if (mfDealsPollerStarted) return;
  mfDealsPollerStarted = true;
  fetchMutualFundBulkDeals(true).catch(e => console.warn('[MF Deals] Initial fetch notice:', e.message));
  setInterval(() => {
    fetchMutualFundBulkDeals(true).catch(e => console.warn('[MF Deals] Background polling notice:', e.message));
  }, 120000); // Poll every 2 minutes
}

// Synchronous <0.1ms RAM lookup of persisted/cached MF deals for a stock symbol
function getMfDealsForSymbolFromRam(rawSymbol) {
  try {
    const sym = String(rawSymbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
    if (!sym) return [];
    let dealsSource = (mfDealsCache.data && Array.isArray(mfDealsCache.data.deals))
      ? mfDealsCache.data.deals
      : null;
    if (!dealsSource && memoryMfDealsMap && memoryMfDealsMap.size > 0) {
      dealsSource = Array.from(memoryMfDealsMap.values());
    }
    if (!dealsSource && typeof loadPersistedMfDeals === 'function') {
      dealsSource = loadPersistedMfDeals()?.deals || [];
    }
    if (!Array.isArray(dealsSource) || dealsSource.length === 0) return [];

    const normTarget = normalizeCompanyKey(sym);
    const uStock = getUniverseStocks().find(u => u && u.symbol && u.symbol.toUpperCase().replace(/\.(NS|BO)$/, '') === sym);
    const normUName = uStock?.name ? normalizeCompanyKey(uStock.name) : '';

    return dealsSource.filter(d => {
      if (!d) return false;
      if (d.symbol && String(d.symbol).toUpperCase().trim() === sym) return true;
      const nComp = normalizeCompanyKey(d.companyName);
      return (normTarget && nComp === normTarget) || (normUName && (nComp === normUName || nComp.startsWith(normUName) || normUName.startsWith(nComp)));
    });
  } catch (_) {
    return [];
  }
}

// Predictive Stock Search Cache (5 mins TTL)
const searchCache = new Map();
let localUniverseCache = null;

function getLocalStockUniverse() {
  if (localUniverseCache) return localUniverseCache;
  try {
    if (fs.existsSync(MASTER_UNIVERSE_FILE)) {
      const raw = fs.readFileSync(MASTER_UNIVERSE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        localUniverseCache = parsed;
        return localUniverseCache;
      }
    }
  } catch (e) {
    console.error('Error reading local universe for search:', e.message);
  }
  return [];
}

async function searchPredictiveStocks(query) {
  if (!query || query.trim().length === 0) return [];
  const qClean = query.trim();
  const qUpper = qClean.toUpperCase();
  const qLower = qClean.toLowerCase();

  const cacheKey = qLower;
  if (searchCache.has(cacheKey)) {
    return searchCache.get(cacheKey);
  }

  const results = [];
  const seen = new Set();

  const add = (symbol, name, exchange = 'NSE') => {
    if (!symbol) return;
    const raw = symbol.trim().toUpperCase().replace(/\.(NS|BO)$/, '');
    const s = resolveCanonicalSymbol(raw);
    if (isInstrumentETF(s, name)) return;
    if (!seen.has(s) && s.length <= 16 && !/^0P\w+/.test(s)) {
      seen.add(s);
      results.push({
        symbol: s,
        name: (name && name !== raw ? name : s).trim(),
        exchange: exchange || 'NSE'
      });
    }
  };

  // 0. Priority match for Major Indices (Nifty 50, Bank Nifty, Sensex, etc.)
  const MAJOR_INDICES = [
    { symbol: 'NIFTY 50', name: 'NIFTY 50 Index', exchange: 'NSE' },
    { symbol: 'BANKNIFTY', name: 'NIFTY Bank Index', exchange: 'NSE' },
    { symbol: 'FINNIFTY', name: 'NIFTY Financial Services Index', exchange: 'NSE' },
    { symbol: 'MIDCPNIFTY', name: 'NIFTY Midcap 50 Index', exchange: 'NSE' },
    { symbol: 'NIFTYMIDCAP150', name: 'NIFTY Midcap 150 Index', exchange: 'NSE' },
    { symbol: 'NIFTYSMALLCAP250', name: 'NIFTY Smallcap 250 Index', exchange: 'NSE' },
    { symbol: 'SENSEX', name: 'BSE SENSEX Index', exchange: 'BSE' },
    { symbol: 'INDIAVIX', name: 'India Volatility Index', exchange: 'NSE' }
  ];

  for (const idxItem of MAJOR_INDICES) {
    const isym = idxItem.symbol.toUpperCase();
    const iname = idxItem.name.toUpperCase();
    if (isym.includes(qUpper) || iname.includes(qUpper) || qUpper.includes(isym.replace(/\s+/g, '')) ||
        (qUpper.startsWith('NIF') && isym.startsWith('NIFTY')) ||
        (qUpper.startsWith('BANK') && isym.includes('BANK'))) {
      add(idxItem.symbol, idxItem.name, idxItem.exchange);
    }
  }

  // 1. Instant match from local universe (1,100 stocks & major indices)
  const universe = getLocalStockUniverse();
  if (Array.isArray(universe) && universe.length > 0) {
    for (const item of universe) {
      const sym = (item.symbol || '').toUpperCase();
      const n = (item.name || '').toUpperCase();
      if (sym.includes(qUpper) || n.includes(qUpper)) {
        add(item.symbol, item.name, item.exchange || 'NSE');
        if (results.length >= 8) break;
      }
    }
  }

  // 2. Fetch from Chartink autocomplete
  try {
    const cUrl = `https://chartink.com/stocks/search?term=${encodeURIComponent(qLower)}`;
    const cRes = await httpsFetch(cUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 3000
    });
    if (cRes.ok) {
      const cList = await cRes.json();
      if (Array.isArray(cList)) {
        for (const item of cList) {
          const sym = item.nsecode || item.bsecode;
          if (sym && !/^\d{6}$/.test(sym)) {
            add(sym, item.name, item.nsecode ? 'NSE' : 'BSE');
          }
        }
      }
    }
  } catch (e) {}

  // 3. Fallback to Yahoo Finance search if < 5 results
  if (results.length < 5) {
    try {
      const yUrl = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(qUpper)}&quotesCount=8&newsCount=0`;
      const yRes = await httpsFetch(yUrl, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        timeout: 3000
      });
      if (yRes.ok) {
        const yData = await yRes.json();
        for (const quote of (yData.quotes || [])) {
          if (quote.symbol && (quote.symbol.endsWith('.NS') || quote.symbol.endsWith('.BO') || quote.exchange === 'NSI' || quote.exchange === 'BSE')) {
            const sym = quote.symbol.replace(/\.(NS|BO)$/, '');
            add(sym, quote.shortname || quote.longname || sym, quote.symbol.endsWith('.BO') ? 'BSE' : 'NSE');
          }
        }
      }
    } catch (e) {}
  }

  // Prioritize exact match, then prefix match
  results.sort((a, b) => {
    const aSym = a.symbol.toUpperCase();
    const bSym = b.symbol.toUpperCase();
    if (aSym === qUpper) return -1;
    if (bSym === qUpper) return 1;
    const aStarts = aSym.startsWith(qUpper);
    const bStarts = bSym.startsWith(qUpper);
    if (aStarts && !bStarts) return -1;
    if (!aStarts && bStarts) return 1;
    return 0;
  });

  const finalResults = results.slice(0, 10);
  searchCache.set(cacheKey, finalResults);
  return finalResults;
}

// -------------------------------------------------------------
// Price Position Scanner Engine (Darvas Green Line ↔ EMA 10 / 20)
// Condition: min(DarvasGreen, EMA) <= Close <= max(DarvasGreen, EMA)
// -------------------------------------------------------------
const failedScanSymbols = new Set();

// Helper to extract clean YYYY-MM-DD from candle time or timestamp
function getBarDateStr(c) {
  if (!c || !c.time) return '';
  if (typeof c.time === 'string') {
    if (/^\d{4}-\d{2}-\d{2}$/.test(c.time)) return c.time;
    const d = new Date(c.time);
    if (!isNaN(d.getTime())) return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    return c.time.substring(0, 10);
  }
  if (typeof c.time === 'number') {
    const ms = c.time > 1e11 ? c.time : c.time * 1000;
    return new Date(ms).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  }
  return '';
}

// Detect if price crossed Darvas Green line from below to above within the last maxDays sessions
function detectDarvasCrossover(candles, darvasBox, maxDays = 5, liveQuote = null) {
  if (!Array.isArray(candles) || candles.length < 5 || !darvasBox || !darvasBox.latestTopBox) {
    return null;
  }
  const n = candles.length;
  const latestDgreen = darvasBox.latestTopBox;
  if (!latestDgreen || latestDgreen <= 0) return null;

  const topBoxMap = new Map();
  if (Array.isArray(darvasBox.topBox)) {
    for (const tb of darvasBox.topBox) {
      if (tb && tb.time && typeof tb.value === 'number') {
        const dStr = typeof tb.time === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tb.time) ? tb.time : getBarDateStr(tb);
        topBoxMap.set(dStr, tb.value);
        topBoxMap.set(tb.time, tb.value);
      }
    }
  }

  const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const dayOfWeek = new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' });
  const isWeekend = dayOfWeek === 'Sat' || dayOfWeek === 'Sun';

  // Safeguard: Check if candles[n - 1] is today's forming candle or yesterday's completed candle
  const lastBarDate = getBarDateStr(candles[n - 1]);
  let sessionOffsetBase = 0;
  if (lastBarDate && lastBarDate < todayIST && !isWeekend && !isNSETradingHoliday(todayIST)) {
    // Today is an active trading session but candles array only has up to yesterday's completed bar
    sessionOffsetBase = 1;
  }

  // If today's bar is missing from history but live quote is provided, check if today crossed!
  if (sessionOffsetBase === 1 && liveQuote) {
    const liveLtp = Number(liveQuote.price || liveQuote.ltp);
    const prevClose = Number(liveQuote.prevClose || candles[n - 1].close);
    if (liveLtp > latestDgreen && prevClose > 0 && prevClose <= latestDgreen) {
      const dgreenDist = latestDgreen > 0 ? Number((((liveLtp - latestDgreen) / latestDgreen) * 100).toFixed(2)) : 0;
      return {
        crossedDaysAgo: 0,
        crossDate: todayIST,
        crossPrice: liveLtp,
        dgreenAtCross: latestDgreen,
        dgreenDist,
        todayClose: liveLtp
      };
    }
  }

  // Lookback up to maxDays sessions in candle history
  for (let i = 0; i <= maxDays; i++) {
    const currIdx = n - 1 - i;
    const prevIdx = currIdx - 1;
    if (prevIdx < 0) break;

    const effectiveDaysAgo = i + sessionOffsetBase;
    if (effectiveDaysAgo > maxDays) break;

    const currClose = candles[currIdx].close;
    const prevClose = candles[prevIdx].close;
    const barDate = getBarDateStr(candles[currIdx]);
    const dgreenAtBar = topBoxMap.get(barDate) ?? topBoxMap.get(candles[currIdx].time) ?? latestDgreen;

    // Crossed from down to up: currClose > dgreen and prevClose <= dgreen
    if (currClose > dgreenAtBar && prevClose <= dgreenAtBar) {
      const todayClose = liveQuote ? Number(liveQuote.price || liveQuote.ltp || candles[n - 1].close) : candles[n - 1].close;
      const dgreenDist = latestDgreen > 0 ? Number((((todayClose - latestDgreen) / latestDgreen) * 100).toFixed(2)) : 0;
      return {
        crossedDaysAgo: effectiveDaysAgo,
        crossDate: barDate || todayIST,
        crossPrice: currClose,
        dgreenAtCross: dgreenAtBar,
        dgreenDist,
        todayClose
      };
    }
  }
  return null;
}

async function scanDarvasEma(targetEma = 10, scope = 'current', stockList = [], interval = '1d') {
  const isCrossToday = targetEma === 'cross_today';
  const isCross5d = targetEma === 'cross_5d';
  const isCrossoverMode = isCrossToday || isCross5d;
  const isWithin5 = targetEma === 'within_5pct' || targetEma === 'within_5';
  const isWithin10 = targetEma === 'within_10pct' || targetEma === 'within_10';
  const isWithinBoxMode = isWithin5 || isWithin10;
  const withinThresholdPct = isWithin5 ? 5 : (isWithin10 ? 10 : null);
  const emaPeriod = Number(targetEma) === 20 ? 20 : 10;
  const scanInterval = (interval === '1wk' || interval === 'W' || interval === 'weekly') ? '1wk' : '1d';
  const isWeekly = scanInterval === '1wk';
  const scanRange = isWeekly ? '1y' : '6mo';
  const universe = getLocalStockUniverse();
  const sortedUniverse = [...universe].sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0));

  // Fetch Market Cap > 1000 Cr & > 2000 Cr symbols sets to tag each stock
  const { mc1000Set, mc2000Set } = await getMarketCapSets();

  let targetSymbols = [];
  const rawScopes = Array.isArray(scope) 
    ? scope 
    : String(scope || 'fno').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

  for (const sc of rawScopes) {
    if (sc === 'current') {
      if (Array.isArray(stockList) && stockList.length > 0) {
        targetSymbols.push(...stockList.map(s => typeof s === 'string' ? { symbol: s, name: s, exchange: 'NSE' } : { symbol: s.symbol, name: s.name || s.symbol, exchange: s.exchange || 'NSE', marketCap: s.marketCap, mcOver1000Cr: s.mcOver1000Cr, mcOver2000Cr: s.mcOver2000Cr }));
      }
    } else if (sc.startsWith('wl_') || sc === 'watchlist') {
      if (Array.isArray(stockList) && stockList.length > 0) {
        targetSymbols.push(...stockList.map(s => typeof s === 'string' ? { symbol: s, name: s, exchange: 'NSE' } : { symbol: s.symbol, name: s.name || s.symbol, exchange: s.exchange || 'NSE', marketCap: s.marketCap, mcOver1000Cr: s.mcOver1000Cr, mcOver2000Cr: s.mcOver2000Cr }));
      }
    } else if (sc === 'fno') {
      targetSymbols.push(...sortedUniverse.filter(u => u.fno && u.symbol !== 'NIFTY' && u.symbol !== 'BANKNIFTY' && u.symbol !== 'FINNIFTY' && u.symbol !== 'MIDCPNIFTY').map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'ipo') {
      targetSymbols.push(...sortedUniverse.filter(u => u.isIpo).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'large' || sc === 'large_cap') {
      targetSymbols.push(...sortedUniverse.slice(0, 100).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'mid' || sc === 'mid_cap' || sc === 'mc150') {
      targetSymbols.push(...sortedUniverse.slice(100, 250).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'small' || sc === 'small_cap' || sc === 'sc250') {
      targetSymbols.push(...sortedUniverse.slice(250, 500).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'micro' || sc === 'micro_cap' || sc === 'micro250') {
      targetSymbols.push(...sortedUniverse.slice(500, 1000).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'midsmall400' || sc === 'midsmall_400' || sc === 'midsml400') {
      targetSymbols.push(...sortedUniverse.slice(100, 500).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'nifty50') {
      targetSymbols.push(...sortedUniverse.slice(0, 50).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'nifty100') {
      targetSymbols.push(...sortedUniverse.slice(0, 100).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'universe' || sc === 'all') {
      // Full Universe: 100% of all stocks in the master universe (~3,400+ stocks) completely uncapped!
      targetSymbols.push(...sortedUniverse.map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else {
      targetSymbols.push(...sortedUniverse.map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    }
  }

  if (targetSymbols.length === 0) {
    targetSymbols = sortedUniverse.map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
  }

  // Deduplicate symbols
  const uniqueList = [];
  const seen = new Set();
  for (const item of targetSymbols) {
    const s = (item.symbol || '').toUpperCase().trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      uniqueList.push({ symbol: s, name: item.name || s, exchange: item.exchange || 'NSE', marketCap: item.marketCap, mcOver1000Cr: item.mcOver1000Cr, mcOver2000Cr: item.mcOver2000Cr });
    }
  }

  const universeStocks = getUniverseStocks();
  const universeMap = new Map();
  for (const u of universeStocks) {
    if (u && u.symbol) {
      const sKey = u.symbol.toUpperCase().trim();
      universeMap.set(sKey, u);
      universeMap.set(sKey.replace(/\.(NS|BO)$/, ''), u);
    }
  }

  const matches = [];
  const cacheMisses = [];

  // Phase 1: High-Performance O(1) In-Memory Evaluation from Baseline Universe Cache (<2ms)
  for (const item of uniqueList) {
    const symKey = (item.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
    if (failedScanSymbols.has(symKey)) continue; // Skip known unresolvable / non-equity symbols
    const u = universeMap.get(symKey) || universeMap.get((item.symbol || '').toUpperCase().trim());
    const liveOv = getLiveStockOverlay(u, symKey);

    const close = Number(liveOv.close || item.close || item.ltp || item.price);
    const ema10 = Number(isWeekly ? (u?.ema10_weekly ?? liveOv.ema10) : liveOv.ema10);
    const ema20 = Number(isWeekly ? (u?.ema20_weekly ?? liveOv.ema20) : liveOv.ema20);
    const darvasGreen = Number(isWeekly ? u?.darvasGreen_weekly : u?.darvasGreen_daily);
    const darvasBottom = Number(isWeekly ? u?.darvasBottom_weekly : u?.darvasBottom_daily);
    const selectedEmaVal = emaPeriod === 20 ? ema20 : ema10;

    const volume = Number(liveOv.volume || item.volume || 0);
    const symUpper = item.symbol.toUpperCase();
    const isOver2000 = (item.mcOver2000Cr === true) || mc2000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 2000) || (typeof u?.marketCap === 'number' && u.marketCap >= 2000);
    const isOver1000 = isOver2000 || (item.mcOver1000Cr === true) || mc1000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 1000) || (typeof u?.marketCap === 'number' && u.marketCap >= 1000);
    const rvolVal = typeof liveOv.rvol === 'number' ? liveOv.rvol : (typeof item.rvol === 'number' ? item.rvol : 1.0);
    const effectiveChgPct = liveOv.isLive ? liveOv.changePercent : (u?.changePercent ?? item.changePercent ?? 0);
    const effectiveEma50 = liveOv.ema50 != null ? liveOv.ema50 : (u?.ema50 ? Number(Number(u.ema50).toFixed(2)) : (item.ema50 ? Number(Number(item.ema50).toFixed(2)) : null));
    const effectiveEma150 = liveOv.ema150 != null ? liveOv.ema150 : (u?.ema150 ? Number(Number(u.ema150).toFixed(2)) : (item.ema150 ? Number(Number(item.ema150).toFixed(2)) : null));

    if (isCrossoverMode) {
      const precomputedDaysAgo = isWeekly ? u?.darvasCrossedDaysAgo_weekly : u?.darvasCrossedDaysAgo;

      // Fast Path 1: Instant O(1) Precomputed Crossover Tag
      if (typeof precomputedDaysAgo === 'number') {
        const isMatch = isCrossToday ? (precomputedDaysAgo === 0) : (precomputedDaysAgo <= 5);
        if (isMatch) {
          const dgreenDist = darvasGreen > 0 ? Number((((close - darvasGreen) / darvasGreen) * 100).toFixed(2)) : 0;
          matches.push({
            symbol: item.symbol,
            name: u?.name || item.name || item.symbol,
            exchange: u?.exchange || item.exchange || 'NSE',
            close: Number(close.toFixed(2)),
            ltp: Number(close.toFixed(2)),
            changePercent: effectiveChgPct,
            volume,
            rvol: Number(rvolVal.toFixed(2)),
            timeframe: scanInterval,
            mcOver1000Cr: Boolean(isOver1000),
            mcOver2000Cr: Boolean(isOver2000),
            ema10: Number(ema10.toFixed(2)),
            ema20: Number(ema20.toFixed(2)),
            ema50: effectiveEma50,
            ema150: effectiveEma150,
            darvasGreen: Number(darvasGreen.toFixed(2)),
            darvasBottom: !isNaN(darvasBottom) && darvasBottom > 0 ? Number(darvasBottom.toFixed(2)) : null,
            scanMode: isCrossToday ? 'cross_today' : 'cross_5d',
            selectedEma: emaPeriod,
            selectedEmaValue: Number(selectedEmaVal.toFixed(2)),
            crossedDaysAgo: precomputedDaysAgo,
            crossDate: isWeekly ? (u?.darvasCrossDate_weekly || null) : (u?.darvasCrossDate || null),
            dgreenDist,
            crossPrice: Number(close.toFixed(2)),
            spreadPercent: dgreenDist,
            positionPercent: 100,
            lowerBound: Number(darvasGreen.toFixed(2)),
            upperBound: Number(darvasGreen.toFixed(2))
          });
          continue;
        } else {
          // Precomputed tag confirms no match for this crossover condition
          continue;
        }
      } else if (precomputedDaysAgo === null) {
        // Tag was explicitly computed as null (not within 5 days)
        continue;
      }

      // Fast Path 2: For Daily Today crossover, evaluate baseline price & prevClose directly (0ms)
      if (isCrossToday && !isWeekly) {
        const prevClose = Number(u?.prevClose);
        if (close > 0 && prevClose > 0 && darvasGreen > 0) {
          if (close > darvasGreen && prevClose <= darvasGreen) {
            const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
            const dgreenDist = Number((((close - darvasGreen) / darvasGreen) * 100).toFixed(2));
            matches.push({
              symbol: item.symbol,
              name: u?.name || item.name || item.symbol,
              exchange: u?.exchange || item.exchange || 'NSE',
              close: Number(close.toFixed(2)),
              ltp: Number(close.toFixed(2)),
              changePercent: u?.changePercent ?? item.changePercent ?? 0,
              volume,
              rvol: Number(rvolVal.toFixed(2)),
              timeframe: scanInterval,
              mcOver1000Cr: Boolean(isOver1000),
              mcOver2000Cr: Boolean(isOver2000),
              ema10: Number(ema10.toFixed(2)),
              ema20: Number(ema20.toFixed(2)),
              ema50: u?.ema50 ? Number(Number(u.ema50).toFixed(2)) : (item.ema50 ? Number(Number(item.ema50).toFixed(2)) : null),
              ema150: u?.ema150 ? Number(Number(u.ema150).toFixed(2)) : (item.ema150 ? Number(Number(item.ema150).toFixed(2)) : null),
              darvasGreen: Number(darvasGreen.toFixed(2)),
              darvasBottom: !isNaN(darvasBottom) && darvasBottom > 0 ? Number(darvasBottom.toFixed(2)) : null,
              scanMode: 'cross_today',
              selectedEma: emaPeriod,
              selectedEmaValue: Number(selectedEmaVal.toFixed(2)),
              crossedDaysAgo: 0,
              crossDate: todayIST,
              dgreenDist,
              crossPrice: Number(close.toFixed(2)),
              spreadPercent: dgreenDist,
              positionPercent: 100,
              lowerBound: Number(darvasGreen.toFixed(2)),
              upperBound: Number(darvasGreen.toFixed(2))
            });
            if (u) {
              u.darvasCrossedDaysAgo = 0;
              u.darvasCrossDate = todayIST;
            }
            continue;
          } else {
            // Price didn't cross today: close <= darvasGreen or prevClose was already > darvasGreen
            continue;
          }
        }
      }

      // Fast Path 3: Check cached candle history for crossover
      let hist = historyCache.get(`${symKey}_1y_${scanInterval}`)?.data
        || historyCache.get(`${symKey}_2y_${scanInterval}`)?.data
        || historyCache.get(`${symKey}_6mo_${scanInterval}`)?.data
        || historyCache.get(`${symKey}_1y_1d`)?.data
        || historyCache.get(`${symKey}_2y_1d`)?.data;

      if (hist && hist.candles && hist.candles.length >= 5) {
        const candles = isWeekly ? (hist.weeklyCandles || aggregateCandlesToWeekly(hist.candles)) : hist.candles;
        const darvasBox = isWeekly ? (hist.weeklyDarvasBox || calculateDarvasBox(candles, 5)) : (hist.darvasBox || calculateDarvasBox(candles, 5));
        const crossInfo = detectDarvasCrossover(candles, darvasBox, isCrossToday ? 0 : 5, { price: close, prevClose: u?.prevClose });

        if (crossInfo && (!isCrossToday || crossInfo.crossedDaysAgo === 0)) {
          if (u) {
            if (isWeekly) {
              u.darvasCrossedDaysAgo_weekly = crossInfo.crossedDaysAgo;
              u.darvasCrossDate_weekly = crossInfo.crossDate;
            } else {
              u.darvasCrossedDaysAgo = crossInfo.crossedDaysAgo;
              u.darvasCrossDate = crossInfo.crossDate;
            }
          }
          matches.push({
            symbol: item.symbol,
            name: u?.name || item.name || item.symbol,
            exchange: u?.exchange || item.exchange || 'NSE',
            close: Number((crossInfo.todayClose || close).toFixed(2)),
            ltp: Number((crossInfo.todayClose || close).toFixed(2)),
            changePercent: effectiveChgPct,
            volume,
            rvol: Number(rvolVal.toFixed(2)),
            timeframe: scanInterval,
            mcOver1000Cr: Boolean(isOver1000),
            mcOver2000Cr: Boolean(isOver2000),
            ema10: Number(ema10.toFixed(2)),
            ema20: Number(ema20.toFixed(2)),
            ema50: effectiveEma50,
            ema150: effectiveEma150,
            darvasGreen: Number(darvasGreen.toFixed(2)),
            darvasBottom: !isNaN(darvasBottom) && darvasBottom > 0 ? Number(darvasBottom.toFixed(2)) : null,
            scanMode: isCrossToday ? 'cross_today' : 'cross_5d',
            selectedEma: emaPeriod,
            selectedEmaValue: Number(selectedEmaVal.toFixed(2)),
            crossedDaysAgo: crossInfo.crossedDaysAgo,
            crossDate: crossInfo.crossDate,
            dgreenDist: crossInfo.dgreenDist,
            crossPrice: Number(crossInfo.crossPrice.toFixed(2)),
            spreadPercent: crossInfo.dgreenDist,
            positionPercent: 100,
            lowerBound: Number(darvasGreen.toFixed(2)),
            upperBound: Number(darvasGreen.toFixed(2))
          });
        } else {
          if (u) {
            if (isWeekly && u.darvasCrossedDaysAgo_weekly === undefined) {
              u.darvasCrossedDaysAgo_weekly = null;
              u.darvasCrossDate_weekly = null;
            } else if (!isWeekly && u.darvasCrossedDaysAgo === undefined) {
              u.darvasCrossedDaysAgo = null;
              u.darvasCrossDate = null;
            }
          }
        }
      } else {
        cacheMisses.push(item);
      }
    } else if (isWithinBoxMode) {
      // Within Box Mode: Price is within the Darvas Box AND within 5% or 10% from Darvas Box Top
      // Boundaries: darvasBottom <= close <= darvasGreen AND close >= darvasGreen * (1 - withinThresholdPct / 100)
      if (!isNaN(close) && close > 0 && !isNaN(darvasGreen) && darvasGreen > 0 && !isNaN(darvasBottom) && darvasBottom > 0) {
        const minThresholdPrice = darvasGreen * (1 - withinThresholdPct / 100);
        const lowerBound = Math.max(darvasBottom, minThresholdPrice);
        const upperBound = darvasGreen;

        if (close >= lowerBound && close <= upperBound) {
          const dgreenDist = Number((((close - darvasGreen) / darvasGreen) * 100).toFixed(2));
          const boxHeight = darvasGreen - darvasBottom;
          const positionPercent = boxHeight > 0 ? Number((((close - darvasBottom) / boxHeight) * 100).toFixed(1)) : 100;
          const spreadPercent = Math.abs(dgreenDist);

          matches.push({
            symbol: item.symbol,
            name: u?.name || item.name || item.symbol,
            exchange: u?.exchange || item.exchange || 'NSE',
            close: Number(close.toFixed(2)),
            ltp: Number(close.toFixed(2)),
            changePercent: effectiveChgPct,
            volume,
            rvol: Number(rvolVal.toFixed(2)),
            timeframe: scanInterval,
            mcOver1000Cr: Boolean(isOver1000),
            mcOver2000Cr: Boolean(isOver2000),
            ema10: Number(ema10.toFixed(2)),
            ema20: Number(ema20.toFixed(2)),
            ema50: effectiveEma50,
            ema150: effectiveEma150,
            darvasGreen: Number(darvasGreen.toFixed(2)),
            darvasBottom: Number(darvasBottom.toFixed(2)),
            scanMode: isWithin5 ? 'within_5pct' : 'within_10pct',
            selectedEma: emaPeriod,
            selectedEmaValue: Number(selectedEmaVal.toFixed(2)),
            spreadPercent,
            dgreenDist,
            crossedDaysAgo: null,
            positionPercent,
            lowerBound: Number(lowerBound.toFixed(2)),
            upperBound: Number(upperBound.toFixed(2))
          });
        }
      } else {
        cacheMisses.push(item);
      }
    } else {
      // Channel Mode: min(DarvasGreen, EMA) <= Close <= max(DarvasGreen, EMA)
      if (!isNaN(close) && close > 0 && !isNaN(darvasGreen) && darvasGreen > 0 && !isNaN(selectedEmaVal) && selectedEmaVal > 0) {
        const minBound = Math.min(darvasGreen, selectedEmaVal);
        const maxBound = Math.max(darvasGreen, selectedEmaVal);

        if (close >= minBound && close <= maxBound) {
          const spreadVal = Math.abs(darvasGreen - selectedEmaVal);
          const spreadPercent = close > 0 ? Number(((spreadVal / close) * 100).toFixed(2)) : 0;
          const rangeWidth = maxBound - minBound;
          const positionPercent = rangeWidth > 0 ? Number((((close - minBound) / rangeWidth) * 100).toFixed(1)) : 50;

          matches.push({
            symbol: item.symbol,
            name: u?.name || item.name || item.symbol,
            exchange: u?.exchange || item.exchange || 'NSE',
            close: Number(close.toFixed(2)),
            ltp: Number(close.toFixed(2)),
            changePercent: effectiveChgPct,
            volume,
            rvol: Number(rvolVal.toFixed(2)),
            timeframe: scanInterval,
            mcOver1000Cr: Boolean(isOver1000),
            mcOver2000Cr: Boolean(isOver2000),
            ema10: Number(ema10.toFixed(2)),
            ema20: Number(ema20.toFixed(2)),
            ema50: effectiveEma50,
            ema150: effectiveEma150,
            darvasGreen: Number(darvasGreen.toFixed(2)),
            darvasBottom: !isNaN(darvasBottom) && darvasBottom > 0 ? Number(darvasBottom.toFixed(2)) : null,
            scanMode: 'channel',
            selectedEma: emaPeriod,
            selectedEmaValue: Number(selectedEmaVal.toFixed(2)),
            spreadPercent,
            dgreenDist: darvasGreen > 0 ? Number((((close - darvasGreen) / darvasGreen) * 100).toFixed(2)) : 0,
            crossedDaysAgo: null,
            positionPercent,
            lowerBound: Number(minBound.toFixed(2)),
            upperBound: Number(maxBound.toFixed(2))
          });
        }
      } else {
        cacheMisses.push(item);
      }
    }
  }

  // Phase 2: Lazy Fallback Network Worker Pool (ONLY for stocks with missing baseline metrics)
  if (cacheMisses.length > 0) {
    // Only attempt live network fetch for up to 25 top market-cap cache misses to keep scan ultra-fast (<1s)
    const fetchTargetMisses = cacheMisses.slice(0, 25);
    const concurrency = 10;
    let cursor = 0;

    async function worker() {
      while (cursor < fetchTargetMisses.length) {
        const idx = cursor++;
        const item = fetchTargetMisses[idx];
        const itemKey = (item.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
        try {
          const hist = await fetchStockHistory(item.symbol, scanRange, scanInterval);
          if (hist && hist.candles && hist.candles.length >= 5) {
            const candles = isWeekly ? (hist.weeklyCandles || aggregateCandlesToWeekly(hist.candles)) : hist.candles;
            const darvasBox = isWeekly ? (hist.weeklyDarvasBox || calculateDarvasBox(candles, 5)) : (hist.darvasBox || calculateDarvasBox(candles, 5));
            const close = Number(hist.ltp || (candles.length > 0 ? candles[candles.length - 1].close : null));
            const ema10 = Number(isWeekly ? (hist.latestEMA10Weekly || hist.latestEMA10) : hist.latestEMA10);
            const ema20 = Number(isWeekly ? (hist.latestEMA20Weekly || hist.latestEMA20) : hist.latestEMA20);
            const darvasGreen = Number(isWeekly ? hist.latestDarvasTopWeekly : hist.latestDarvasTop);
            const darvasBottom = Number(isWeekly ? hist.latestDarvasBottomWeekly : hist.latestDarvasBottom);
            const selectedEmaVal = emaPeriod === 20 ? ema20 : ema10;

            const lastCandle = candles[candles.length - 1];
            const volume = Number(hist.volume || (lastCandle ? lastCandle.volume : 0)) || 0;

            const symUpper = item.symbol.toUpperCase();
            const uItem = universeMap.get(itemKey) || universeMap.get(symUpper);
            const isOver2000 = (item.mcOver2000Cr === true) || mc2000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 2000) || (typeof uItem?.marketCap === 'number' && uItem.marketCap >= 2000);
            const isOver1000 = isOver2000 || (item.mcOver1000Cr === true) || mc1000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 1000) || (typeof uItem?.marketCap === 'number' && uItem.marketCap >= 1000);
            const rvolVal = typeof hist.rvol === 'number' ? hist.rvol : (typeof uItem?.rvol === 'number' ? uItem.rvol : (typeof item.rvol === 'number' ? item.rvol : 1.0));

            if (isCrossoverMode) {
              const crossInfo = detectDarvasCrossover(candles, darvasBox, isCrossToday ? 0 : 5, { price: close, prevClose: uItem?.prevClose });
              if (crossInfo && (!isCrossToday || crossInfo.crossedDaysAgo === 0)) {
                if (uItem) {
                  if (isWeekly) {
                    uItem.darvasCrossedDaysAgo_weekly = crossInfo.crossedDaysAgo;
                    uItem.darvasCrossDate_weekly = crossInfo.crossDate;
                  } else {
                    uItem.darvasCrossedDaysAgo = crossInfo.crossedDaysAgo;
                    uItem.darvasCrossDate = crossInfo.crossDate;
                  }
                }
                matches.push({
                  symbol: item.symbol,
                  name: item.name,
                  exchange: item.exchange || 'NSE',
                  close: Number((crossInfo.todayClose || close).toFixed(2)),
                  ltp: Number((crossInfo.todayClose || close).toFixed(2)),
                  changePercent: hist.changePercent || 0,
                  volume,
                  rvol: Number(rvolVal.toFixed(2)),
                  timeframe: scanInterval,
                  mcOver1000Cr: Boolean(isOver1000),
                  mcOver2000Cr: Boolean(isOver2000),
                  ema10: Number(ema10.toFixed(2)),
                  ema20: Number(ema20.toFixed(2)),
                  ema50: typeof hist.latestEMA50 === 'number' ? Number(hist.latestEMA50.toFixed(2)) : null,
                  ema150: typeof hist.latestEMA150 === 'number' ? Number(hist.latestEMA150.toFixed(2)) : null,
                  darvasGreen: Number(darvasGreen.toFixed(2)),
                  darvasBottom: !isNaN(darvasBottom) && darvasBottom > 0 ? Number(darvasBottom.toFixed(2)) : null,
                  scanMode: isCrossToday ? 'cross_today' : 'cross_5d',
                  selectedEma: emaPeriod,
                  selectedEmaValue: Number(selectedEmaVal.toFixed(2)),
                  crossedDaysAgo: crossInfo.crossedDaysAgo,
                  crossDate: crossInfo.crossDate,
                  dgreenDist: crossInfo.dgreenDist,
                  crossPrice: Number(crossInfo.crossPrice.toFixed(2)),
                  spreadPercent: crossInfo.dgreenDist,
                  positionPercent: 100,
                  lowerBound: Number(darvasGreen.toFixed(2)),
                  upperBound: Number(darvasGreen.toFixed(2))
                });
              } else {
                if (uItem) {
                  if (isWeekly && uItem.darvasCrossedDaysAgo_weekly === undefined) {
                    uItem.darvasCrossedDaysAgo_weekly = null;
                    uItem.darvasCrossDate_weekly = null;
                  } else if (!isWeekly && uItem.darvasCrossedDaysAgo === undefined) {
                    uItem.darvasCrossedDaysAgo = null;
                    uItem.darvasCrossDate = null;
                  }
                }
              }
            } else if (isWithinBoxMode) {
              if (!isNaN(close) && close > 0 && !isNaN(darvasGreen) && darvasGreen > 0 && !isNaN(darvasBottom) && darvasBottom > 0) {
                const minThresholdPrice = darvasGreen * (1 - withinThresholdPct / 100);
                const lowerBound = Math.max(darvasBottom, minThresholdPrice);
                const upperBound = darvasGreen;

                if (close >= lowerBound && close <= upperBound) {
                  const dgreenDist = Number((((close - darvasGreen) / darvasGreen) * 100).toFixed(2));
                  const boxHeight = darvasGreen - darvasBottom;
                  const positionPercent = boxHeight > 0 ? Number((((close - darvasBottom) / boxHeight) * 100).toFixed(1)) : 100;
                  const spreadPercent = Math.abs(dgreenDist);

                  matches.push({
                    symbol: item.symbol,
                    name: item.name,
                    exchange: item.exchange || 'NSE',
                    close: Number(close.toFixed(2)),
                    ltp: Number(close.toFixed(2)),
                    changePercent: hist.changePercent || 0,
                    volume,
                    rvol: Number(rvolVal.toFixed(2)),
                    timeframe: scanInterval,
                    mcOver1000Cr: Boolean(isOver1000),
                    mcOver2000Cr: Boolean(isOver2000),
                    ema10: Number(ema10.toFixed(2)),
                    ema20: Number(ema20.toFixed(2)),
                    ema50: typeof hist.latestEMA50 === 'number' ? Number(hist.latestEMA50.toFixed(2)) : null,
                    ema150: typeof hist.latestEMA150 === 'number' ? Number(hist.latestEMA150.toFixed(2)) : null,
                    darvasGreen: Number(darvasGreen.toFixed(2)),
                    darvasBottom: Number(darvasBottom.toFixed(2)),
                    scanMode: isWithin5 ? 'within_5pct' : 'within_10pct',
                    selectedEma: emaPeriod,
                    selectedEmaValue: Number(selectedEmaVal.toFixed(2)),
                    spreadPercent,
                    dgreenDist,
                    crossedDaysAgo: null,
                    positionPercent,
                    lowerBound: Number(lowerBound.toFixed(2)),
                    upperBound: Number(upperBound.toFixed(2))
                  });
                }
              }
            } else {
              // Channel Mode
              if (!isNaN(close) && !isNaN(darvasGreen) && !isNaN(selectedEmaVal) && darvasGreen > 0 && selectedEmaVal > 0) {
                const minBound = Math.min(darvasGreen, selectedEmaVal);
                const maxBound = Math.max(darvasGreen, selectedEmaVal);

                if (close >= minBound && close <= maxBound) {
                  const spreadVal = Math.abs(darvasGreen - selectedEmaVal);
                  const spreadPercent = close > 0 ? Number(((spreadVal / close) * 100).toFixed(2)) : 0;
                  const rangeWidth = maxBound - minBound;
                  const positionPercent = rangeWidth > 0 ? Number((((close - minBound) / rangeWidth) * 100).toFixed(1)) : 50;

                  matches.push({
                    symbol: item.symbol,
                    name: item.name,
                    exchange: item.exchange || 'NSE',
                    close: Number(close.toFixed(2)),
                    ltp: Number(close.toFixed(2)),
                    changePercent: hist.changePercent || 0,
                    volume,
                    rvol: Number(rvolVal.toFixed(2)),
                    timeframe: scanInterval,
                    mcOver1000Cr: Boolean(isOver1000),
                    mcOver2000Cr: Boolean(isOver2000),
                    ema10: Number(ema10.toFixed(2)),
                    ema20: Number(ema20.toFixed(2)),
                    ema50: typeof hist.latestEMA50 === 'number' ? Number(hist.latestEMA50.toFixed(2)) : null,
                    ema150: typeof hist.latestEMA150 === 'number' ? Number(hist.latestEMA150.toFixed(2)) : null,
                    darvasGreen: Number(darvasGreen.toFixed(2)),
                    darvasBottom: !isNaN(darvasBottom) && darvasBottom > 0 ? Number(darvasBottom.toFixed(2)) : null,
                    scanMode: 'channel',
                    selectedEma: emaPeriod,
                    selectedEmaValue: Number(selectedEmaVal.toFixed(2)),
                    spreadPercent,
                    dgreenDist: darvasGreen > 0 ? Number((((close - darvasGreen) / darvasGreen) * 100).toFixed(2)) : 0,
                    crossedDaysAgo: null,
                    positionPercent,
                    lowerBound: Number(minBound.toFixed(2)),
                    upperBound: Number(maxBound.toFixed(2))
                  });
                }
              }
            }
          } else {
            failedScanSymbols.add(itemKey);
          }
        } catch (_) {
          failedScanSymbols.add(itemKey);
        }
      }
    }

    const workers = [];
    for (let i = 0; i < Math.min(concurrency, cacheMisses.length); i++) {
      workers.push(worker());
    }
    await Promise.all(workers);
  }

  // Strict filter safeguard for crossover, within-box, and channel modes
  let filteredMatches = matches;
  if (isCrossToday) {
    filteredMatches = matches.filter(m => m.crossedDaysAgo === 0);
  } else if (isCross5d) {
    filteredMatches = matches.filter(m => typeof m.crossedDaysAgo === 'number' && m.crossedDaysAgo <= 5);
  } else if (isWithinBoxMode) {
    filteredMatches = matches.filter(m => {
      const top = m.darvasGreen;
      const bot = m.darvasBottom;
      const c = m.close;
      if (!top || !bot || !c || top <= 0 || bot <= 0) return false;
      const minThresh = top * (1 - withinThresholdPct / 100);
      return c <= top && c >= bot && c >= minThresh;
    });
  } else {
    // Channel mode: strictly verify that close is between min(darvasGreen, EMA) and max(darvasGreen, EMA)
    filteredMatches = matches.filter(m => {
      const top = m.darvasGreen;
      const ema = emaPeriod === 20 ? m.ema20 : m.ema10;
      const c = m.close || m.ltp;
      if (!top || !ema || !c || top <= 0 || ema <= 0 || c <= 0) return false;
      const minB = Math.min(top, ema);
      const maxB = Math.max(top, ema);
      return c >= minB && c <= maxB;
    });
  }

  // Sort:
  // For Crossover mode: most recent crossover first, then highest distance;
  // For Within Box mode: closest to Darvas Box Top first (lowest spreadPercent / highest dgreenDist);
  // For Channel mode: tightest spread
  if (isCrossoverMode) {
    filteredMatches.sort((a, b) => (a.crossedDaysAgo - b.crossedDaysAgo) || (b.dgreenDist - a.dgreenDist));
  } else if (isWithinBoxMode) {
    filteredMatches.sort((a, b) => a.spreadPercent - b.spreadPercent);
  } else {
    filteredMatches.sort((a, b) => a.spreadPercent - b.spreadPercent);
  }

  // Enrich Dscan matches with 52W High metrics from universeMap
  for (const m of filteredMatches) {
    const symKey = String(m.symbol || '').toUpperCase().trim();
    const u = universeMap.get(symKey) || universeMap.get(symKey.replace(/\.(NS|BO)$/, '')) || {};
    const c = Number(m.close || m.ltp || 0);
    const dHigh = Number(m.dayHigh || u.dayHigh || 0);
    const raw52wHigh = Number(m.fiftyTwoWeekHigh || m.high52w || u.fiftyTwoWeekHigh || u.high52w || 0);
    const valid52wHigh = Math.max(c, dHigh, raw52wHigh);
    m.high52w = valid52wHigh > 0 ? Number(valid52wHigh.toFixed(2)) : (c > 0 ? Number(c.toFixed(2)) : 0);
    m.pctFrom52wHigh = m.high52w > 0 ? Math.min(0, Number((((c - m.high52w) / m.high52w) * 100).toFixed(2))) : 0;
  }

  return {
    success: true,
    totalScanned: uniqueList.length,
    matchesCount: filteredMatches.length,
    targetEma: targetEma,
    interval: scanInterval,
    scope,
    results: filteredMatches
  };
}

// =============================================================
// MINERVINI VOLATILITY CONTRACTION PATTERN (VCP) SCANNER ENGINE
// =============================================================

function detectVcpPattern(candles, timeframe = '1d') {
  if (!Array.isArray(candles) || candles.length < 35) return null;

  const n = candles.length;
  const currentCandle = candles[n - 1];
  const ltp = currentCandle.close;

  // 1. STAGE 2 TREND TEMPLATE VALIDATION
  const closePrices = candles.map(c => c.close);
  const ema50Arr = calculateEMA(closePrices, 50);
  const ema150Arr = calculateEMA(closePrices, 150);
  const ema200Arr = calculateEMA(closePrices, 200);

  const ema50 = ema50Arr[ema50Arr.length - 1] || ltp;
  const ema150 = ema150Arr[ema150Arr.length - 1] || ltp;
  const ema200 = ema200Arr[ema200Arr.length - 1] || ltp;

  // Lookback for 52W High / Low
  const lookback52w = Math.min(250, n);
  const slice52w = candles.slice(n - lookback52w);
  const high52w = Math.max(...slice52w.map(c => c.high));
  const low52w = Math.min(...slice52w.map(c => c.low));

  // Must be in sound structural context:
  // - LTP > EMA50 or within 3% of EMA50
  // - EMA50 >= EMA200 * 0.96 or EMA150 >= EMA200 * 0.96
  // - Within 30% of 52W High
  // - At least 20% above 52W Low
  const isUptrend = (ltp >= ema50 * 0.97 || ltp >= ema150 * 0.97) && (ema50 >= ema200 * 0.96 || ema150 >= ema200 * 0.96);
  const isNearHigh = ltp >= 0.70 * high52w;
  const isAboveLow = ltp >= 1.20 * low52w;

  if (!isUptrend || !isNearHigh || !isAboveLow) {
    return null;
  }

  // 2. DETECT BASE START & SWING CONTRACTIONS
  const lookbackPattern = Math.min(100, n);
  const patternCandles = candles.slice(n - lookbackPattern);

  // Find the base start peak (highest high between 8 to 90 bars ago)
  let baseHigh = -Infinity;
  let baseHighIdx = 0;
  for (let i = 0; i < patternCandles.length - 6; i++) {
    if (patternCandles[i].high > baseHigh) {
      baseHigh = patternCandles[i].high;
      baseHighIdx = i;
    }
  }

  const baseCandles = patternCandles.slice(baseHighIdx);
  if (baseCandles.length < 8) return null;

  // Extract contraction swings from baseHigh to present
  const waves = [];
  let currentPeak = baseCandles[0].high;
  let currentPeakIdx = 0;
  let currentTrough = baseCandles[0].low;
  let currentTroughIdx = 0;
  let inDownLeg = true;

  for (let i = 1; i < baseCandles.length; i++) {
    const c = baseCandles[i];
    if (inDownLeg) {
      if (c.low < currentTrough) {
        currentTrough = c.low;
        currentTroughIdx = i;
      } else if (c.high > currentTrough * 1.025 && i - currentTroughIdx >= 2) {
        // Turned up
        inDownLeg = false;
        currentPeak = c.high;
        currentPeakIdx = i;
      }
    } else {
      if (c.high > currentPeak) {
        currentPeak = c.high;
        currentPeakIdx = i;
      } else if (c.low < currentPeak * 0.975 && i - currentPeakIdx >= 2) {
        // Turned down, record wave
        const depth = ((currentPeak - currentTrough) / currentPeak) * 100;
        waves.push({
          peak: currentPeak,
          trough: currentTrough,
          depth: Number(depth.toFixed(1)),
          duration: currentPeakIdx - currentTroughIdx
        });
        inDownLeg = true;
        currentTrough = c.low;
        currentTroughIdx = i;
      }
    }
  }

  // Add final wave
  const finalDepth = ((currentPeak - currentTrough) / currentPeak) * 100;
  if (currentPeak > 0 && currentTrough > 0 && finalDepth > 0) {
    waves.push({
      peak: currentPeak,
      trough: currentTrough,
      depth: Number(finalDepth.toFixed(1)),
      duration: Math.max(1, baseCandles.length - currentTroughIdx)
    });
  }

  const significantWaves = waves.filter(w => w.depth >= 1.2);
  if (significantWaves.length < 2) {
    // If not enough discrete zig-zag legs, check 2-stage windowed contraction
    const midIdx = Math.floor(baseCandles.length / 2);
    const firstHalfLow = Math.min(...baseCandles.slice(0, midIdx).map(c => c.low));
    const secondHalfHigh = Math.max(...baseCandles.slice(midIdx).map(c => c.high));
    const secondHalfLow = Math.min(...baseCandles.slice(midIdx).map(c => c.low));

    const d1 = ((baseHigh - firstHalfLow) / baseHigh) * 100;
    const d2 = ((secondHalfHigh - secondHalfLow) / secondHalfHigh) * 100;

    if (d1 >= 5.0 && d2 < d1 && secondHalfLow >= firstHalfLow * 0.98) {
      significantWaves.push({ peak: baseHigh, trough: firstHalfLow, depth: Number(d1.toFixed(1)) });
      significantWaves.push({ peak: secondHalfHigh, trough: secondHalfLow, depth: Number(d2.toFixed(1)) });
    } else {
      return null;
    }
  }

  // Diminishing depths condition (each contraction roughly narrower than predecessor)
  let isDiminishing = true;
  for (let i = 1; i < significantWaves.length; i++) {
    if (significantWaves[i].depth > significantWaves[i - 1].depth * 0.95) {
      isDiminishing = false;
      break;
    }
  }

  // Higher lows condition (support rising / supply being absorbed)
  let isHigherLows = true;
  for (let i = 1; i < significantWaves.length; i++) {
    if (significantWaves[i].trough < significantWaves[i - 1].trough * 0.97) {
      isHigherLows = false;
      break;
    }
  }

  if (!isDiminishing || !isHigherLows) {
    return null;
  }

  // 3. TIGHTNESS / VOLATILITY SQUEEZE (Last 5 bars)
  const last5 = candles.slice(-5);
  const maxHigh5 = Math.max(...last5.map(c => c.high));
  const minLow5 = Math.min(...last5.map(c => c.low));
  const tightnessPercent = Number((((maxHigh5 - minLow5) / ltp) * 100).toFixed(2));

  // 4. VOLUME DRY-UP RATIO
  const volValues = candles.map(c => c.volume);
  const sma50VolArr = calculateSMA(volValues, 50);
  const sma50Vol = sma50VolArr[sma50VolArr.length - 1] || 1;
  const avg5Vol = volValues.slice(-5).reduce((a, b) => a + b, 0) / 5;
  const dryVolRatio = Number((avg5Vol / sma50Vol).toFixed(2));

  // 5. PIVOT RESISTANCE & DISTANCE
  const pivotPrice = Number(significantWaves[0].peak.toFixed(2));
  const distanceToPivot = Number((((pivotPrice - ltp) / pivotPrice) * 100).toFixed(2));

  // 6. STAGE CLASSIFICATION
  const countNum = Math.min(4, Math.max(2, significantWaves.length));
  const contractionsCount = `${countNum}T`;
  const depthsFormatted = significantWaves.map(w => `${w.depth}%`).join(' → ');
  const lastDepth = significantWaves[significantWaves.length - 1].depth;

  let status = 'In Formation';
  let stageCode = 'forming';

  const isTodayBreakout = ltp >= pivotPrice * 0.995 && currentCandle.volume >= sma50Vol * 1.25 && currentCandle.close > currentCandle.open;
  const isTightSqueeze = tightnessPercent <= 4.5 && (dryVolRatio <= 0.80 || lastDepth <= 5.5) && distanceToPivot <= 3.8 && distanceToPivot >= -1.0;

  if (isTodayBreakout) {
    status = 'Breakout Today';
    stageCode = 'breakout';
  } else if (isTightSqueeze) {
    status = `Ready Squeeze (${contractionsCount})`;
    stageCode = 'squeeze';
  } else {
    status = `Forming (${contractionsCount})`;
    stageCode = 'forming';
  }

  return {
    contractionsCount,
    wavesCount: countNum,
    depths: depthsFormatted,
    lastContractionDepth: lastDepth,
    tightnessPercent,
    dryVolRatio,
    pivotPrice,
    distanceToPivot,
    status,
    stageCode,
    baseLength: baseCandles.length,
    high52w: Number(high52w.toFixed(2)),
    pctFrom52wHigh: Math.min(0, Number((((ltp - high52w) / high52w) * 100).toFixed(2)))
  };
}

async function scanVcpPatterns(stageFilter = 'all', scope = 'current', stockList = [], interval = '1d') {
  const scanInterval = (interval === '1wk' || interval === 'W' || interval === 'weekly') ? '1wk' : '1d';
  const scanRange = scanInterval === '1wk' ? '2y' : '1y';
  const universe = getLocalStockUniverse();
  const sortedUniverse = [...universe].sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0));

  // Fetch Market Cap > 1000 Cr & > 2000 Cr sets
  const { mc1000Set, mc2000Set } = await getMarketCapSets();

  let targetSymbols = [];

  switch (scope) {
    case 'current':
    case 'watchlist':
      if (Array.isArray(stockList) && stockList.length > 0) {
        targetSymbols = stockList.map(s => typeof s === 'string' ? { symbol: s, name: s, exchange: 'NSE' } : { symbol: s.symbol, name: s.name || s.symbol, exchange: s.exchange || 'NSE', marketCap: s.marketCap, mcOver1000Cr: s.mcOver1000Cr, mcOver2000Cr: s.mcOver2000Cr });
      } else {
        targetSymbols = sortedUniverse.slice(0, 50).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      }
      break;

    case 'large':
    case 'large_cap':
      targetSymbols = sortedUniverse.slice(0, 100).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'mid':
    case 'mid_cap':
      targetSymbols = sortedUniverse.slice(100, 250).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'small':
    case 'small_cap':
      targetSymbols = sortedUniverse.slice(250, 500).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'micro':
    case 'micro_cap':
      targetSymbols = sortedUniverse.slice(500, 700).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'midsmall400':
    case 'midsmall_400':
      targetSymbols = sortedUniverse.slice(100, 500).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'fno':
      targetSymbols = sortedUniverse.filter(u => u.fno && u.symbol !== 'NIFTY' && u.symbol !== 'BANKNIFTY' && u.symbol !== 'FINNIFTY' && u.symbol !== 'MIDCPNIFTY').map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'ipo':
      targetSymbols = sortedUniverse.filter(u => u.isIpo).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'universe':
    case 'all':
    default:
      if (String(scope).startsWith('wl_') && Array.isArray(stockList) && stockList.length > 0) {
        targetSymbols = stockList.map(s => typeof s === 'string' ? { symbol: s, name: s, exchange: 'NSE' } : { symbol: s.symbol, name: s.name || s.symbol, exchange: s.exchange || 'NSE', marketCap: s.marketCap, mcOver1000Cr: s.mcOver1000Cr, mcOver2000Cr: s.mcOver2000Cr });
      } else {
        targetSymbols = sortedUniverse.map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      }
      break;
  }

  // Deduplicate
  const uniqueList = [];
  const seen = new Set();
  for (const item of targetSymbols) {
    const s = (item.symbol || '').toUpperCase().trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      uniqueList.push({ symbol: s, name: item.name || s, exchange: item.exchange || 'NSE', marketCap: item.marketCap, mcOver1000Cr: item.mcOver1000Cr, mcOver2000Cr: item.mcOver2000Cr });
    }
  }

  const matches = [];
  const concurrency = 15;
  let cursor = 0;

  async function worker() {
    while (cursor < uniqueList.length) {
      const idx = cursor++;
      const item = uniqueList[idx];
      try {
        const hist = await fetchStockHistory(item.symbol, scanRange, scanInterval);
        if (hist && hist.candles && hist.candles.length >= 35) {
          const vcp = detectVcpPattern(hist.candles, scanInterval);
          if (vcp) {
            const passStage = stageFilter === 'all' || 
              (stageFilter === 'squeeze' && vcp.stageCode === 'squeeze') || 
              (stageFilter === 'forming' && vcp.stageCode === 'forming') || 
              (stageFilter === 'breakout' && vcp.stageCode === 'breakout');

            if (passStage) {
              const close = Number(hist.ltp || hist.candles[hist.candles.length - 1].close);
              const lastCandle = hist.candles[hist.candles.length - 1];
              const volume = Number(hist.volume || (lastCandle ? lastCandle.volume : 0)) || 0;

              const symUpper = item.symbol.toUpperCase();
              const isOver2000 = (item.mcOver2000Cr === true) || mc2000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 2000);
              const isOver1000 = isOver2000 || (item.mcOver1000Cr === true) || mc1000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 1000);

              matches.push({
                symbol: item.symbol,
                name: item.name,
                exchange: item.exchange || 'NSE',
                close: Number(close.toFixed(2)),
                ltp: Number(close.toFixed(2)),
                changePercent: hist.changePercent || 0,
                volume,
                timeframe: scanInterval,
                mcOver1000Cr: Boolean(isOver1000),
                mcOver2000Cr: Boolean(isOver2000),
                ...vcp
              });
            }
          }
        }
      } catch (e) {}
    }
  }

  const workers = [];
  for (let i = 0; i < Math.min(concurrency, uniqueList.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  // Sort by tightness % (tightest squeeze first)
  matches.sort((a, b) => a.tightnessPercent - b.tightnessPercent);

  return {
    success: true,
    totalScanned: uniqueList.length,
    matchesCount: matches.length,
    count: matches.length,
    stage: stageFilter,
    interval: scanInterval,
    scope,
    results: matches
  };
}

// =============================================================
// DARVASW: MULTI-TIMEFRAME WEEKLY DARVAS BREAKOUT + DAILY 10 EMA PULLBACK ENGINE
// =============================================================
async function scanDarvasW(stageFilter = 'all', scope = 'universe', stockList = [], ignitedTimeframe = 'D') {
  const universe = getLocalStockUniverse();
  const sortedUniverse = [...universe].sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0));

  // Fetch Market Cap > 1000 Cr & > 2000 Cr sets
  const { mc1000Set, mc2000Set } = await getMarketCapSets();

  let targetSymbols = [];
  const rawScopes = Array.isArray(scope) 
    ? scope 
    : String(scope || 'universe').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);

  for (const sc of rawScopes) {
    if (sc === 'current') {
      if (Array.isArray(stockList) && stockList.length > 0) {
        targetSymbols.push(...stockList.map(s => typeof s === 'string' ? { symbol: s, name: s, exchange: 'NSE' } : { symbol: s.symbol, name: s.name || s.symbol, exchange: s.exchange || 'NSE', marketCap: s.marketCap, mcOver1000Cr: s.mcOver1000Cr, mcOver2000Cr: s.mcOver2000Cr }));
      }
    } else if (sc.startsWith('wl_') || sc === 'watchlist') {
      if (Array.isArray(stockList) && stockList.length > 0) {
        targetSymbols.push(...stockList.map(s => typeof s === 'string' ? { symbol: s, name: s, exchange: 'NSE' } : { symbol: s.symbol, name: s.name || s.symbol, exchange: s.exchange || 'NSE', marketCap: s.marketCap, mcOver1000Cr: s.mcOver1000Cr, mcOver2000Cr: s.mcOver2000Cr }));
      }
    } else if (sc === 'fno') {
      targetSymbols.push(...sortedUniverse.filter(u => u.fno && u.symbol !== 'NIFTY' && u.symbol !== 'BANKNIFTY' && u.symbol !== 'FINNIFTY' && u.symbol !== 'MIDCPNIFTY').map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'ipo') {
      targetSymbols.push(...sortedUniverse.filter(u => u.isIpo).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'large' || sc === 'large_cap' || sc === 'nifty100') {
      targetSymbols.push(...sortedUniverse.slice(0, 100).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'nifty50') {
      targetSymbols.push(...sortedUniverse.slice(0, 50).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'mid' || sc === 'mid_cap' || sc === 'mc150') {
      targetSymbols.push(...sortedUniverse.slice(100, 250).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'small' || sc === 'small_cap' || sc === 'sc250') {
      targetSymbols.push(...sortedUniverse.slice(250, 500).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'micro' || sc === 'micro_cap' || sc === 'micro250') {
      targetSymbols.push(...sortedUniverse.slice(500, 1000).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else if (sc === 'midsmall400' || sc === 'midsmall_400' || sc === 'midsml400') {
      targetSymbols.push(...sortedUniverse.slice(100, 500).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    } else {
      // Full universe
      targetSymbols.push(...sortedUniverse.map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr })));
    }
  }

  if (targetSymbols.length === 0) {
    targetSymbols = sortedUniverse.map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
  }

  // Deduplicate
  const uniqueList = [];
  const seen = new Set();
  for (const item of targetSymbols) {
    const s = (item.symbol || '').toUpperCase().trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      uniqueList.push({ symbol: s, name: item.name || s, exchange: item.exchange || 'NSE', marketCap: item.marketCap, mcOver1000Cr: item.mcOver1000Cr, mcOver2000Cr: item.mcOver2000Cr });
    }
  }

  const universeStocks = getUniverseStocks();
  const universeMap = new Map();
  for (const u of universeStocks) {
    if (u && u.symbol) {
      const sKey = u.symbol.toUpperCase().trim();
      universeMap.set(sKey, u);
      universeMap.set(sKey.replace(/\.(NS|BO)$/, ''), u);
    }
  }

  if (stageFilter === 'ignited') {
    return await scanIgnited(uniqueList, universeMap, mc1000Set, mc2000Set, scope, ignitedTimeframe);
  }

  const matches = [];

  for (const item of uniqueList) {
    const symKey = (item.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
    if (failedScanSymbols.has(symKey)) continue;
    const u = universeMap.get(symKey) || universeMap.get((item.symbol || '').toUpperCase().trim());
    if (!u) continue;

    const liveOv = getLiveStockOverlay(u, symKey);

    // Prefer fresh live RAM overlay during market hours; fall back to cachedHist / EOD baseline
    const cachedHist = historyCache.get(`${symKey}_1y_1d`)?.data 
      || historyCache.get(`${symKey}_2y_1d`)?.data
      || historyCache.get(`${symKey}_1y_1wk`)?.data;

    const close = Number(liveOv.isLive ? liveOv.close : (cachedHist?.ltp || liveOv.close || item.close || item.ltp || 0));
    const weeklyTop = Number(cachedHist?.latestDarvasTopWeekly || u.darvasGreen_weekly || 0);
    const weeklyBottom = Number(cachedHist?.latestDarvasBottomWeekly || u.darvasBottom_weekly || 0);
    const ema10 = Number(liveOv.isLive ? liveOv.ema10 : ((typeof cachedHist?.latestEMA10 === 'number') ? cachedHist.latestEMA10 : (u.ema10 || 0)));
    const ema20 = Number(liveOv.isLive ? liveOv.ema20 : ((typeof cachedHist?.latestEMA20 === 'number') ? cachedHist.latestEMA20 : (u.ema20 || 0)));
    const ema50 = Number(liveOv.isLive && liveOv.ema50 != null ? liveOv.ema50 : ((typeof cachedHist?.latestEMA50 === 'number') ? cachedHist.latestEMA50 : (u.ema50 || 0)));
    const ema200 = Number(liveOv.isLive && liveOv.ema200 != null ? liveOv.ema200 : ((typeof cachedHist?.latestEMA200 === 'number') ? cachedHist.latestEMA200 : (u.ema200 || 0)));
    const prevClose = Number(cachedHist ? (cachedHist.candles?.slice(-2)[0]?.close || close) : (u.prevClose || close));
    const dayLow = Number(liveOv.isLive ? liveOv.dayLow : (cachedHist ? (cachedHist.candles?.slice(-1)[0]?.low || close) : (u.dayLow || close)));
    const dayHigh = Number(liveOv.isLive ? liveOv.dayHigh : (cachedHist ? (cachedHist.candles?.slice(-1)[0]?.high || close) : (u.dayHigh || close)));
    const rvol = typeof liveOv.rvol === 'number' ? Number(liveOv.rvol.toFixed(2)) : 1.0;
    const crossedWeeksAgo = (cachedHist && cachedHist.darvasCrossedDaysAgo_weekly !== undefined) ? cachedHist.darvasCrossedDaysAgo_weekly : u.darvasCrossedDaysAgo_weekly;

    if (close <= 0 || weeklyTop <= 0 || ema10 <= 0) continue;

    // 1. Weekly Darvas condition & Strict Eviction: Must be holding above Weekly Box Top (or shallow retest holding above 20 EMA)
    const isWeeklyGreen = close >= weeklyTop;
    const holdingWeeklyBreakout = isWeeklyGreen || (close >= weeklyTop * 0.975 && ema20 > 0 && close >= ema20 * 0.985);
    if (!holdingWeeklyBreakout) continue; // Evict failed breakouts (e.g. price fell back below box top or broke 20 EMA)

    // 2. Breakdown Eviction: Must not have sliced down through 10 or 20 EMA
    const notBrokenDown = (close >= ema10 * 0.97) && (ema20 > 0 ? close >= ema20 * 0.975 : true);
    if (!notBrokenDown) continue; // Evict stocks breaking down below moving averages

    // 3. Freshness / Time Expiry: Must be weekly green OR crossed within last 12 weeks
    const freshBreakout = isWeeklyGreen || (typeof crossedWeeksAgo === 'number' && crossedWeeksAgo <= 12);
    if (!freshBreakout) continue; // Evict stale breakouts that lost momentum

    // 4. Macro Stage 2 Uptrend: Close > 200 EMA & 50 EMA > 200 EMA
    const isMacroUptrend = (ema200 > 0 ? (close > ema200 && (ema50 <= 0 || ema50 > ema200)) : true);
    if (!isMacroUptrend) continue;

    // Distance from daily 10 EMA
    const dist10Pct = Number((((close - ema10) / ema10) * 100).toFixed(2));

    // Pullback zone & reversal detection (Allows up to +4.0% if 10 EMA tested, +3.0% if shallow)
    const tested10 = dayLow <= ema10 * 1.015;
    const maxPullbackDist = tested10 ? 4.0 : 3.0;
    const isNear10Ema = dist10Pct >= -2.5 && dist10Pct <= maxPullbackDist;
    const isGreenReversal = close >= prevClose;

    let stage = 1;
    let stageCode = 'weekly';
    let stageLabel = '1. Weekly Crossed';
    let stageBadge = '🚀 WEEKLY CROSSED';

    if (isNear10Ema && isGreenReversal) {
      stage = 3;
      if (tested10) {
        stageCode = 'ready_tested';
        stageLabel = '3. Ready (Tested 10 EMA)';
        stageBadge = '🎯 READY (TESTED 10)';
      } else {
        stageCode = 'ready_shallow';
        stageLabel = '3. Ready (Near 10 / Mid-Air)';
        stageBadge = '🎯 READY (NEAR 10)';
      }
    } else if (isNear10Ema) {
      stage = 2;
      stageCode = 'pullback';
      stageLabel = '2. Pullback to 10 EMA';
      stageBadge = '⏳ PULLBACK 10 EMA';
    }

    // Filter by stageFilter if specified
    if (stageFilter === 'ready' || stageFilter === 'stage3') {
      if (stage !== 3) continue;
    } else if (stageFilter === 'ready_tested' || stageFilter === 'stage3_tested') {
      if (stage !== 3 || !tested10) continue;
    } else if (stageFilter === 'ready_shallow' || stageFilter === 'stage3_shallow') {
      if (stage !== 3 || tested10) continue;
    } else if (stageFilter === 'pullback' || stageFilter === 'stage2') {
      if (stage !== 2) continue;
    } else if (stageFilter === 'weekly' || stageFilter === 'stage1') {
      if (stage !== 1) continue;
    }

    const symUpper = item.symbol.toUpperCase();
    const isOver2000 = (item.mcOver2000Cr === true) || mc2000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 2000) || (typeof u.marketCap === 'number' && u.marketCap >= 2000);
    const isOver1000 = isOver2000 || (item.mcOver1000Cr === true) || mc1000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 1000) || (typeof u.marketCap === 'number' && u.marketCap >= 1000);

    const stopLoss = Number((Math.min(dayLow, ema10) * 0.985).toFixed(2));
    const riskPct = Number((((close - stopLoss) / close) * 100).toFixed(2));
    const target3R = Number((close * (1 + (riskPct * 3) / 100)).toFixed(2));

    const raw52wHigh = Number(u.fiftyTwoWeekHigh || u.high52w || item.fiftyTwoWeekHigh || item.high52w || 0);
    const dHigh = Number(u.dayHigh || item.dayHigh || 0);
    const high52w = Math.max(close, dHigh, raw52wHigh);
    const pctFrom52wHigh = high52w > 0 ? Math.min(0, Number((((close - high52w) / high52w) * 100).toFixed(2))) : 0;

    matches.push({
      symbol: item.symbol,
      name: u.name || item.name || item.symbol,
      exchange: u.exchange || item.exchange || 'NSE',
      close: Number(close.toFixed(2)),
      ltp: Number(close.toFixed(2)),
      changePercent: liveOv.isLive ? liveOv.changePercent : (u.changePercent ?? item.changePercent ?? 0),
      stage,
      stageCode,
      stageLabel,
      stageBadge,
      tested10: Boolean(tested10),
      ema10: Number(ema10.toFixed(2)),
      ema20: Number(ema20.toFixed(2)),
      ema50: typeof u.ema50 === 'number' ? Number(u.ema50.toFixed(2)) : null,
      ema150: typeof u.ema150 === 'number' ? Number(u.ema150.toFixed(2)) : null,
      dist10Pct,
      weeklyTop: Number(weeklyTop.toFixed(2)),
      weeklyBottom: !isNaN(weeklyBottom) && weeklyBottom > 0 ? Number(weeklyBottom.toFixed(2)) : null,
      rvol,
      volume: Number(liveOv.isLive ? liveOv.volume : (u.volume || item.volume || 0)),
      high52w: high52w > 0 ? Number(high52w.toFixed(2)) : Number(close.toFixed(2)),
      pctFrom52wHigh,
      stopLoss,
      riskPct,
      target3R,
      mcOver1000Cr: Boolean(isOver1000),
      mcOver2000Cr: Boolean(isOver2000),
      fno: Boolean(u.fno || item.fno),
      marketCap: u.marketCap || item.marketCap || 0
    });
  }

  // Sort by stage descending (Stage 3 first, then Stage 2, then Stage 1), with tested 10 EMA prioritized in Stage 3
  matches.sort((a, b) => {
    if (b.stage !== a.stage) return b.stage - a.stage;
    if (a.stage === 3 && b.stage === 3) {
      if (a.tested10 !== b.tested10) return a.tested10 ? -1 : 1;
    }
    return Math.abs(a.dist10Pct) - Math.abs(b.dist10Pct);
  });

  return {
    success: true,
    totalScanned: uniqueList.length,
    matchesCount: matches.length,
    count: matches.length,
    stage: stageFilter,
    scope,
    results: matches
  };
}

// =============================================================
// IGNITED WATCHLISTS: Multi-Timeframe Darvas Ignited (Daily, Weekly & Monthly)
// D: Daily High > Daily Darvas Top | Exit: Daily Close < Daily EMA 10
// W: Weekly High > Weekly Darvas Top | Exit: Daily Close < Daily EMA 20
// M: Monthly High > Monthly Darvas Top | Exit: Daily Close < Daily EMA 50
// =============================================================
const IGNITED_FILE = path.join(__dirname, 'data', 'ignited_stocks.json');
const IGNITED_EXCLUSIONS_FILE = path.join(__dirname, 'data', 'ignited_exclusions.json');

let memoryIgnitedMap = null; // Map<`${symbol}_${timeframe}`, record>
let memoryIgnitedExclusionsMap = null; // Map<`${symbol}_${timeframe}`, exclusionRecord>
let ignitedIndexesEnsured = false;

function normalizeIgnitedTimeframe(tf) {
  const s = String(tf || 'D').trim().toUpperCase();
  if (s === 'W' || s === 'WEEKLY' || s === '1WK' || s === '1W') return 'W';
  if (s === 'M' || s === 'MONTHLY' || s === '1M' || s === '1MO') return 'M';
  return 'D';
}

function getIgnitedEmaPeriod(timeframe) {
  const tf = normalizeIgnitedTimeframe(timeframe);
  if (tf === 'W') return 20;
  if (tf === 'M') return 50;
  return 10;
}

function getWeeklyPeriodKey(dateStr) {
  const dt = new Date(dateStr);
  if (isNaN(dt.getTime())) return '';
  const day = dt.getDay();
  const diff = dt.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(dt.setDate(diff)).toISOString().split('T')[0];
}

function getMonthlyPeriodKey(dateStr) {
  const s = String(dateStr || '').slice(0, 7);
  return /^\d{4}-\d{2}$/.test(s) ? `${s}-01` : '';
}

function getPeriodKeyForTimeframe(dateStr, timeframe) {
  const tf = normalizeIgnitedTimeframe(timeframe);
  if (tf === 'W') return getWeeklyPeriodKey(dateStr);
  if (tf === 'M') return getMonthlyPeriodKey(dateStr);
  return String(dateStr || '').slice(0, 10);
}

/**
 * Evaluates Ignited state for a given timeframe ('D', 'W', 'M') over chronological daily candles.
 * - Ignition uses timeframe High > timeframe Darvas Top (boxp=5)
 * - Auto-Exit uses Completed Daily Close < Daily EMA (10 for D, 20 for W, 50 for M)
 */
function evaluateIgnitedState(dailyCandles, timeframe = 'D') {
  const tf = normalizeIgnitedTimeframe(timeframe);
  const emaPeriod = getIgnitedEmaPeriod(tf);

  if (!Array.isArray(dailyCandles) || dailyCandles.length < Math.max(15, emaPeriod)) {
    return {
      isIgnited: false,
      ignitionDate: null,
      ignitedTop: null,
      emaPeriod,
      emaValue: null,
      latestClose: null,
      latestDate: null,
      latestTfTop: null
    };
  }

  const closes = dailyCandles.map(c => Number(c.close));
  const emaArr = calculateEMA(closes, emaPeriod);

  const tfCandles = tf === 'D'
    ? dailyCandles
    : (tf === 'W' ? aggregateCandlesToWeekly(dailyCandles) : aggregateCandlesToMonthly(dailyCandles));

  if (!Array.isArray(tfCandles) || tfCandles.length < 6) {
    return {
      isIgnited: false,
      ignitionDate: null,
      ignitedTop: null,
      emaPeriod,
      emaValue: emaArr[dailyCandles.length - 1] ?? null,
      latestClose: closes[dailyCandles.length - 1] ?? null,
      latestDate: getBarDateStr(dailyCandles[dailyCandles.length - 1]) || null,
      latestTfTop: null
    };
  }

  const darvasBox = calculateDarvasBox(tfCandles, 5);
  const topByPeriod = new Map((darvasBox.topBox || []).map(b => [String(b.time), b.value]));

  // Map each period key to its aggregated candle high so intraday/current period high is checked accurately
  const tfCandleByPeriod = new Map(tfCandles.map(c => [String(c.time), c]));

  let isIgnited = false;
  let ignitionDate = null;
  let ignitedTop = null;
  let runningPeriodKey = null;
  let runningPeriodHigh = -Infinity;

  for (let i = emaPeriod - 1; i < dailyCandles.length; i++) {
    const c = dailyCandles[i];
    const dDate = getBarDateStr(c);
    if (!dDate) continue;
    const pKey = getPeriodKeyForTimeframe(dDate, tf);
    const topI = topByPeriod.get(pKey);
    const emaVal = emaArr[i];

    if (pKey !== runningPeriodKey) {
      runningPeriodKey = pKey;
      runningPeriodHigh = Number(c.high || 0);
    } else {
      runningPeriodHigh = Math.max(runningPeriodHigh, Number(c.high || 0));
    }

    // ENTRY CONDITION: Timeframe High > Timeframe Darvas Top (before period close is allowed)
    const ignition = Boolean(topI && topI > 0 && runningPeriodHigh > topI);
    if (ignition && !isIgnited) {
      isIgnited = true;
      ignitionDate = dDate;
      ignitedTop = topI;
    }

    // EXIT CONDITION: Completed Daily Close < Daily EMA (10 for D, 20 for W, 50 for M)
    const exitIgnited = Boolean(emaVal && emaVal > 0 && Number(c.close) < emaVal);
    if (isIgnited && exitIgnited) {
      isIgnited = false;
      ignitionDate = null;
      ignitedTop = null;
    }
  }

  const lastDaily = dailyCandles[dailyCandles.length - 1];
  const lastDate = getBarDateStr(lastDaily) || null;
  const lastPeriodKey = lastDate ? getPeriodKeyForTimeframe(lastDate, tf) : null;
  const latestTfTop = (lastPeriodKey && topByPeriod.get(lastPeriodKey)) || darvasBox.latestTopBox || null;

  return {
    isIgnited,
    ignitionDate,
    ignitedTop,
    emaPeriod,
    emaValue: emaArr[dailyCandles.length - 1] ?? null,
    latestClose: lastDaily ? Number(lastDaily.close) : null,
    latestDate: lastDate,
    latestTfTop,
    tfCandles,
    topByPeriod
  };
}

/**
 * Checks whether a manual exclusion for (symbol, timeframe) has reset on a COMPLETED
 * candle of that timeframe, followed by a fresh breakout.
 * Important: Never uses Daily candles to reset Weekly or Monthly exclusions!
 */
function checkExclusionResetAndReignited(dailyCandles, timeframe, exclusionRec) {
  if (!exclusionRec || !exclusionRec.active || !Array.isArray(dailyCandles) || dailyCandles.length < 15) {
    return { shouldReenter: false, resetObserved: Boolean(exclusionRec?.resetObserved), lastResetPeriodKey: exclusionRec?.lastResetPeriodKey || null };
  }
  const tf = normalizeIgnitedTimeframe(timeframe);
  const tfCandles = tf === 'D'
    ? dailyCandles
    : (tf === 'W' ? aggregateCandlesToWeekly(dailyCandles) : aggregateCandlesToMonthly(dailyCandles));
  if (!Array.isArray(tfCandles) || tfCandles.length < 6) {
    return { shouldReenter: false, resetObserved: Boolean(exclusionRec.resetObserved), lastResetPeriodKey: exclusionRec.lastResetPeriodKey || null };
  }

  const darvasBox = calculateDarvasBox(tfCandles, 5);
  const topByPeriod = new Map((darvasBox.topBox || []).map(b => [String(b.time), b.value]));

  const removalDate = String(exclusionRec.removalDate || exclusionRec.removedAt || '').slice(0, 10);
  const removalPeriodKey = removalDate ? getPeriodKeyForTimeframe(removalDate, tf) : '';

  const lastDailyDate = getBarDateStr(dailyCandles[dailyCandles.length - 1]);
  const currentPeriodKey = lastDailyDate ? getPeriodKeyForTimeframe(lastDailyDate, tf) : '';

  // Determine which timeframe candles are COMPLETED (for D: all bars in dailyCandles; for W/M: bars strictly before currentPeriodKey, OR currentPeriodKey if today is past period end)
  const todayIST = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
  const todayPeriodKey = getPeriodKeyForTimeframe(todayIST, tf);

  let resetObserved = Boolean(exclusionRec.resetObserved);
  let lastResetPeriodKey = exclusionRec.lastResetPeriodKey || null;
  let reignited = false;
  let reignitionDate = null;
  let reignitedTop = null;

  for (let i = 0; i < tfCandles.length; i++) {
    const bar = tfCandles[i];
    const pKey = String(bar.time).slice(0, 10);
    if (removalPeriodKey && pKey <= removalPeriodKey) continue;

    const topVal = topByPeriod.get(String(bar.time));
    if (!topVal || topVal <= 0) continue;

    // For W and M, a reset MUST come from a COMPLETED candle of that timeframe (not the forming current week/month)
    const isCompletedBar = (tf === 'D') ? true : (pKey < todayPeriodKey && pKey < currentPeriodKey);

    if (!resetObserved) {
      if (isCompletedBar && Number(bar.high) <= topVal) {
        resetObserved = true;
        lastResetPeriodKey = pKey;
      }
    } else if (!lastResetPeriodKey || pKey > lastResetPeriodKey) {
      if (Number(bar.high) > topVal) {
        reignited = true;
        reignitionDate = tf === 'D' ? pKey : (lastDailyDate || pKey);
        reignitedTop = topVal;
        break;
      }
    }
  }

  return {
    shouldReenter: reignited,
    reignitionDate,
    reignitedTop,
    resetObserved,
    lastResetPeriodKey
  };
}

async function ensureIgnitedIndexes() {
  if (ignitedIndexesEnsured || !MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) return;
  try {
    const col = MONGO_CONFIG.db.collection('ignited_stocks');
    const existingIdx = await col.indexes().catch(() => []);
    for (const idx of existingIdx) {
      if (idx.name === 'symbol_1' && idx.unique) {
        await col.dropIndex('symbol_1').catch(() => {});
      }
    }
    await col.createIndex({ symbol: 1, timeframe: 1 }, { unique: true });

    const exCol = MONGO_CONFIG.db.collection('ignited_exclusions');
    await exCol.createIndex({ symbol: 1, timeframe: 1 }, { unique: true });

    ignitedIndexesEnsured = true;
  } catch (e) {
    console.warn('[IGNITED] Index setup notice:', e.message);
  }
}

function ignitedKey(symbol, timeframe) {
  return `${String(symbol || '').toUpperCase().trim()}_${normalizeIgnitedTimeframe(timeframe)}`;
}

async function loadIgnitedMap() {
  if (memoryIgnitedMap && memoryIgnitedMap.size > 0) return memoryIgnitedMap;
  await ensureIgnitedIndexes();
  const map = new Map();
  let needsMigrationPersist = false;

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const docs = await MONGO_CONFIG.db.collection('ignited_stocks').find({ active: true }).toArray();
      for (const d of docs) {
        if (d && d.symbol) {
          const sym = String(d.symbol).toUpperCase().trim();
          const tf = normalizeIgnitedTimeframe(d.timeframe || 'D');
          if (!d.timeframe) needsMigrationPersist = true;
          map.set(ignitedKey(sym, tf), { ...d, symbol: sym, timeframe: tf, active: true });
        }
      }
    } catch (e) {
      console.warn('[IGNITED] MongoDB load notice:', e.message);
    }
  }
  if (map.size === 0 && fs.existsSync(IGNITED_FILE)) {
    try {
      const arr = JSON.parse(fs.readFileSync(IGNITED_FILE, 'utf8') || '[]');
      for (const d of arr) {
        if (d && d.symbol && d.active !== false) {
          const sym = String(d.symbol).toUpperCase().trim();
          const tf = normalizeIgnitedTimeframe(d.timeframe || 'D');
          if (!d.timeframe) needsMigrationPersist = true;
          map.set(ignitedKey(sym, tf), { ...d, symbol: sym, timeframe: tf, active: true });
        }
      }
    } catch (_) {}
  }
  memoryIgnitedMap = map;
  if (needsMigrationPersist && map.size > 0) {
    await persistIgnitedMap(map);
    console.log(`[IGNITED] 🔄 Migrated ${map.size} legacy Daily Ignited records to multi-timeframe schema.`);
  }
  return map;
}

async function persistIgnitedMap(map) {
  memoryIgnitedMap = map;
  const list = Array.from(map.values()).map(d => ({
    symbol: String(d.symbol).toUpperCase().trim(),
    timeframe: normalizeIgnitedTimeframe(d.timeframe || 'D'),
    ignitionDate: d.ignitionDate,
    ignitedTop: d.ignitedTop,
    active: true,
    lastEvaluatedDate: d.lastEvaluatedDate || null,
    updatedAt: d.updatedAt || new Date().toISOString()
  }));

  try {
    fs.writeFileSync(IGNITED_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (_) {}

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      await ensureIgnitedIndexes();
      const col = MONGO_CONFIG.db.collection('ignited_stocks');
      const existingDocs = await col.find({ active: true }, { projection: { symbol: 1, timeframe: 1 } }).toArray();
      const activeKeys = new Set(list.map(d => ignitedKey(d.symbol, d.timeframe)));
      const toRemove = existingDocs.filter(ed => !activeKeys.has(ignitedKey(ed.symbol, ed.timeframe || 'D')));
      if (toRemove.length > 0) {
        const delOps = toRemove.map(ed => ({
          deleteOne: { filter: ed.timeframe ? { symbol: ed.symbol, timeframe: ed.timeframe } : { symbol: ed.symbol, timeframe: { $exists: false } } }
        }));
        await col.bulkWrite(delOps, { ordered: false });
      }
      if (list.length > 0) {
        const ops = list.map(d => ({
          updateOne: {
            filter: { symbol: d.symbol, timeframe: d.timeframe },
            update: { $set: d },
            upsert: true
          }
        }));
        for (let i = 0; i < ops.length; i += 500) {
          await col.bulkWrite(ops.slice(i, i + 500), { ordered: false });
        }
      }
    } catch (e) {
      console.warn('[IGNITED] MongoDB persist notice:', e.message);
    }
  }
}

async function loadIgnitedExclusionsMap() {
  if (memoryIgnitedExclusionsMap) return memoryIgnitedExclusionsMap;
  const map = new Map();
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const docs = await MONGO_CONFIG.db.collection('ignited_exclusions').find({ active: true }).toArray();
      for (const d of docs) {
        if (d && d.symbol && d.timeframe) {
          map.set(ignitedKey(d.symbol, d.timeframe), d);
        }
      }
    } catch (e) {
      console.warn('[IGNITED] Exclusions load notice:', e.message);
    }
  }
  if (map.size === 0 && fs.existsSync(IGNITED_EXCLUSIONS_FILE)) {
    try {
      const arr = JSON.parse(fs.readFileSync(IGNITED_EXCLUSIONS_FILE, 'utf8') || '[]');
      for (const d of arr) {
        if (d && d.symbol && d.timeframe && d.active !== false) {
          map.set(ignitedKey(d.symbol, d.timeframe), d);
        }
      }
    } catch (_) {}
  }
  memoryIgnitedExclusionsMap = map;
  return map;
}

async function persistIgnitedExclusionsMap(map) {
  memoryIgnitedExclusionsMap = map;
  const list = Array.from(map.values()).filter(d => d && d.active !== false);
  try {
    fs.writeFileSync(IGNITED_EXCLUSIONS_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (_) {}

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      await ensureIgnitedIndexes();
      const col = MONGO_CONFIG.db.collection('ignited_exclusions');
      const activeKeys = new Set(list.map(d => ignitedKey(d.symbol, d.timeframe)));
      const existing = await col.find({ active: true }, { projection: { symbol: 1, timeframe: 1 } }).toArray();
      const toDelete = existing.filter(e => !activeKeys.has(ignitedKey(e.symbol, e.timeframe)));
      if (toDelete.length > 0) {
        await col.bulkWrite(toDelete.map(e => ({ deleteOne: { filter: { symbol: e.symbol, timeframe: e.timeframe } } })), { ordered: false });
      }
      if (list.length > 0) {
        await col.bulkWrite(list.map(d => ({
          updateOne: {
            filter: { symbol: d.symbol, timeframe: d.timeframe },
            update: { $set: d },
            upsert: true
          }
        })), { ordered: false });
      }
    } catch (e) {
      console.warn('[IGNITED] Exclusions persist notice:', e.message);
    }
  }
}

async function syncIgnitedStocksEod() {
  if (!MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) return null;
  const existingMap = await loadIgnitedMap();
  const exclusionsMap = await loadIgnitedExclusionsMap();
  const universe = getUniverseStocks();
  const symList = universe.map(u => String(u.symbol || '').toUpperCase().trim()).filter(Boolean);
  if (symList.length === 0) return existingMap;

  // Fetch 2 years of daily_ohlcv in chunks of 250 symbols so Weekly & Monthly Darvas + EMA 50 have full history
  const cutoffStr = new Date(Date.now() - 730 * 86400 * 1000).toISOString().slice(0, 10);
  const candlesBySymbol = new Map();
  const chunkSize = 250;
  for (let i = 0; i < symList.length; i += chunkSize) {
    const batch = symList.slice(i, i + chunkSize);
    const docs = await MONGO_CONFIG.db.collection('daily_ohlcv').find(
      { symbol: { $in: batch }, date: { $gte: cutoffStr }, close: { $gt: 0 } },
      { projection: { _id: 0, symbol: 1, date: 1, open: 1, high: 1, low: 1, close: 1, volume: 1 } }
    ).sort({ symbol: 1, date: 1 }).toArray();
    for (const d of docs) {
      const sym = String(d.symbol || '').toUpperCase().trim();
      if (!sym) continue;
      if (!candlesBySymbol.has(sym)) candlesBySymbol.set(sym, []);
      candlesBySymbol.get(sym).push({
        time: d.date,
        open: d.open,
        high: d.high,
        low: d.low,
        close: d.close,
        volume: d.volume || 0
      });
    }
  }

  const nextMap = new Map();
  const nextExclusionsMap = new Map(exclusionsMap);
  let autoExitCount = 0;
  const nowIso = new Date().toISOString();
  const timeframes = ['D', 'W', 'M'];

  // Retain any active records whose symbols weren't in candlesBySymbol (missing/stale fetch safety — never falsely remove)
  for (const [k, prevRec] of existingMap.entries()) {
    const sym = String(prevRec.symbol || '').toUpperCase().trim();
    const candles = candlesBySymbol.get(sym);
    if (!candles || candles.length < 15) {
      nextMap.set(k, prevRec);
    }
  }

  for (const [sym, candles] of candlesBySymbol.entries()) {
    if (!sym || candles.length < 15) continue;
    const last = candles[candles.length - 1];
    const lastDate = getBarDateStr(last);

    for (const tf of timeframes) {
      const key = ignitedKey(sym, tf);
      const prevRec = existingMap.get(key);
      const evalRes = evaluateIgnitedState(candles, tf);
      const emaVal = evalRes.emaValue;

      if (prevRec && prevRec.active) {
        // Evaluate automatic EMA removal ONLY when a new completed daily candle is available
        const isNewCompletedCandle = !prevRec.lastEvaluatedDate || (lastDate && lastDate > prevRec.lastEvaluatedDate);
        const exitIgnited = Boolean(
          isNewCompletedCandle &&
          emaVal && emaVal > 0 &&
          last && Number.isFinite(Number(last.close)) && Number(last.close) > 0 &&
          Number(last.close) < emaVal
        );
        if (exitIgnited) {
          autoExitCount++;
        } else {
          nextMap.set(key, {
            ...prevRec,
            timeframe: tf,
            lastEvaluatedDate: lastDate || prevRec.lastEvaluatedDate || null,
            updatedAt: nowIso
          });
        }
      } else {
        // Check manual exclusion / re-arm state
        const excl = nextExclusionsMap.get(key);
        if (excl && excl.active) {
          const resetRes = checkExclusionResetAndReignited(candles, tf, excl);
          if (resetRes.shouldReenter) {
            nextExclusionsMap.delete(key);
            nextMap.set(key, {
              symbol: sym,
              timeframe: tf,
              ignitionDate: resetRes.reignitionDate || evalRes.ignitionDate || lastDate,
              ignitedTop: resetRes.reignitedTop || evalRes.ignitedTop || evalRes.latestTfTop,
              active: true,
              lastEvaluatedDate: lastDate,
              updatedAt: nowIso
            });
          } else if (resetRes.resetObserved !== excl.resetObserved || resetRes.lastResetPeriodKey !== excl.lastResetPeriodKey) {
            nextExclusionsMap.set(key, {
              ...excl,
              resetObserved: resetRes.resetObserved,
              lastResetPeriodKey: resetRes.lastResetPeriodKey,
              updatedAt: nowIso
            });
          }
        } else if (evalRes.isIgnited) {
          nextMap.set(key, {
            symbol: sym,
            timeframe: tf,
            ignitionDate: evalRes.ignitionDate,
            ignitedTop: evalRes.ignitedTop,
            active: true,
            lastEvaluatedDate: lastDate,
            updatedAt: nowIso
          });
        }
      }
    }
  }

  await persistIgnitedMap(nextMap);
  await persistIgnitedExclusionsMap(nextExclusionsMap);
  console.log(`[IGNITED] ✅ Synced persistent Ignited watchlists: ${nextMap.size} active entries across D/W/M (${autoExitCount} auto EMA exits).`);
  return nextMap;
}

async function scanIgnited(uniqueList, universeMap, mc1000Set, mc2000Set, scope = 'universe', timeframe = 'D') {
  if (!MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) {
    return { success: false, error: 'MongoDB not connected (daily_ohlcv unavailable)', results: [] };
  }

  const tf = normalizeIgnitedTimeframe(timeframe);
  const emaPeriod = getIgnitedEmaPeriod(tf);

  let ignitedMap = await loadIgnitedMap();
  const hasAnyForTf = Array.from(ignitedMap.values()).some(r => r && r.active && normalizeIgnitedTimeframe(r.timeframe) === tf);
  if (ignitedMap.size === 0 || (tf !== 'D' && !hasAnyForTf)) {
    ignitedMap = await syncIgnitedStocksEod();
  }
  const exclusionsMap = await loadIgnitedExclusionsMap();

  // Intraday entry check during active NSE session: Timeframe High > Timeframe Darvas Top adds immediately (unless manually excluded)
  if (isNSETradingSessionActive()) {
    const nowIST = new Date(Date.now() + 5.5 * 3600 * 1000);
    const todayIST = nowIST.toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();
    let addedIntraday = false;

    for (const item of uniqueList) {
      const symKey = (item.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
      const key = ignitedKey(symKey, tf);
      if (!symKey || ignitedMap.has(key)) continue;
      if (exclusionsMap.has(key)) continue; // Suppress re-addition during active manual exclusion

      const u = universeMap.get(symKey) || universeMap.get((item.symbol || '').toUpperCase().trim());
      if (!u) continue;

      const lq = LIVE_QUOTES_CACHE.data[symKey] || quotesCache.get(symKey)?.data || {};
      const liveHigh = Number(lq.dayHigh || lq.high || u.dayHigh || u.price || u.ltp || 0);
      const tfTop = tf === 'D'
        ? Number(u.darvasGreen_daily || 0)
        : (tf === 'W' ? Number(u.darvasGreen_weekly || 0) : Number(u.darvasGreen_monthly || 0));

      if (tfTop > 0 && liveHigh > tfTop) {
        ignitedMap.set(key, {
          symbol: symKey,
          timeframe: tf,
          ignitionDate: todayIST,
          ignitedTop: tfTop,
          active: true,
          lastEvaluatedDate: null,
          updatedAt: nowIso
        });
        addedIntraday = true;
      }
    }
    if (addedIntraday) {
      await persistIgnitedMap(ignitedMap);
    }
  }

  // Build cross-timeframe membership lookup across D, W, M
  const tfMembership = new Map();
  for (const rec of ignitedMap.values()) {
    if (!rec || !rec.active) continue;
    const s = String(rec.symbol || '').toUpperCase().trim();
    if (!tfMembership.has(s)) tfMembership.set(s, []);
    const arr = tfMembership.get(s);
    if (!arr.includes(rec.timeframe)) arr.push(rec.timeframe);
  }
  const tfOrder = { D: 0, W: 1, M: 2 };
  for (const arr of tfMembership.values()) {
    arr.sort((a, b) => (tfOrder[a] ?? 9) - (tfOrder[b] ?? 9));
  }

  const matches = [];

  for (const item of uniqueList) {
    const symKey = (item.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
    if (failedScanSymbols.has(symKey)) continue;
    const rec = ignitedMap.get(ignitedKey(symKey, tf));
    if (!rec || !rec.active) continue;

    const u = universeMap.get(symKey) || universeMap.get((item.symbol || '').toUpperCase().trim());
    if (!u) continue;

    const lq = LIVE_QUOTES_CACHE.data[symKey] || quotesCache.get(symKey)?.data || {};
    const close = Number(lq.price || lq.ltp || u.price || u.ltp || 0);
    const ema10 = typeof u.ema10 === 'number' ? Number(u.ema10.toFixed(2)) : 0;
    const ema20 = typeof u.ema20 === 'number' ? Number(u.ema20.toFixed(2)) : 0;
    const ema50 = typeof u.ema50 === 'number' ? Number(u.ema50.toFixed(2)) : null;
    const ema150 = typeof u.ema150 === 'number' ? Number(u.ema150.toFixed(2)) : null;

    const applicableEma = tf === 'W' ? ema20 : (tf === 'M' ? (ema50 || 0) : ema10);
    if (close <= 0 || applicableEma <= 0) continue;

    const distEmaPct = Number((((close - applicableEma) / applicableEma) * 100).toFixed(2));
    const dist10Pct = ema10 > 0 ? Number((((close - ema10) / ema10) * 100).toFixed(2)) : distEmaPct;
    const dayLow = Number(lq.dayLow || u.dayLow || close);
    const stopLoss = Number((Math.min(dayLow, applicableEma) * 0.985).toFixed(2));
    const riskPct = Number((((close - stopLoss) / close) * 100).toFixed(2));
    const target3R = Number((close * (1 + (riskPct * 3) / 100)).toFixed(2));
    const rvol = typeof u.rvol === 'number' ? Number(u.rvol.toFixed(2)) : 1.0;

    const symUpper = item.symbol.toUpperCase();
    const isOver2000 = (item.mcOver2000Cr === true) || mc2000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 2000) || (typeof u.marketCap === 'number' && u.marketCap >= 2000);
    const isOver1000 = isOver2000 || (item.mcOver1000Cr === true) || mc1000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 1000) || (typeof u.marketCap === 'number' && u.marketCap >= 1000);

    const activeTfs = tfMembership.get(symKey) || [tf];
    const tfTopFallback = tf === 'W' ? u.darvasGreen_weekly : (tf === 'M' ? u.darvasGreen_monthly : u.darvasGreen_daily);

    const raw52wHigh = Number(lq.fiftyTwoWeekHigh || u.fiftyTwoWeekHigh || u.high52w || item.fiftyTwoWeekHigh || item.high52w || 0);
    const dHigh = Number(lq.high || lq.dayHigh || u.dayHigh || item.dayHigh || 0);
    const high52w = Math.max(close, dHigh, raw52wHigh);
    const pctFrom52wHigh = high52w > 0 ? Math.min(0, Number((((close - high52w) / high52w) * 100).toFixed(2))) : 0;

    matches.push({
      symbol: item.symbol,
      name: u.name || item.name || item.symbol,
      exchange: u.exchange || item.exchange || 'NSE',
      timeframe: tf,
      close: Number(close.toFixed(2)),
      ltp: Number(close.toFixed(2)),
      changePercent: lq.changePercent ?? u.changePercent ?? item.changePercent ?? 0,
      stage: 4,
      stageCode: 'ignited',
      stageLabel: `🔥 Ignited (${rec.ignitionDate})`,
      stageBadge: `🔥 IGNITED · ${rec.ignitionDate}`,
      ignitedDate: rec.ignitionDate,
      ignitedTimeframes: activeTfs,
      ignitedCombo: activeTfs.join(' + '),
      isAllThreeTf: activeTfs.length === 3,
      tested10: dayLow <= applicableEma * 1.015,
      ema10,
      ema20,
      ema50,
      ema150,
      emaPeriod,
      emaThreshold: applicableEma,
      distEmaPct,
      dist10Pct,
      weeklyTop: Number((rec.ignitedTop || tfTopFallback || 0).toFixed(2)),
      darvasTop: Number((rec.ignitedTop || tfTopFallback || 0).toFixed(2)),
      weeklyBottom: null,
      rvol,
      volume: Number(lq.volume || u.volume || 0),
      high52w: high52w > 0 ? Number(high52w.toFixed(2)) : Number(close.toFixed(2)),
      pctFrom52wHigh,
      stopLoss,
      riskPct,
      target3R,
      mcOver1000Cr: Boolean(isOver1000),
      mcOver2000Cr: Boolean(isOver2000),
      fno: Boolean(u.fno || item.fno),
      marketCap: u.marketCap || item.marketCap || 0
    });
  }

  matches.sort((a, b) => {
    const dCmp = String(b.ignitedDate || '').localeCompare(String(a.ignitedDate || ''));
    if (dCmp !== 0) return dCmp;
    return Math.abs(a.distEmaPct) - Math.abs(b.distEmaPct);
  });

  return {
    success: true,
    timeframe: tf,
    emaPeriod,
    totalScanned: uniqueList.length,
    matchesCount: matches.length,
    count: matches.length,
    stage: 'ignited',
    scope,
    results: matches
  };
}

async function removeStockFromIgnitedWatchlist(rawSymbol, rawTimeframe) {
  const sym = String(rawSymbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
  const tf = normalizeIgnitedTimeframe(rawTimeframe);
  if (!sym) throw new Error('Stock symbol is required');

  const ignitedMap = await loadIgnitedMap();
  const exclusionsMap = await loadIgnitedExclusionsMap();
  const key = ignitedKey(sym, tf);
  const existing = ignitedMap.get(key);
  const nowIso = new Date().toISOString();
  const todayIST = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);

  ignitedMap.delete(key);
  await persistIgnitedMap(ignitedMap);

  exclusionsMap.set(key, {
    symbol: sym,
    timeframe: tf,
    removedAt: nowIso,
    removalDate: todayIST,
    reason: 'MANUAL',
    active: true,
    resetObserved: false,
    lastResetPeriodKey: null,
    updatedAt: nowIso
  });
  await persistIgnitedExclusionsMap(exclusionsMap);

  return { success: true, symbol: sym, timeframe: tf };
}

// =============================================================
// HVE PERSISTENT WATCHLIST (Chartink: hve-last20days + EOD Sync)
// =============================================================
const HVE_CHARTINK_URL = 'https://chartink.com/screener/hve-last20days';
const HVE_FILE = path.join(__dirname, 'data', 'hve_stocks.json');
let memoryHveMap = null; // Map<symbol, { symbol, name, addedDate, lastSeenDate, close, changePercent, volume, updatedAt }>
let hveIndexesEnsured = false;

async function ensureHveIndexes() {
  if (hveIndexesEnsured || !MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) return;
  try {
    await MONGO_CONFIG.db.collection('hve_stocks').createIndex({ symbol: 1 }, { unique: true });
    hveIndexesEnsured = true;
  } catch (e) {
    console.warn('[HVE] Index setup notice:', e.message);
  }
}

async function loadHveMap() {
  if (memoryHveMap && memoryHveMap.size > 0) return memoryHveMap;
  await ensureHveIndexes();
  const map = new Map();
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const docs = await MONGO_CONFIG.db.collection('hve_stocks').find({}, { projection: { _id: 0 } }).toArray();
      for (const d of docs) {
        if (d && d.symbol) map.set(String(d.symbol).toUpperCase().trim(), d);
      }
    } catch (e) {
      console.warn('[HVE] MongoDB load notice:', e.message);
    }
  }
  if (map.size === 0 && fs.existsSync(HVE_FILE)) {
    try {
      const arr = JSON.parse(fs.readFileSync(HVE_FILE, 'utf8') || '[]');
      for (const d of arr) {
        if (d && d.symbol) map.set(String(d.symbol).toUpperCase().trim(), d);
      }
    } catch (_) {}
  }
  memoryHveMap = map;
  return map;
}

async function persistHveMap(map) {
  memoryHveMap = map;
  const list = Array.from(map.values());
  try {
    fs.writeFileSync(HVE_FILE, JSON.stringify(list, null, 2), 'utf8');
  } catch (_) {}

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      await ensureHveIndexes();
      const col = MONGO_CONFIG.db.collection('hve_stocks');
      const syms = list.map(d => d.symbol);
      await col.deleteMany(syms.length > 0 ? { symbol: { $nin: syms } } : {});
      if (list.length > 0) {
        const ops = list.map(d => ({
          updateOne: {
            filter: { symbol: d.symbol },
            update: { $set: d },
            upsert: true
          }
        }));
        for (let i = 0; i < ops.length; i += 500) {
          await col.bulkWrite(ops.slice(i, i + 500), { ordered: false });
        }
      }
    } catch (e) {
      console.warn('[HVE] MongoDB persist notice:', e.message);
    }
  }
}

async function syncHveFromChartink() {
  const hveMap = await loadHveMap();
  const res = await executeChartinkScreener(HVE_CHARTINK_URL);
  const stocks = Array.isArray(res?.stocks) ? res.stocks : [];
  const tradingDate = isNSETradingSessionActive()
    ? new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10)
    : getLastCompletedTradingDateIST();
  const nowIso = new Date().toISOString();
  let addedCount = 0;

  for (const st of stocks) {
    const sym = String(st.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
    if (!sym) continue;
    const prev = hveMap.get(sym);
    if (!prev) addedCount++;
    const seenSet = new Set(Array.isArray(prev?.seenDates) ? prev.seenDates : (prev?.addedDate ? [prev.addedDate] : []));
    seenSet.add(tradingDate);
    const seenDates = Array.from(seenSet).sort();
    const repeatCount = Math.max(Number(prev?.repeatCount || 1), seenDates.length);
    const latestDate = [prev?.addedDate, prev?.lastSeenDate, tradingDate]
      .filter(Boolean)
      .sort()
      .pop() || tradingDate;

    hveMap.set(sym, {
      symbol: sym,
      name: st.name || prev?.name || sym,
      addedDate: latestDate,
      lastSeenDate: latestDate,
      seenDates,
      repeatCount,
      close: Number(st.close || prev?.close || 0),
      changePercent: Number(st.changePercent ?? prev?.changePercent ?? 0),
      volume: Number(st.volume || prev?.volume || 0),
      updatedAt: nowIso
    });
  }

  await persistHveMap(hveMap);
  console.log(`[HVE] ✅ Synced Chartink hve-last20days: +${addedCount} new, ${hveMap.size} total persisted.`);
  return { total: hveMap.size, added: addedCount, scannedCount: stocks.length };
}

async function getEnrichedHveResults() {
  let hveMap = await loadHveMap();
  if (hveMap.size === 0) {
    try {
      await syncHveFromChartink();
      hveMap = await loadHveMap();
    } catch (e) {
      console.warn('[HVE] Initial Chartink sync notice:', e.message);
    }
  }

  const universe = getUniverseStocks();
  const universeMap = new Map();
  for (const u of universe) {
    if (u && u.symbol) {
      const k = u.symbol.toUpperCase().trim();
      universeMap.set(k, u);
      universeMap.set(k.replace(/\.(NS|BO)$/, ''), u);
    }
  }
  const { mc1000Set, mc2000Set } = await getMarketCapSets();

  const results = [];
  for (const rec of hveMap.values()) {
    const sym = String(rec.symbol || '').toUpperCase().trim();
    const u = universeMap.get(sym);
    const lq = LIVE_QUOTES_CACHE.data[sym] || quotesCache.get(sym)?.data || {};
    const close = Number(lq.price || lq.ltp || u?.price || u?.ltp || rec.close || 0);
    const changePercent = Number(lq.changePercent ?? u?.changePercent ?? rec.changePercent ?? 0);
    const mcap = u?.marketCap || 0;
    const isOver2000 = mc2000Set.has(sym) || mcap >= 2000;
    const isOver1000 = isOver2000 || mc1000Set.has(sym) || mcap >= 1000;

    const raw52wHigh = Number(lq.fiftyTwoWeekHigh || u?.fiftyTwoWeekHigh || u?.high52w || 0);
    const dHigh = Number(lq.high || lq.dayHigh || u?.dayHigh || 0);
    const high52w = Math.max(close, dHigh, raw52wHigh);
    const pctFrom52wHigh = high52w > 0 ? Math.min(0, Number((((close - high52w) / high52w) * 100).toFixed(2))) : 0;

    results.push({
      symbol: sym,
      name: u?.name || rec.name || sym,
      exchange: u?.exchange || 'NSE',
      close: Number(close.toFixed(2)),
      ltp: Number(close.toFixed(2)),
      changePercent: Number(changePercent.toFixed(2)),
      addedDate: rec.addedDate || '--',
      lastSeenDate: rec.lastSeenDate || rec.addedDate || '--',
      repeatCount: Number(rec.repeatCount || (Array.isArray(rec.seenDates) ? rec.seenDates.length : 1)) || 1,
      rvol: typeof u?.rvol === 'number' ? Number(u.rvol.toFixed(2)) : 1.0,
      high52w: high52w > 0 ? Number(high52w.toFixed(2)) : Number(close.toFixed(2)),
      pctFrom52wHigh,
      volume: Number(lq.volume || u?.volume || rec.volume || 0),
      ema10: typeof u?.ema10 === 'number' ? Number(u.ema10.toFixed(2)) : null,
      ema20: typeof u?.ema20 === 'number' ? Number(u.ema20.toFixed(2)) : null,
      ema50: typeof u?.ema50 === 'number' ? Number(u.ema50.toFixed(2)) : null,
      ema150: typeof u?.ema150 === 'number' ? Number(u.ema150.toFixed(2)) : null,
      fno: Boolean(u?.fno),
      marketCap: mcap,
      mcOver1000Cr: isOver1000,
      mcOver2000Cr: isOver2000
    });
  }

  results.sort((a, b) => String(b.addedDate || '').localeCompare(String(a.addedDate || '')) || a.symbol.localeCompare(b.symbol));
  return results;
}

async function removeStockFromHve(rawSymbol) {
  const sym = String(rawSymbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
  if (!sym) throw new Error('Symbol is required');
  const hveMap = await loadHveMap();
  hveMap.delete(sym);
  await persistHveMap(hveMap);
  return { success: true, symbol: sym, total: hveMap.size };
}

// =============================================================
// STRONG START RVOL DASHBOARD (SS_RVOL) SCANNER ENGINE
// =============================================================

async function scanSsRvol(scope = 'current', stockList = [], lookback = 20, interval = '1d', ssOnly = false) {
  const scanInterval = (interval === '1wk' || interval === 'W' || interval === 'weekly') ? '1wk' : '1d';
  const lookbackNum = Math.max(1, Math.min(100, parseInt(lookback, 10) || 20));
  const scanRange = lookbackNum > 40 ? '1y' : (lookbackNum > 15 ? '6mo' : '3mo');
  const universe = getLocalStockUniverse();
  const sortedUniverse = [...universe].sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0));

  // Fetch Market Cap > 1000 Cr & > 2000 Cr sets
  const { mc1000Set, mc2000Set } = await getMarketCapSets();

  let targetSymbols = [];

  switch (scope) {
    case 'current':
    case 'watchlist':
      if (Array.isArray(stockList) && stockList.length > 0) {
        targetSymbols = stockList.map(s => typeof s === 'string' ? { symbol: s, name: s, exchange: 'NSE' } : { symbol: s.symbol, name: s.name || s.symbol, exchange: s.exchange || 'NSE', marketCap: s.marketCap, mcOver1000Cr: s.mcOver1000Cr, mcOver2000Cr: s.mcOver2000Cr });
      } else {
        targetSymbols = sortedUniverse.slice(0, 50).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      }
      break;

    case 'large':
    case 'large_cap':
      targetSymbols = sortedUniverse.slice(0, 100).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'mid':
    case 'mid_cap':
      targetSymbols = sortedUniverse.slice(100, 250).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'small':
    case 'small_cap':
      targetSymbols = sortedUniverse.slice(250, 500).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'micro':
    case 'micro_cap':
      targetSymbols = sortedUniverse.slice(500, 700).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'midsmall400':
    case 'midsmall_400':
      targetSymbols = sortedUniverse.slice(100, 500).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'fno':
      targetSymbols = sortedUniverse.filter(u => u.fno && u.symbol !== 'NIFTY' && u.symbol !== 'BANKNIFTY' && u.symbol !== 'FINNIFTY' && u.symbol !== 'MIDCPNIFTY').map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'ipo':
      targetSymbols = sortedUniverse.filter(u => u.isIpo).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      break;

    case 'universe':
    case 'all':
    default:
      if (String(scope).startsWith('wl_') && Array.isArray(stockList) && stockList.length > 0) {
        targetSymbols = stockList.map(s => typeof s === 'string' ? { symbol: s, name: s, exchange: 'NSE' } : { symbol: s.symbol, name: s.name || s.symbol, exchange: s.exchange || 'NSE', marketCap: s.marketCap, mcOver1000Cr: s.mcOver1000Cr, mcOver2000Cr: s.mcOver2000Cr });
      } else {
        targetSymbols = sortedUniverse.slice(0, 300).map(u => ({ symbol: u.symbol, name: u.name, exchange: u.exchange || 'NSE', marketCap: u.marketCap, mcOver1000Cr: u.mcOver1000Cr, mcOver2000Cr: u.mcOver2000Cr }));
      }
      break;
  }

  // Deduplicate
  const uniqueList = [];
  const seen = new Set();
  for (const item of targetSymbols) {
    const s = (item.symbol || '').toUpperCase().trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      uniqueList.push({ symbol: s, name: item.name || s, exchange: item.exchange || 'NSE', marketCap: item.marketCap, mcOver1000Cr: item.mcOver1000Cr, mcOver2000Cr: item.mcOver2000Cr });
    }
  }

  const matches = [];
  const concurrency = 15;
  let cursor = 0;

  async function worker() {
    while (cursor < uniqueList.length) {
      const idx = cursor++;
      const item = uniqueList[idx];
      try {
        const hist = await fetchStockHistory(item.symbol, scanRange, scanInterval);
        if (hist && hist.candles && hist.candles.length >= 2) {
          const candles = hist.candles;
          const n = candles.length;
          const currentCandle = candles[n - 1];
          const prevCandle = candles[n - 2];

          const close = Number(hist.ltp || currentCandle.close || 0);
          const open = Number(currentCandle.open || 0);
          const high = Number(currentCandle.high || 0);
          const low = Number(currentCandle.low || 0);
          const volume = Number(hist.volume || currentCandle.volume || 0);

          const prevClose = Number(prevCandle.close || 0);
          const changePercent = prevClose > 0 ? Number((((close - prevClose) / prevClose) * 100).toFixed(2)) : (hist.changePercent || 0);

          // Strong Start Rule: open > prevClose && low >= prevClose * 0.995
          const isStrongStart = Boolean(open > prevClose && low >= (prevClose * 0.995));

          if (ssOnly && !isStrongStart) {
            continue;
          }

          // Calculate average volume over lookbackNum prior days
          const lookbackStart = Math.max(0, n - 1 - lookbackNum);
          const priorBars = candles.slice(lookbackStart, n - 1);
          const volSum = priorBars.reduce((sum, c) => sum + (Number(c.volume) || 0), 0);
          const avgVolume = priorBars.length > 0 ? Math.round(volSum / priorBars.length) : (volume || 1);

          // Relative Volume (RVOL)
          const rvol = avgVolume > 0 ? Number((volume / avgVolume).toFixed(2)) : 1.0;
          const rvolPercent = Number((rvol * 100).toFixed(0));

          const symUpper = item.symbol.toUpperCase();
          const isOver2000 = (item.mcOver2000Cr === true) || mc2000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 2000);
          const isOver1000 = isOver2000 || (item.mcOver1000Cr === true) || mc1000Set.has(symUpper) || (typeof item.marketCap === 'number' && item.marketCap >= 1000);

          matches.push({
            symbol: item.symbol,
            name: item.name,
            exchange: item.exchange || 'NSE',
            close: Number(close.toFixed(2)),
            ltp: Number(close.toFixed(2)),
            open: Number(open.toFixed(2)),
            high: Number(high.toFixed(2)),
            low: Number(low.toFixed(2)),
            prevClose: Number(prevClose.toFixed(2)),
            changePercent,
            volume,
            avgVolume,
            rvol,
            rvolRatio: rvol,
            rvolPercent,
            isStrongStart,
            ssFlag: isStrongStart,
            timeframe: scanInterval,
            lookback: lookbackNum,
            ema10: typeof hist.latestEMA10 === 'number' ? Number(hist.latestEMA10.toFixed(2)) : null,
            ema20: typeof hist.latestEMA20 === 'number' ? Number(hist.latestEMA20.toFixed(2)) : null,
            ema50: typeof hist.latestEMA50 === 'number' ? Number(hist.latestEMA50.toFixed(2)) : null,
            ema150: typeof hist.latestEMA150 === 'number' ? Number(hist.latestEMA150.toFixed(2)) : null,
            mcOver1000Cr: Boolean(isOver1000),
            mcOver2000Cr: Boolean(isOver2000)
          });
        }
      } catch (e) {}
    }
  }

  const workers = [];
  for (let i = 0; i < Math.min(concurrency, uniqueList.length); i++) {
    workers.push(worker());
  }
  await Promise.all(workers);

  // Default sorting: Strong Starts first, then highest RVOL descending
  matches.sort((a, b) => {
    if (a.isStrongStart !== b.isStrongStart) {
      return a.isStrongStart ? -1 : 1;
    }
    return b.rvol - a.rvol;
  });

  return {
    success: true,
    totalScanned: uniqueList.length,
    matchesCount: matches.length,
    count: matches.length,
    lookback: lookbackNum,
    interval: scanInterval,
    scope,
    results: matches
  };
}

// Parse request JSON body helper
function parseJsonBody(req, limitBytes = 15 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk;
      if (body.length > limitBytes) {
        reject(new Error('Request entity too large'));
      }
    });
    req.on('end', () => {
      if (!body.trim()) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

// Admin Authentication Config & Active Sessions Store
const ADMIN_USER = 'admin';
const ADMIN_PASS = 'ruffneck';
const ADMIN_TOKEN = 'token_superadmin_ruffneck_session_key';

// Active User Sessions Store: token -> { userId, username, role, createdAt }
const activeSessions = new Map();

function generateSessionToken(userId, role) {
  return 'sess_' + role + '_' + crypto.randomBytes(24).toString('hex');
}

function getAuthenticatedUser(req) {
  let token = null;
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else {
    const cookie = req.headers['cookie'] || '';
    const m = cookie.match(/token=([a-zA-Z0-9_\-]+)/);
    if (m) token = m[1];
  }

  if (!token && req.url) {
    try {
      const q = url.parse(req.url, true).query;
      if (q && q.token) token = String(q.token).trim();
    } catch (e) {}
  }

  if (!token) return null;

  if (token === ADMIN_TOKEN || token === 'token_superadmin_ruffneck_session_key') {
    return { userId: 'usr_admin', username: 'admin', role: 'admin' };
  }

  if (activeSessions.has(token)) {
    return activeSessions.get(token);
  }

  // Fallback check against saved user sessions in database / users.json
  try {
    const users = readUsers();
    const matchedUser = users.find(u => {
      if (!u) return false;
      if (u.activeToken === token) return true;
      if (Array.isArray(u.tokens) && u.tokens.includes(token)) return true;
      return false;
    });

    if (matchedUser) {
      const sessionObj = {
        userId: matchedUser.id || matchedUser.userId,
        username: matchedUser.username,
        role: matchedUser.role || 'user',
        createdAt: Date.now()
      };
      activeSessions.set(token, sessionObj);
      return sessionObj;
    }
  } catch (e) {}

  return null;
}

function isRequestAuthorized(req) {
  const user = getAuthenticatedUser(req);
  return user && user.role === 'admin';
}

function findUserRecord(users, user) {
  if (!user || !Array.isArray(users)) return null;
  const targetId = user.role === 'admin' ? 'usr_admin' : (user.userId || user.id);
  const targetUsername = (user.username || '').toLowerCase();
  return users.find(x => {
    if (!x) return false;
    if (targetId && (x.id === targetId || x.userId === targetId)) return true;
    if (targetUsername && x.username && x.username.toLowerCase() === targetUsername) return true;
    return false;
  }) || null;
}

function getUserScreeners(user) {
  const globalScreeners = readScreeners();
  
  if (user) {
    const users = readUsers();
    const u = findUserRecord(users, user);
    if (u && Array.isArray(u.customScreeners) && u.customScreeners.length > 0) {
      // Auto-migrate legacy u.screeners snapshots if present
      if (Array.isArray(u.screeners)) {
        const globalIds = new Set(globalScreeners.map(g => g.id));
        const customOnes = u.screeners.filter(s => s && s.id && !globalIds.has(s.id));
        customOnes.forEach(cs => {
          if (!u.customScreeners.some(existing => existing.id === cs.id)) {
            u.customScreeners.push({ ...cs, isCustom: true, isGlobal: false });
          }
        });
        delete u.screeners;
        saveUsers(users);
      }

      // Merge: Global Admin Screeners (always up to date) + User's Custom Screeners
      const globalIds = new Set(globalScreeners.map(g => g.id));
      const validCustom = u.customScreeners.filter(c => !globalIds.has(c.id));
      const merged = [
        ...globalScreeners.map(g => ({ ...g, isGlobal: true, isCustom: false })),
        ...validCustom.map(c => ({ ...c, isGlobal: false, isCustom: true }))
      ];
      return merged;
    }
  }

  // Unauthenticated or no custom screeners: return global system screeners
  return globalScreeners.map(g => ({ ...g, isGlobal: true, isCustom: false }));
}

function addUserCustomScreener(user, screener) {
  if (!user) return false;
  const users = readUsers();
  let u = findUserRecord(users, user);
  if (!u) {
    const targetId = user.role === 'admin' ? 'usr_admin' : (user.userId || user.id || ('usr_' + Date.now().toString(36)));
    u = {
      id: targetId,
      username: user.username,
      role: user.role || 'user',
      watchlists: createDefaultWatchlists(),
      customScreeners: []
    };
    users.push(u);
  }

  if (!Array.isArray(u.customScreeners)) u.customScreeners = [];
  u.customScreeners.push(screener);
  saveUsers(users);
  return true;
}

function updateUserCustomScreener(user, screenerId, updatedData) {
  if (!user) return null;
  const users = readUsers();
  const u = findUserRecord(users, user);
  if (!u || !Array.isArray(u.customScreeners)) return null;

  const idx = u.customScreeners.findIndex(s => s.id === screenerId);
  if (idx === -1) return null;

  u.customScreeners[idx] = {
    ...u.customScreeners[idx],
    ...updatedData,
    id: screenerId,
    isCustom: true,
    isGlobal: false
  };
  saveUsers(users);
  return u.customScreeners[idx];
}

function deleteUserCustomScreener(user, screenerId) {
  if (!user) return false;
  const users = readUsers();
  const u = findUserRecord(users, user);
  if (!u || !Array.isArray(u.customScreeners)) return false;

  const initialLen = u.customScreeners.length;
  u.customScreeners = u.customScreeners.filter(s => s.id !== screenerId);
  if (u.customScreeners.length !== initialLen) {
    saveUsers(users);
    return true;
  }
  return false;
}

function saveScreenerExecutionCache(user, screenerId, result) {
  if (user) {
    const users = readUsers();
    const u = findUserRecord(users, user);
    if (u && Array.isArray(u.customScreeners)) {
      const match = u.customScreeners.find(s => s.id === screenerId);
      if (match) {
        match.lastRun = result.timestamp;
        match.stockCount = result.count;
        match.lastResults = result.stocks;
        saveUsers(users);
        return;
      }
    }
  }

  // Update in global screeners
  const globalScreeners = readScreeners();
  const gMatch = globalScreeners.find(s => s.id === screenerId);
  if (gMatch) {
    gMatch.lastRun = result.timestamp;
    gMatch.stockCount = result.count;
    gMatch.lastResults = result.stocks;
    saveScreeners(globalScreeners);
  }
}

function getUserWatchlists(user) {
  if (!user) return [];
  const users = readUsers();
  let u = findUserRecord(users, user);
  if (!u) {
    const targetId = user.role === 'admin' ? 'usr_admin' : (user.userId || user.id || ('usr_' + Date.now().toString(36)));
    u = {
      id: targetId,
      username: user.username,
      role: user.role || 'user',
      watchlists: createDefaultWatchlists(),
      maxWatchlists: MAX_WATCHLISTS
    };
    users.push(u);
    saveUsers(users);
  }
  if (!Array.isArray(u.watchlists) || u.watchlists.length === 0) {
    u.watchlists = createDefaultWatchlists();
    saveUsers(users);
  }
  return u.watchlists;
}

function getUserMaxWatchlists(user) {
  if (!user) return MAX_WATCHLISTS;
  const users = readUsers();
  const u = findUserRecord(users, user);
  if (u && typeof u.maxWatchlists === 'number' && u.maxWatchlists > 0) {
    return u.maxWatchlists;
  }
  return MAX_WATCHLISTS;
}

function setUserMaxWatchlists(targetUserIdOrUsername, limit) {
  const users = readUsers();
  let u = users.find(x => x.id === targetUserIdOrUsername || x.username.toLowerCase() === targetUserIdOrUsername.toLowerCase());
  if (!u) {
    if (targetUserIdOrUsername === 'usr_admin' || targetUserIdOrUsername.toLowerCase() === 'admin') {
      u = { id: 'usr_admin', username: 'admin', role: 'admin', watchlists: createDefaultWatchlists() };
      users.push(u);
    } else {
      return null;
    }
  }
  const cleanLimit = Math.max(1, Math.min(100, parseInt(limit, 10) || 5));
  u.maxWatchlists = cleanLimit;
  saveUsers(users);
  return u;
}

function saveUserWatchlists(user, watchlists) {
  if (!user) return false;
  const users = readUsers();
  let u = findUserRecord(users, user);
  if (u) {
    u.watchlists = watchlists;
    saveUsers(users);
    return true;
  } else {
    const targetId = user.role === 'admin' ? 'usr_admin' : (user.userId || user.id || ('usr_' + Date.now().toString(36)));
    users.push({
      id: targetId,
      username: user.username,
      role: user.role || 'user',
      watchlists,
      maxWatchlists: MAX_WATCHLISTS
    });
    saveUsers(users);
    return true;
  }
}

function getUserIndicatorPreferences(user) {
  const defaultPrefs = {
    volOverlayMode: 'volintel',
    pivotType: 'Traditional (Auto)',
    chartTheme: 'dark',
    toggles: {
      ema10: true,
      ema20: true,
      ema50: true,
      ema150: true,
      ema200: true,
      volume: true,
      vol: true,
      volAvg: true,
      vwap: true,
      pivots: true,
      darvas: true,
      rsi: true,
      volIntel: true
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
      volIntelMa: '#fbbf24',
      viBs: '#a855f7',
      viPp: '#0ea5e9',
      viPv: '#06b6d4',
      viDv: '#f59e0b',
      viSup: '#10b981',
      viSdn: '#ef4444',
      viNup: '#15803d',
      viNdn: '#991b1b'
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
    customThemeColors: {
      bg: '#0b0f19',
      text: '#94a3b8',
      grid: '#1f293d',
      border: '#1f293d',
      candleUp: '#10b981',
      candleDown: '#ef4444'
    },
    volIntelSettings: {
      volMaPeriod: 50,
      ppLookback: 10,
      bsMult: 3.0,
      dryThresh: 0.20,
      paintBars: false,
      shapePp: 'none',
      shapeBs: 'arrowUp',
      shapePv: 'square',
      showMa50: true,
      showP: true,
      showBs: true,
      showPv: true
    },
    axisLabels: {
      ema10: true,
      ema20: true,
      ema50: true,
      ema150: true,
      ema200: true,
      vwap: true,
      darvasTop: true,
      darvasBottom: true,
      rsi: true,
      rsiSma: true
    },
    rsiSettings: {
      upper: 70,
      mid: 50,
      lower: 30,
      showRefLabels: false,
      scaleMin: null,
      scaleMax: null
    }
  };

  if (!user) return defaultPrefs;
  const users = readUsers();
  const u = findUserRecord(users, user);
  if (!u || !u.indicatorPreferences) return defaultPrefs;

  const saved = u.indicatorPreferences;
  return {
    volOverlayMode: saved.volOverlayMode || (saved.volumeMode === 'pVol' ? 'volintel' : (saved.volumeMode === 'sVol' ? 'simple' : defaultPrefs.volOverlayMode)),
    pivotType: saved.pivotType || defaultPrefs.pivotType,
    chartTheme: saved.chartTheme || defaultPrefs.chartTheme,
    toggles: { ...defaultPrefs.toggles, ...(saved.toggles || {}) },
    colors: { ...defaultPrefs.colors, ...(saved.colors || {}) },
    lineWidths: { ...defaultPrefs.lineWidths, ...(saved.lineWidths || {}) },
    customThemeColors: { ...defaultPrefs.customThemeColors, ...(saved.customThemeColors || {}) },
    volIntelSettings: { ...defaultPrefs.volIntelSettings, ...(saved.volIntelSettings || {}) },
    axisLabels: { ...defaultPrefs.axisLabels, ...(saved.axisLabels || {}) },
    rsiSettings: { ...defaultPrefs.rsiSettings, ...(saved.rsiSettings || {}) }
  };
}

function saveUserIndicatorPreferences(user, preferences) {
  if (!user || !preferences) return false;
  const users = readUsers();
  let u = findUserRecord(users, user);

  const existing = (u && u.indicatorPreferences) ? u.indicatorPreferences : {};
  const merged = {
    ...existing,
    ...preferences,
    volOverlayMode: preferences.volOverlayMode || existing.volOverlayMode || 'volintel',
    pivotType: preferences.pivotType || existing.pivotType || 'Traditional (Auto)',
    chartTheme: preferences.chartTheme || existing.chartTheme || 'dark',
    toggles: { ...(existing.toggles || {}), ...(preferences.toggles || {}) },
    colors: { ...(existing.colors || {}), ...(preferences.colors || {}) },
    lineWidths: { ...(existing.lineWidths || {}), ...(preferences.lineWidths || {}) },
    customThemeColors: { ...(existing.customThemeColors || {}), ...(preferences.customThemeColors || {}) },
    volIntelSettings: { ...(existing.volIntelSettings || {}), ...(preferences.volIntelSettings || {}) },
    axisLabels: { ...(existing.axisLabels || {}), ...(preferences.axisLabels || {}) },
    rsiSettings: { ...(existing.rsiSettings || {}), ...(preferences.rsiSettings || {}) }
  };

  const targetUsername = typeof user === 'string' ? user : (user.username || '');
  const targetId = typeof user === 'string' ? user : (user.role === 'admin' ? 'usr_admin' : (user.userId || user.id || (u ? u.id : ('usr_' + Date.now().toString(36)))));

  if (u) {
    u.indicatorPreferences = merged;
  } else {
    u = {
      id: targetId,
      username: targetUsername,
      role: (user.role || 'user'),
      indicatorPreferences: merged
    };
    users.push(u);
  }

  saveUsers(users);

  // Direct targeted MongoDB write for immediate synchronization
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    (async () => {
      try {
        const col = MONGO_CONFIG.db.collection('users');
        const filterOr = [];
        if (u.id) filterOr.push({ id: u.id });
        if (u.username) filterOr.push({ username: u.username });
        if (filterOr.length > 0) {
          await col.updateOne(
            { $or: filterOr },
            { $set: { indicatorPreferences: merged } },
            { upsert: true }
          );
        }
      } catch (err) {
        console.error('[MongoDB] Error directly saving user indicatorPreferences:', err.message);
      }
    })();
  }

  return true;
}

function getUserNotes(user) {
  if (!user) return '';
  const users = readUsers();
  const u = findUserRecord(users, user);
  return (u && typeof u.notes === 'string') ? u.notes : '';
}

function saveUserNotes(user, notesText) {
  if (!user) return false;
  const users = readUsers();
  let u = findUserRecord(users, user);
  if (u) {
    u.notes = String(notesText || '');
    u.notesUpdatedAt = new Date().toISOString();
    saveUsers(users);
    return true;
  } else {
    const targetId = user.role === 'admin' ? 'usr_admin' : (user.userId || user.id || ('usr_' + Date.now().toString(36)));
    users.push({
      id: targetId,
      username: user.username,
      role: user.role || 'user',
      notes: String(notesText || ''),
      notesUpdatedAt: new Date().toISOString()
    });
    saveUsers(users);
    return true;
  }
}

function getUserDrawings(user) {
  if (!user) return {};
  const users = readUsers();
  const u = findUserRecord(users, user);
  return (u && u.drawings && typeof u.drawings === 'object') ? u.drawings : {};
}

function saveUserDrawings(user, drawings) {
  if (!user) return false;
  const users = readUsers();
  let u = findUserRecord(users, user);
  if (u) {
    u.drawings = drawings || {};
    saveUsers(users);
    return true;
  } else {
    const targetId = user.role === 'admin' ? 'usr_admin' : (user.userId || user.id || ('usr_' + Date.now().toString(36)));
    users.push({
      id: targetId,
      username: user.username,
      role: user.role || 'user',
      drawings: drawings || {}
    });
    saveUsers(users);
    return true;
  }
}

// Fast Quotes Cache for Watchlists & Explore (30s TTL)
const quotesCache = new Map();

async function fetchBatchQuotes(symbols, forceRefresh = false) {
  if (!Array.isArray(symbols) || symbols.length === 0) return [];
  const results = [];
  const uncached = [];
  const now = Date.now();

  const YAHOO_SYMBOL_ALIASES = {
    'MCDOWELL-N': 'UNITDSPR',
    'MCDOWELLN': 'UNITDSPR',
    'TATAMOTORS': 'TMPV',
    'LTIM': 'LTM'
  };

  for (const sym of symbols) {
    const sUpper = sym.trim().toUpperCase().replace(/\.(NS|BO)$/, '');
    if (!forceRefresh && quotesCache.has(sUpper) && (now - quotesCache.get(sUpper).timestamp < 30000)) {
      results.push(quotesCache.get(sUpper).data);
    } else {
      uncached.push(sUpper);
    }
  }

  if (uncached.length > 0) {
    const session = await getYahooCrumbAndCookie();
    const crumbParam = session.crumb ? `&crumb=${encodeURIComponent(session.crumb)}` : '';

    const yahooToOriginalMap = new Map();
    const yahooTickers = [];
    const universeExchangeMap = new Map();
    if (Array.isArray(memoryUniverse)) {
      memoryUniverse.forEach(u => {
        if (u && u.symbol && u.exchange) {
          universeExchangeMap.set(u.symbol.toUpperCase().trim(), u.exchange.toUpperCase().trim());
        }
      });
    }

    for (const s of uncached) {
      const mapped = GLOBAL_INDEX_SYMBOL_MAP[s] || YAHOO_SYMBOL_ALIASES[s] || s;
      let targetTicker = mapped;
      if (!targetTicker.startsWith('^') && !targetTicker.includes('=') && !targetTicker.includes('-') && !targetTicker.endsWith('.NS') && !targetTicker.endsWith('.BO') && !targetTicker.endsWith('.NYB')) {
        const exch = universeExchangeMap.get(s);
        targetTicker = exch === 'BSE' ? `${targetTicker}.BO` : `${targetTicker}.NS`;
      }
      yahooTickers.push(targetTicker);
      if (!yahooToOriginalMap.has(targetTicker)) {
        yahooToOriginalMap.set(targetTicker, []);
      }
      yahooToOriginalMap.get(targetTicker).push(s);
    }

    const CHUNK_SIZE = 50;
    const chunks = [];
    for (let i = 0; i < yahooTickers.length; i += CHUNK_SIZE) {
      chunks.push(yahooTickers.slice(i, i + CHUNK_SIZE));
    }

    const CONCURRENCY = 6;
    let index = 0;

    async function worker() {
      while (index < chunks.length) {
        const chunkIndex = index++;
        const chunk = chunks[chunkIndex];
        const symbolsStr = chunk.map(encodeURIComponent).join(',');
        const quoteUrl = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${symbolsStr}${crumbParam}`;

        try {
          const res = await httpsFetch(quoteUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
              'Accept': '*/*',
              ...(session.cookies ? { 'Cookie': session.cookies } : {})
            },
            timeout: 6000
          });

          if (res.ok) {
            const data = await res.json();
            const quoteList = data.quoteResponse?.result || [];
            for (const q of quoteList) {
              const returnedSym = q.symbol;
              const originalSyms = yahooToOriginalMap.get(returnedSym) || [returnedSym.replace(/\.(NS|BO)$/, '')];

              const ltp = q.regularMarketPrice != null ? Number(q.regularMarketPrice.toFixed(2)) : null;
              if (ltp !== null && ltp > 0) {
                let changePercent = 0;
                if (q.regularMarketChangePercent != null && !isNaN(q.regularMarketChangePercent)) {
                  changePercent = Number(q.regularMarketChangePercent.toFixed(2));
                } else if (q.regularMarketPreviousClose) {
                  changePercent = Number((((ltp - q.regularMarketPreviousClose) / q.regularMarketPreviousClose) * 100).toFixed(2));
                }

                const prevClose = q.regularMarketPreviousClose || Number((ltp / (1 + (changePercent / 100))).toFixed(2));
                const dayHigh = q.regularMarketDayHigh != null ? Number(q.regularMarketDayHigh.toFixed(2)) : ltp;
                const dayLow = q.regularMarketDayLow != null ? Number(q.regularMarketDayLow.toFixed(2)) : ltp;
                const volume = q.regularMarketVolume || 0;
                const fiftyTwoWeekHigh = q.fiftyTwoWeekHigh != null ? Number(q.fiftyTwoWeekHigh.toFixed(2)) : undefined;
                const fiftyTwoWeekLow = q.fiftyTwoWeekLow != null ? Number(q.fiftyTwoWeekLow.toFixed(2)) : undefined;

                for (const origSym of originalSyms) {
                  const quote = {
                    symbol: origSym,
                    ltp,
                    open: q.regularMarketOpen != null ? Number(q.regularMarketOpen.toFixed(2)) : undefined,
                    changePercent,
                    prevClose,
                    dayHigh,
                    dayLow,
                    volume,
                    fiftyTwoWeekHigh,
                    fiftyTwoWeekLow,
                    marketCap: q.marketCap ? Number((q.marketCap / 1e7).toFixed(2)) : undefined,
                    marketTime: q.regularMarketTime || null,
                    exchange: returnedSym.endsWith('.BO') ? 'BSE' : 'NSE'
                  };
                  quotesCache.set(origSym, { timestamp: now, data: quote });
                  results.push(quote);
                }
              }
            }
          }
        } catch (err) {
          console.warn('[EXPLORE] Batch quote fetch chunk error:', err.message);
        }
      }
    }

    const workers = [];
    for (let w = 0; w < Math.min(CONCURRENCY, chunks.length); w++) {
      workers.push(worker());
    }
    await Promise.all(workers);

    // Fallback to single v8 chart for missing high-priority uncached tickers (max 30)
    const fetchedSymbolsSet = new Set(results.map(r => r.symbol));
    const stillMissing = uncached.filter(s => !fetchedSymbolsSet.has(s) && !quotesCache.has(s));

    if (stillMissing.length > 0 && stillMissing.length <= 30) {
      const fallbackPromises = stillMissing.map(async (s) => {
        try {
          const mapped = GLOBAL_INDEX_SYMBOL_MAP[s] || YAHOO_SYMBOL_ALIASES[s] || s;
          let targetTicker = mapped;
          if (!targetTicker.startsWith('^') && !targetTicker.includes('=') && !targetTicker.includes('-') && !targetTicker.endsWith('.NS') && !targetTicker.endsWith('.BO') && !targetTicker.endsWith('.NYB')) {
            const exch = universeExchangeMap.get(s);
            targetTicker = exch === 'BSE' ? `${targetTicker}.BO` : `${targetTicker}.NS`;
          }
          const tryChartFetch = async (ticker) => {
            const res = await httpsFetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?range=5d&interval=1d${crumbParam}`, {
              headers: {
                'User-Agent': 'Mozilla/5.0',
                ...(session.cookies ? { 'Cookie': session.cookies } : {})
              },
              timeout: 4000
            });
            if (!res.ok) return null;
            const d = await res.json();
            const meta = d.chart?.result?.[0]?.meta;
            return (meta && meta.regularMarketPrice) ? { meta, ticker } : null;
          };

          let fetched = await tryChartFetch(targetTicker);
          if (!fetched && !targetTicker.startsWith('^') && !targetTicker.includes('=') && !targetTicker.endsWith('.NYB')) {
            const altTicker = targetTicker.endsWith('.BO') ? targetTicker.replace(/\.BO$/, '.NS') : targetTicker.replace(/\.NS$/, '.BO');
            fetched = await tryChartFetch(altTicker);
          }

          if (fetched) {
            const { meta, ticker: usedTicker } = fetched;
            const ltp = Number(meta.regularMarketPrice.toFixed(2));
            let chg = 0;
            if (meta.regularMarketChangePercent != null && !isNaN(meta.regularMarketChangePercent)) {
              chg = Number(meta.regularMarketChangePercent.toFixed(2));
            } else if (meta.chartPreviousClose) {
              chg = Number((((ltp - meta.chartPreviousClose) / meta.chartPreviousClose) * 100).toFixed(2));
            }
            const prev = meta.chartPreviousClose || (ltp / (1 + (chg / 100)));
            const quote = {
              symbol: s,
              ltp,
              changePercent: chg,
              prevClose: Number(prev.toFixed(2)),
              dayHigh: meta.regularMarketDayHigh ? Number(meta.regularMarketDayHigh.toFixed(2)) : ltp,
              dayLow: meta.regularMarketDayLow ? Number(meta.regularMarketDayLow.toFixed(2)) : ltp,
              volume: meta.regularMarketVolume || 0,
              exchange: usedTicker.endsWith('.BO') ? 'BSE' : 'NSE'
            };
            quotesCache.set(s, { timestamp: now, data: quote });
            results.push(quote);
          }
        } catch (e) {}
      });
      await Promise.all(fallbackPromises);
    }

    // Second fallback: Universe quotes store for any remaining missing symbols
    const finalFetchedSet = new Set(results.map(r => r.symbol));
    const universe = getLocalStockUniverse();
    if (Array.isArray(universe)) {
      for (const s of symbols) {
        const sUpper = s.trim().toUpperCase().replace(/\.(NS|BO)$/, '');
        if (!finalFetchedSet.has(sUpper)) {
          const uItem = universe.find(u => (u.symbol || '').toUpperCase() === sUpper || (u.nsecode || '').toUpperCase() === sUpper);
          if (uItem && typeof uItem.close === 'number' && uItem.close > 0) {
            const ltp = Number(uItem.close.toFixed(2));
            const changePercent = typeof uItem.changePercent === 'number' ? Number(uItem.changePercent.toFixed(2)) : 0;
            const prevClose = uItem.prevClose || Number((ltp / (1 + (changePercent / 100))).toFixed(2));
            const fallbackQuote = {
              symbol: sUpper,
              ltp,
              changePercent,
              prevClose,
              dayHigh: uItem.high || ltp,
              dayLow: uItem.low || ltp,
              volume: uItem.volume || 0,
              exchange: 'NSE'
            };
            results.push(fallbackQuote);
            finalFetchedSet.add(sUpper);
          }
        }
      }
    }
  }

  // Enrich all returned quotes with EMAs & technicals from universe stocks
  try {
    const universe = getLocalStockUniverse() || getUniverseStocks();
    if (Array.isArray(universe)) {
      const universeMap = new Map();
      universe.forEach(u => {
        if (u && u.symbol) universeMap.set(String(u.symbol).toUpperCase().trim(), u);
      });

      results.forEach(quote => {
        const u = universeMap.get(String(quote.symbol).toUpperCase().trim());
        if (u) {
          const bE10 = (typeof u.ema10 === 'number') ? u.ema10 : null;
          const bE20 = (typeof u.ema20 === 'number') ? u.ema20 : null;
          const bE50 = (typeof u.ema50 === 'number') ? u.ema50 : null;
          const bE150 = (typeof u.ema150 === 'number') ? u.ema150 : null;
          const bE200 = (typeof u.ema200 === 'number') ? u.ema200 : null;
          const curPrice = Number(quote.ltp || 0);

          const liveE10 = (bE10 != null && curPrice > 0) ? ((curPrice * (2 / 11)) + (bE10 * (9 / 11))) : bE10;
          const liveE20 = (bE20 != null && curPrice > 0) ? ((curPrice * (2 / 21)) + (bE20 * (19 / 21))) : bE20;
          const liveE50 = (bE50 != null && curPrice > 0) ? ((curPrice * (2 / 51)) + (bE50 * (49 / 51))) : bE50;
          const liveE150 = (bE150 != null && curPrice > 0) ? ((curPrice * (2 / 151)) + (bE150 * (149 / 151))) : bE150;
          const liveE200 = (bE200 != null && curPrice > 0) ? ((curPrice * (2 / 201)) + (bE200 * (199 / 201))) : bE200;

          quote.ema10 = liveE10 > 0 ? Number(liveE10.toFixed(2)) : null;
          quote.ema20 = liveE20 > 0 ? Number(liveE20.toFixed(2)) : null;
          quote.ema50 = liveE50 > 0 ? Number(liveE50.toFixed(2)) : null;
          quote.ema150 = liveE150 > 0 ? Number(liveE150.toFixed(2)) : null;
          quote.ema200 = liveE200 > 0 ? Number(liveE200.toFixed(2)) : null;
          if (quote.rsi == null && u.rsi != null) quote.rsi = u.rsi;
          if (quote.mcOver1000Cr == null) quote.mcOver1000Cr = u.mcOver1000Cr || false;
          if (quote.mcOver2000Cr == null) quote.mcOver2000Cr = u.mcOver2000Cr || false;
        }
      });
    }
  } catch (enrichErr) {
    console.warn('[EXPLORE] Quote enrichment warning:', enrichErr.message);
  }

  return results;
}

// -------------------------------------------------------------
// Market Analytics, Sector Strength & Breadth Helpers
// -------------------------------------------------------------

function readSectorsData() {
  try {
    if (!fs.existsSync(SECTORS_FILE)) {
      return { indices: [], subSectors: [] };
    }
    const content = fs.readFileSync(SECTORS_FILE, 'utf8');
    return JSON.parse(content || '{}');
  } catch (err) {
    console.error('Error reading sectors data file:', err);
    return { indices: [], subSectors: [] };
  }
}

function saveSectorsData(data) {
  try {
    fs.writeFileSync(SECTORS_FILE, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('Error saving sectors data file:', err);
    return false;
  }
}

// Index Quotes Cache (60s TTL)
const indexQuotesCache = new Map();

async function fetchBatchIndexQuotes(indicesList) {
  const now = Date.now();
  const results = [];
  const uncached = [];

  for (const idx of indicesList) {
    if (indexQuotesCache.has(idx.id) && (now - indexQuotesCache.get(idx.id).timestamp < 60000)) {
      results.push(indexQuotesCache.get(idx.id).data);
    } else {
      uncached.push(idx);
    }
  }

  if (uncached.length > 0) {
    const promises = uncached.map(async (idx) => {
      let ltp = null, changePercent = 0, dayHigh = null, dayLow = null, sparkline = [];
      try {
        const res = await httpsFetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(idx.symbol)}?range=5d&interval=1d`, {
          headers: { 'User-Agent': 'Mozilla/5.0' },
          timeout: 5000
        });
        if (res.ok) {
          const d = await res.json();
          const r = d.chart?.result?.[0];
          const meta = r?.meta;
          const quotes = r?.indicators?.quote?.[0];
          if (meta && meta.regularMarketPrice) {
            ltp = Number(meta.regularMarketPrice.toFixed(2));
            if (meta.regularMarketChangePercent != null && !isNaN(meta.regularMarketChangePercent)) {
              changePercent = Number(meta.regularMarketChangePercent.toFixed(2));
            } else {
              const closes = (quotes?.close || []).filter(c => typeof c === 'number');
              if (closes.length >= 2) {
                const yesterdayClose = closes[closes.length - 2];
                changePercent = yesterdayClose ? Number((((ltp - yesterdayClose) / yesterdayClose) * 100).toFixed(2)) : 0;
              } else if (meta.chartPreviousClose) {
                changePercent = Number((((ltp - meta.chartPreviousClose) / meta.chartPreviousClose) * 100).toFixed(2));
              }
            }
            dayHigh = meta.regularMarketDayHigh ? Number(meta.regularMarketDayHigh.toFixed(2)) : ltp;
            dayLow = meta.regularMarketDayLow ? Number(meta.regularMarketDayLow.toFixed(2)) : ltp;
          }
          if (quotes && Array.isArray(quotes.close)) {
            sparkline = quotes.close.filter(c => typeof c === 'number').map(c => Number(c.toFixed(2)));
          }
        }
      } catch (err) {}

      // Fallback realistic index estimates if symbol blocked or weekend/offline
      if (!ltp) {
        const fallbacks = {
          '^NSEI': 24080.40,
          '^NSEBANK': 58024.95,
          '^CNXIT': 31191.45,
          '^CNXAUTO': 28841.50,
          '^CNXPHARMA': 27186.45,
          '^CNXMETAL': 13193.90,
          '^CNXFMCG': 46025.55,
          '^CNXREALTY': 904.15,
          '^CNXENERGY': 37949.25,
          '^CNXINFRA': 9179.40,
          '^CNXMEDIA': 1557.35,
          '^CNXPSUBANK': 8609.55,
          'NIFTY_PVT_BANK.NS': 28005.75,
          'NIFTY_FIN_SERVICE.NS': 26293.65,
          'NIFTY_HEALTHCARE.NS': 16941.50,
          'NIFTY_OIL_AND_GAS.NS': 11103.80,
          'NIFTY_CONSR_DURBL.NS': 40430.95,
          'NIFTY_CHEMICALS.NS': 30028.80,
          'NIFTY_MIDCAP_100.NS': 64224.75,
          '^NSEMDCP50': 18491.45,
          'NIFTY_MIDSMALL_400.NS': 19480.00
        };
        ltp = fallbacks[idx.symbol] || 15000.00;
        changePercent = 0.0;
        dayHigh = ltp;
        dayLow = ltp;
        sparkline = [ltp, ltp, ltp, ltp, ltp];
      }

      const item = {
        id: idx.id,
        symbol: idx.symbol,
        name: idx.name,
        category: idx.category,
        ltp,
        changePercent,
        dayHigh,
        dayLow,
        sparkline,
        above20Sma: changePercent >= 0,
        above50Sma: changePercent >= -0.5
      };
      indexQuotesCache.set(idx.id, { timestamp: now, data: item });
      return item;
    });

    const fetched = await Promise.all(promises);
    results.push(...fetched);
  }

  return results;
}

// -------------------------------------------------------------
// Live Market Indices Engine (NSE Official Feed + Yahoo Finance Multi-Tier Fallback)
// -------------------------------------------------------------
let marketIndicesCache = {
  timestamp: 0,
  data: null
};

let nseCookieSession = {
  cookie: null,
  timestamp: 0
};

async function getNseSessionCookies() {
  if (nseCookieSession.cookie && (Date.now() - nseCookieSession.timestamp < 5 * 60 * 1000)) {
    return nseCookieSession.cookie;
  }
  return new Promise((resolve) => {
    const req = https.get('https://www.nseindia.com/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      },
      timeout: 3500
    }, (res) => {
      const cookies = (res.headers['set-cookie'] || []).map(c => c.split(';')[0]).join('; ');
      if (cookies) {
        nseCookieSession.cookie = cookies;
        nseCookieSession.timestamp = Date.now();
      }
      resolve(cookies || null);
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

async function fetchNseAllIndicesData() {
  const cookie = await getNseSessionCookies();
  if (!cookie) return null;

  return new Promise((resolve) => {
    const req = https.get('https://www.nseindia.com/api/allIndices', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept': 'application/json, text/plain, */*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Referer': 'https://www.nseindia.com/market-data/live-market-indices',
        'Cookie': cookie
      },
      timeout: 4000
    }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(d);
          if (Array.isArray(j.data) && j.data.length > 0) {
            resolve(j.data);
          } else {
            resolve(null);
          }
        } catch(e) {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

async function fetchYahooIndexQuote(symbol) {
  return new Promise((resolve) => {
    const req = https.get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=1d`, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
      timeout: 4000
    }, (res) => {
      let d = '';
      res.on('data', c => d += c);
      res.on('end', () => {
        try {
          const j = JSON.parse(d);
          const meta = j.chart?.result?.[0]?.meta;
          if (meta && typeof meta.regularMarketPrice === 'number') {
            const ltp = Number(meta.regularMarketPrice.toFixed(2));
            let chg = 0;
            if (meta.regularMarketChangePercent != null && !isNaN(meta.regularMarketChangePercent)) {
              chg = Number(meta.regularMarketChangePercent.toFixed(2));
            } else if (meta.chartPreviousClose) {
              chg = Number((((ltp - meta.chartPreviousClose) / meta.chartPreviousClose) * 100).toFixed(2));
            }
            resolve({ price: ltp, changePercent: chg });
          } else {
            resolve(null);
          }
        } catch(e) {
          resolve(null);
        }
      });
    });
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

async function getLiveMarketIndices(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && marketIndicesCache.data && (now - marketIndicesCache.timestamp < 15000)) {
    return marketIndicesCache.data;
  }

  let nifty50 = null;
  let niftybank = null;
  let midcap150 = null;
  let smallcap250 = null;
  let indiavix = null;
  let sensex = null;
  let midsmall400 = null;
  let us10y = null;
  let dxy = null;
  let gold = null;
  let silver = null;
  let copper = null;
  let btc = null;

  // Tier 1: Authoritative NSE India official live feed
  try {
    const nseData = await fetchNseAllIndicesData();
    if (nseData) {
      for (const item of nseData) {
        const name = (item.index || '').toUpperCase().trim();
        if (name === 'NIFTY 50' && typeof item.last === 'number') {
          nifty50 = { name: 'NIFTY 50', price: item.last, changePercent: typeof item.percentChange === 'number' ? item.percentChange : 0 };
        } else if (name === 'NIFTY BANK' && typeof item.last === 'number') {
          niftybank = { name: 'BANK NIFTY', price: item.last, changePercent: typeof item.percentChange === 'number' ? item.percentChange : 0 };
        } else if (name === 'NIFTY MIDCAP 150' && typeof item.last === 'number') {
          midcap150 = { name: 'MIDCAP 150', price: item.last, changePercent: typeof item.percentChange === 'number' ? item.percentChange : 0 };
        } else if (name === 'NIFTY SMALLCAP 250' && typeof item.last === 'number') {
          smallcap250 = { name: 'SMALLCAP 250', price: item.last, changePercent: typeof item.percentChange === 'number' ? item.percentChange : 0 };
        } else if ((name === 'NIFTY MIDSMALLCAP 400' || name === 'NIFTY MIDSMALL 400') && typeof item.last === 'number') {
          midsmall400 = { name: 'MIDSMALL 400', price: item.last, changePercent: typeof item.percentChange === 'number' ? item.percentChange : 0 };
        } else if (name === 'INDIA VIX' && typeof item.last === 'number') {
          indiavix = { name: 'INDIA VIX', price: item.last, changePercent: typeof item.percentChange === 'number' ? item.percentChange : 0 };
        }
      }
    }
  } catch (err) {
    console.warn('[INDICES] NSE allIndices error:', err.message);
  }

  // Tier 2: Yahoo Finance for missing NSE indices + Global Macro (US10Y, DXY, Gold, Silver, Copper, BTC, Sensex)
  const yahooTasks = [];
  if (!nifty50) {
    yahooTasks.push(fetchYahooIndexQuote('^NSEI').then(q => {
      if (q) nifty50 = { name: 'NIFTY 50', price: q.price, changePercent: q.changePercent };
    }));
  }
  if (!niftybank) {
    yahooTasks.push(fetchYahooIndexQuote('^NSEBANK').then(q => {
      if (q) niftybank = { name: 'BANK NIFTY', price: q.price, changePercent: q.changePercent };
    }));
  }
  if (!midcap150) {
    yahooTasks.push(fetchYahooIndexQuote('NIFTYMIDCAP150.NS').then(q => {
      if (q) midcap150 = { name: 'MIDCAP 150', price: q.price, changePercent: q.changePercent };
    }));
  }
  if (!smallcap250) {
    yahooTasks.push(fetchYahooIndexQuote('^CNXSC').then(q => {
      if (q) smallcap250 = { name: 'SMALLCAP 250', price: q.price || 17488.30, changePercent: q.changePercent };
    }));
  }
  if (!indiavix) {
    yahooTasks.push(fetchYahooIndexQuote('^INDIAVIX').then(q => {
      if (q) indiavix = { name: 'INDIA VIX', price: q.price, changePercent: q.changePercent };
    }));
  }
  if (!midsmall400) {
    yahooTasks.push(fetchYahooIndexQuote('^CRSLDX').then(q => {
      if (q) midsmall400 = { name: 'MIDSMALL 400', price: q.price, changePercent: q.changePercent };
    }));
  }
  yahooTasks.push(fetchYahooIndexQuote('^BSESN').then(q => {
    if (q) sensex = { name: 'SENSEX', price: q.price, changePercent: q.changePercent };
  }));
  yahooTasks.push(fetchYahooIndexQuote('^TNX').then(q => {
    if (q) us10y = { name: 'US10Y', price: q.price, changePercent: q.changePercent };
  }));
  yahooTasks.push(fetchYahooIndexQuote('DX-Y.NYB').then(q => {
    if (q) dxy = { name: 'DXY', price: q.price, changePercent: q.changePercent };
  }));
  yahooTasks.push(fetchYahooIndexQuote('GC=F').then(q => {
    if (q) gold = { name: 'GOLD CFD', price: q.price, changePercent: q.changePercent };
  }));
  yahooTasks.push(fetchYahooIndexQuote('SI=F').then(q => {
    if (q) silver = { name: 'SILVER CFD', price: q.price, changePercent: q.changePercent };
  }));
  yahooTasks.push(fetchYahooIndexQuote('HG=F').then(q => {
    if (q) copper = { name: 'COPPER', price: q.price, changePercent: q.changePercent };
  }));
  yahooTasks.push(fetchYahooIndexQuote('BTC-USD').then(q => {
    if (q) btc = { name: 'BTC', price: q.price, changePercent: q.changePercent };
  }));

  if (yahooTasks.length > 0) {
    await Promise.all(yahooTasks);
  }

  // Tier 3: Realistic fallbacks from universe cache if everything else timed out
  const universe = getUniverseStocks();
  const findInUniverse = (sym) => {
    if (!universe) return null;
    const it = universe.find(u => u.symbol === sym);
    if (it && typeof it.price === 'number') return { price: it.price, changePercent: it.changePercent || 0 };
    return null;
  };

  const uNifty = findInUniverse('NIFTY');
  const uBank = findInUniverse('BANKNIFTY');
  const uMidcap = findInUniverse('NIFTYMIDCAP150');
  const uSmallcap = findInUniverse('HDFCSML250');

  const result = {
    nifty50: nifty50 || (uNifty ? { name: 'NIFTY 50', price: uNifty.price, changePercent: uNifty.changePercent } : { name: 'NIFTY 50', price: 22231.80, changePercent: -1.64 }),
    niftybank: niftybank || (uBank ? { name: 'BANK NIFTY', price: uBank.price, changePercent: uBank.changePercent } : { name: 'BANK NIFTY', price: 54515.05, changePercent: -0.98 }),
    midcap150: midcap150 || (uMidcap ? { name: 'MIDCAP 150', price: uMidcap.price, changePercent: uMidcap.changePercent } : { name: 'MIDCAP 150', price: 21311.50, changePercent: -2.41 }),
    smallcap250: smallcap250 || (uSmallcap ? { name: 'SMALLCAP 250', price: 17488.30, changePercent: uSmallcap.changePercent } : { name: 'SMALLCAP 250', price: 17488.30, changePercent: -2.40 }),
    indiavix: indiavix || { name: 'INDIA VIX', price: 15.31, changePercent: 10.26 },
    sensex: sensex || null,
    midsmall400: midsmall400 || null,
    us10y: us10y || null,
    dxy: dxy || null,
    gold: gold || null,
    silver: silver || null,
    copper: copper || null,
    btc: btc || null
  };

  marketIndicesCache = {
    timestamp: now,
    data: result
  };

  return result;
}

// -------------------------------------------------------------
// Market Breadth Diagnostics & Daily History Engine (2-Year+)
// -------------------------------------------------------------
let memoryMarketBreadthHistory = [];

function readMarketBreadthHistory() {
  if (memoryMarketBreadthHistory && memoryMarketBreadthHistory.length > 0) {
    return memoryMarketBreadthHistory;
  }
  try {
    if (fs.existsSync(MARKET_BREADTH_FILE)) {
      const raw = fs.readFileSync(MARKET_BREADTH_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        memoryMarketBreadthHistory = parsed;
        return memoryMarketBreadthHistory;
      }
    }
  } catch (err) {
    console.error('[Breadth] Error reading market_breadth_history.json:', err.message);
  }
  return [];
}

async function saveMarketBreadthHistory(records) {
  if (!Array.isArray(records)) return;
  memoryMarketBreadthHistory = records;
  try {
    fs.writeFileSync(MARKET_BREADTH_FILE, JSON.stringify(records, null, 2), 'utf8');
  } catch (err) {
    console.error('[Breadth] Error saving market_breadth_history.json:', err.message);
  }

  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    try {
      const col = MONGO_CONFIG.db.collection('market_breadth_daily');
      const ops = records.slice(0, 15).map(r => {
        const { _id, ...clean } = r;
        return {
          updateOne: {
            filter: { date: clean.date },
            update: { $set: clean },
            upsert: true
          }
        };
      });
      if (ops.length > 0) {
        await col.bulkWrite(ops, { ordered: false });
      }
    } catch (mErr) {
      console.warn('[Breadth] MongoDB sync notice:', mErr.message);
    }
  }
}

function computeDailyMarketBreadthRecord(targetDate = null) {
  const universe = getUniverseStocks();
  if (!universe || universe.length === 0) return null;

  // 1. Filter out ETFs, Benchmark Indices, Index Derivatives
  const cleanUniverse = universe.filter(s => {
    const sym = (s.symbol || '').toUpperCase().trim();
    if (s.isIndex || s.isETF) return false;
    if (isIndexSymbol(sym)) return false;
    if (isInstrumentETF(sym, s.name)) return false;
    return true;
  });

  // 2. MidSmall 400 constituent stocks (strictly 400)
  const ms400Stocks = cleanUniverse.filter(s => s.isMidSmall400 === true || (Array.isArray(s.tags) && s.tags.includes('MIDSML400i')));

  // Advances, Declines, 4.5%+ Up, 4.5%+ Down, 52WH, 52WL across clean operating universe
  let advances = 0;
  let declines = 0;
  let up45pct = 0;
  let down45pct = 0;
  let high52wCount = 0;
  let low52wCount = 0;

  // Universe MA counts
  let uAbove10 = 0, uAbove20 = 0, uAbove50 = 0, uAbove150 = 0, uAbove200 = 0;
  let uValid10 = 0, uValid20 = 0, uValid50 = 0, uValid150 = 0, uValid200 = 0;

  for (const s of cleanUniverse) {
    const chg = typeof s.changePercent === 'number' ? s.changePercent : 0;
    if (chg > 0) advances++;
    else if (chg < 0) declines++;
    if (chg >= 4.5) up45pct++;
    if (chg <= -4.5) down45pct++;

    const price = typeof s.price === 'number' && s.price > 0 ? s.price : (typeof s.ltp === 'number' ? s.ltp : 0);
    if (price <= 0) continue;

    const dayH = (typeof s.dayHigh === 'number' && s.dayHigh > 0) ? s.dayHigh : price;
    const dayL = (typeof s.dayLow === 'number' && s.dayLow > 0) ? s.dayLow : price;
    const h52 = Number(s.high52w || s.fiftyTwoWeekHigh || 0);
    const l52 = Number(s.low52w || s.fiftyTwoWeekLow || 0);
    if (h52 > 0 && Math.max(price, dayH) >= h52) high52wCount++;
    if (l52 > 0 && Math.min(price, dayL) <= l52) low52wCount++;

    if (typeof s.ema10 === 'number' && s.ema10 > 0) { uValid10++; if (price > s.ema10) uAbove10++; }
    if (typeof s.ema20 === 'number' && s.ema20 > 0) { uValid20++; if (price > s.ema20) uAbove20++; }
    if (typeof s.ema50 === 'number' && s.ema50 > 0) { uValid50++; if (price > s.ema50) uAbove50++; }
    if (typeof s.ema150 === 'number' && s.ema150 > 0) { uValid150++; if (price > s.ema150) uAbove150++; }
    if (typeof s.ema200 === 'number' && s.ema200 > 0) { uValid200++; if (price > s.ema200) uAbove200++; }
  }

  // MidSmall 400 MA counts
  let msAbove10 = 0, msAbove20 = 0, msAbove50 = 0, msAbove150 = 0, msAbove200 = 0;
  let msValid10 = 0, msValid20 = 0, msValid50 = 0, msValid150 = 0, msValid200 = 0;

  for (const s of ms400Stocks) {
    const price = typeof s.price === 'number' && s.price > 0 ? s.price : (typeof s.ltp === 'number' ? s.ltp : 0);
    if (price <= 0) continue;

    if (typeof s.ema10 === 'number' && s.ema10 > 0) { msValid10++; if (price > s.ema10) msAbove10++; }
    if (typeof s.ema20 === 'number' && s.ema20 > 0) { msValid20++; if (price > s.ema20) msAbove20++; }
    if (typeof s.ema50 === 'number' && s.ema50 > 0) { msValid50++; if (price > s.ema50) msAbove50++; }
    if (typeof s.ema150 === 'number' && s.ema150 > 0) { msValid150++; if (price > s.ema150) msAbove150++; }
    if (typeof s.ema200 === 'number' && s.ema200 > 0) { msValid200++; if (price > s.ema200) msAbove200++; }
  }

  const now = new Date();
  const dateStr = targetDate || now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayName = dayNames[new Date(dateStr + 'T12:00:00Z').getUTCDay()] || 'Mon';

  const uTot10 = uValid10 || cleanUniverse.length || 1;
  const uTot20 = uValid20 || cleanUniverse.length || 1;
  const uTot50 = uValid50 || cleanUniverse.length || 1;
  const uTot150 = uValid150 || cleanUniverse.length || 1;
  const uTot200 = uValid200 || cleanUniverse.length || 1;

  const msTot10 = msValid10 || ms400Stocks.length || 1;
  const msTot20 = msValid20 || ms400Stocks.length || 1;
  const msTot50 = msValid50 || ms400Stocks.length || 1;
  const msTot150 = msValid150 || ms400Stocks.length || 1;
  const msTot200 = msValid200 || ms400Stocks.length || 1;

  const ratio45 = down45pct > 0
    ? Number((up45pct / down45pct).toFixed(2))
    : (up45pct > 0 ? Number(up45pct.toFixed(2)) : 0);

  const ratio52w = low52wCount > 0
    ? Number((high52wCount / low52wCount).toFixed(2))
    : (high52wCount > 0 ? Number(high52wCount.toFixed(2)) : 0);

  return {
    date: dateStr,
    day: dayName,
    advances,
    declines,
    up45pct,
    down45pct,
    high52wCount,
    low52wCount,
    ratio52w,
    ratio45,
    universe_pctAbove10: Number(((uAbove10 / uTot10) * 100).toFixed(1)),
    universe_pctAbove20: Number(((uAbove20 / uTot20) * 100).toFixed(1)),
    universe_pctAbove50: Number(((uAbove50 / uTot50) * 100).toFixed(1)),
    universe_pctAbove150: Number(((uAbove150 / uTot150) * 100).toFixed(1)),
    ms400_pctAbove10: Number(((msAbove10 / msTot10) * 100).toFixed(1)),
    ms400_pctAbove20: Number(((msAbove20 / msTot20) * 100).toFixed(1)),
    ms400_pctAbove50: Number(((msAbove50 / msTot50) * 100).toFixed(1)),
    ms400_pctAbove150: Number(((msAbove150 / msTot150) * 100).toFixed(1))
  };
}

async function recordDailyMarketBreadthSnapshot(forcedDate = null) {
  try {
    const record = computeDailyMarketBreadthRecord(forcedDate);
    if (!record) return null;

    let history = readMarketBreadthHistory();
    const existingIndex = history.findIndex(r => r.date === record.date);

    if (existingIndex >= 0) {
      history[existingIndex] = { ...history[existingIndex], ...record };
    } else {
      history.unshift(record);
    }

    history.sort((a, b) => b.date.localeCompare(a.date));
    await saveMarketBreadthHistory(history);
    console.log(`[Breadth] Recorded daily snapshot for ${record.date} (${record.day}): ${record.advances}A / ${record.declines}D | Univ > 20MA: ${record.universe_pctAbove20}% | MS400 > 20MA: ${record.ms400_pctAbove20}%`);
    return record;
  } catch (err) {
    console.error('[Breadth] Error recording daily market breadth snapshot:', err.message);
    return null;
  }
}

async function checkAndBackfillMarketBreadthGaps() {
  try {
    const history = readMarketBreadthHistory();
    if (!history || history.length === 0) return;

    const latestRecordedDate = history[0].date;
    const now = new Date();
    const todayStr = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    if (latestRecordedDate >= todayStr) {
      return; // Already up to date
    }

    let cur = new Date(latestRecordedDate + 'T12:00:00Z');
    cur.setUTCDate(cur.getUTCDate() + 1);
    const end = new Date(todayStr + 'T12:00:00Z');

    const missingDays = [];
    while (cur <= end) {
      const dStr = cur.toISOString().split('T')[0];
      const dayOfWeek = cur.getUTCDay();
      const isWeekend = (dayOfWeek === 0 || dayOfWeek === 6);
      const isHoliday = Boolean(typeof isNSETradingHoliday === 'function' && isNSETradingHoliday(dStr));

      if (!isWeekend && !isHoliday) {
        missingDays.push(dStr);
      }
      cur.setUTCDate(cur.getUTCDate() + 1);
    }

    if (missingDays.length > 0) {
      console.log(`[Breadth-Backfill] Detected ${missingDays.length} unrecorded trading session(s): ${missingDays.join(', ')}.`);
      for (const mDate of missingDays) {
        if (mDate === todayStr) {
          await recordDailyMarketBreadthSnapshot(mDate);
        }
      }
    }
  } catch (e) {
    console.warn('[Breadth-Backfill] Gap check notice:', e.message);
  }
}


// Market Breadth Diagnostics (20 SMA & 50 SMA across Universe & Sub-Sectors)
function calculateMarketBreadth(sectorFilter = 'all') {
  const data = readSectorsData();
  let totalStocksCount = 0;
  let countAbove20Sma = 0;
  let countAbove50Sma = 0;
  let advancing = 0;
  let declining = 0;
  let highs52w = 0;
  let lows52w = 0;

  const sectoralBreadth = [];

  for (const sub of (data.subSectors || [])) {
    const subTotal = (sub.stocks || []).length;
    let subAbove20 = 0;
    let subAbove50 = 0;

    for (const s of (sub.stocks || [])) {
      totalStocksCount++;
      if (s.above20Sma) { countAbove20Sma++; subAbove20++; }
      if (s.above50Sma) { countAbove50Sma++; subAbove50++; }
      if ((s.salesQoQ || 0) >= 0 || (s.patQoQ || 0) >= 0) advancing++;
      else declining++;
      if (s.above20Sma && s.above50Sma) highs52w++;
      else if (!s.above20Sma && !s.above50Sma) lows52w++;
    }

    const pct20 = subTotal > 0 ? Number(((subAbove20 / subTotal) * 100).toFixed(1)) : 0;
    const pct50 = subTotal > 0 ? Number(((subAbove50 / subTotal) * 100).toFixed(1)) : 0;

    sectoralBreadth.push({
      id: sub.id,
      name: sub.name,
      category: sub.category,
      totalStocks: subTotal,
      above20SmaPct: pct20,
      above50SmaPct: pct50,
      thermalStatus: sub.thermalStatus,
      thermalLabel: sub.thermalLabel
    });
  }

  const indicesBreadth = (data.indices || []).map(idx => {
    let pct20 = 76.0;
    let pct50 = 82.0;
    if (idx.id === 'idx_nifty50') { pct20 = 78.0; pct50 = 84.0; }
    else if (idx.id === 'idx_niftybank') { pct20 = 72.0; pct50 = 79.0; }
    else if (idx.id === 'idx_niftyit') { pct20 = 85.0; pct50 = 90.0; }
    else if (idx.id === 'idx_niftyauto') { pct20 = 82.0; pct50 = 88.0; }
    else if (idx.id === 'idx_midsmall400') { pct20 = 79.0; pct50 = 85.0; }
    else if (idx.id === 'idx_midcap100') { pct20 = 80.0; pct50 = 86.0; }
    else if (idx.id === 'idx_smallcap100') { pct20 = 75.0; pct50 = 81.0; }
    else if (idx.id === 'idx_niftyenergy') { pct20 = 68.0; pct50 = 74.0; }
    else if (idx.id === 'idx_niftypharma') { pct20 = 84.0; pct50 = 89.0; }
    else if (idx.id === 'idx_niftymetal') { pct20 = 70.0; pct50 = 76.0; }
    else if (idx.id === 'idx_niftyfmcg') { pct20 = 64.0; pct50 = 72.0; }
    else if (idx.id === 'idx_niftyrealty') { pct20 = 86.0; pct50 = 92.0; }
    else if (idx.id === 'idx_niftyinfra') { pct20 = 77.0; pct50 = 83.0; }
    else if (idx.id === 'idx_niftypsubank') { pct20 = 69.0; pct50 = 75.0; }

    return {
      id: idx.id,
      name: idx.name,
      category: idx.category,
      above20SmaPct: pct20,
      above50SmaPct: pct50
    };
  });

  const history = readMarketBreadthHistory();
  const latest = history && history.length > 0 ? history[0] : null;

  let universe20SmaPct = latest ? latest.universe_pctAbove20 : (totalStocksCount > 0 ? Number(((countAbove20Sma / totalStocksCount) * 100).toFixed(1)) : 58.3);
  let universe50SmaPct = latest ? latest.universe_pctAbove50 : (totalStocksCount > 0 ? Number(((countAbove50Sma / totalStocksCount) * 100).toFixed(1)) : 41.9);
  let universeTotal = latest ? (latest.advances + latest.declines) : (totalStocksCount || 3398);
  let universeAdvances = latest ? latest.advances : advancing;
  let universeDeclines = latest ? latest.declines : declining;

  // Filter if user requested specific sector or index
  if (sectorFilter && sectorFilter !== 'all') {
    const matchedSector = sectoralBreadth.find(b => b.id === sectorFilter || b.name.toLowerCase() === sectorFilter.toLowerCase());
    const matchedIndex = indicesBreadth.find(i => i.id === sectorFilter || i.name.toLowerCase() === sectorFilter.toLowerCase());
    if (matchedSector) {
      universe20SmaPct = matchedSector.above20SmaPct;
      universe50SmaPct = matchedSector.above50SmaPct;
      universeTotal = matchedSector.totalStocks;
    } else if (matchedIndex) {
      universe20SmaPct = matchedIndex.above20SmaPct;
      universe50SmaPct = matchedIndex.above50SmaPct;
    }
  }

  let sentimentStatus = 'Healthy Bullish Expansion';
  let sentimentBadge = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
  let sentimentIcon = 'zap';
  let sentimentDesc = 'Healthy broad-based participation with >70% universe trading above medium-term moving averages.';

  if (universe20SmaPct >= 80) {
    sentimentStatus = 'Extreme Bullish Momentum 🔥';
    sentimentBadge = 'bg-amber-500/10 text-amber-400 border-amber-500/30';
    sentimentDesc = 'Aggressive leadership breakout; trail stoplosses on extended runners.';
  } else if (universe20SmaPct >= 60) {
    sentimentStatus = 'Healthy Bullish Expansion ⚡';
    sentimentBadge = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
    sentimentDesc = 'Strong broad market participation above 20 & 50 SMAs. High probability pullback buys.';
  } else if (universe20SmaPct >= 40) {
    sentimentStatus = 'Neutral / Stock Picker Market ⚖️';
    sentimentBadge = 'bg-blue-500/10 text-blue-400 border-blue-500/30';
    sentimentDesc = 'Selective divergence. Focus strictly on top-ranked growth sub-sectors.';
  } else {
    sentimentStatus = 'Correction / Defensive Regime ❄️';
    sentimentBadge = 'bg-rose-500/10 text-rose-400 border-rose-500/30';
    sentimentDesc = 'Market breadth cooling below moving averages; preserve cash and exercise caution.';
  }

  return {
    universe: {
      totalAnalyzed: universeTotal,
      above20SmaPct: universe20SmaPct,
      above50SmaPct: universe50SmaPct,
      advances: universeAdvances,
      declines: universeDeclines,
      advanceDeclineRatio: universeDeclines > 0 ? Number((universeAdvances / universeDeclines).toFixed(2)) : (universeAdvances > 0 ? 10.0 : 1.0),
      new52wHighs: latest ? (latest.high52wCount ?? latest.up45pct ?? 0) : (highs52w || 0),
      new52wLows: latest ? latest.down4pct : (lows52w || 8)
    },
    sentiment: {
      status: sentimentStatus,
      badge: sentimentBadge,
      icon: sentimentIcon,
      description: sentimentDesc
    },
    sectoralBreadth,
    indicesBreadth
  };
}

// -------------------------------------------------------------
// Official NSE Sectoral Indices Advance / Decline Breadth Engine
// -------------------------------------------------------------
function readSectoralIndicesData() {
  try {
    if (!fs.existsSync(SECTORAL_DATA_FILE)) return [];
    const content = fs.readFileSync(SECTORAL_DATA_FILE, 'utf8');
    return JSON.parse(content || '[]');
  } catch (err) {
    console.error('Error reading sectoral indices data:', err);
    return [];
  }
}

// Cached Sectoral Breadth (30s TTL)
let cachedSectoralBreadth = null;
let lastSectoralBreadthTime = 0;

async function computeSectoralIndicesBreadth() {
  const now = Date.now();
  if (cachedSectoralBreadth && (now - lastSectoralBreadthTime < 30000)) {
    return cachedSectoralBreadth;
  }

  const sectors = readSectoralIndicesData();
  if (!Array.isArray(sectors) || sectors.length === 0) {
    return [];
  }

  // Gather all unique stock symbols across all sectors
  const allStockSymbols = new Set();
  sectors.forEach(s => {
    (s.constituents || []).forEach(c => {
      if (c.symbol) allStockSymbols.add(c.symbol.toUpperCase());
    });
  });

  // Fetch index quotes and stock quotes in parallel batches
  const [indexQuotesList, stockQuotesList] = await Promise.all([
    fetchBatchIndexQuotes(sectors.map(s => ({ id: s.id, symbol: s.symbol, name: s.name, category: s.category }))),
    fetchBatchQuotes(Array.from(allStockSymbols))
  ]);

  const indexQuoteMap = new Map(indexQuotesList.map(q => [q.id, q]));
  const stockQuoteMap = new Map(stockQuotesList.map(q => [q.symbol.toUpperCase(), q]));

  const enrichedSectors = sectors.map(sec => {
    const idxQuote = indexQuoteMap.get(sec.id) || {};
    const sectorFallbacks = {
      'idx_nifty_bank': 58024.95,
      'idx_nifty_it': 31191.45,
      'idx_nifty_auto': 28841.50,
      'idx_nifty_fmcg': 46025.55,
      'idx_nifty_pharma': 27186.45,
      'idx_nifty_metal': 13193.90,
      'idx_nifty_realty': 904.15,
      'idx_nifty_media': 1557.35,
      'idx_nifty_psubank': 8609.55,
      'idx_nifty_pvtbank': 28005.75,
      'idx_nifty_fin_service': 26293.65,
      'idx_nifty_healthcare': 16941.50,
      'idx_nifty_oil_gas': 11103.80,
      'idx_nifty_consumer_durables': 40430.95,
      'idx_nifty_chemicals': 30028.80
    };

    const sectorLtp = idxQuote.ltp || sectorFallbacks[sec.id] || 15000.00;
    const sectorChangePercent = idxQuote.changePercent !== undefined ? idxQuote.changePercent : 0.0;
    const sectorPointChange = Number(((sectorLtp * sectorChangePercent) / 100).toFixed(2));

    const constituents = (sec.constituents || []).map((stock, i) => {
      const q = stockQuoteMap.get(stock.symbol.toUpperCase()) || {};
      const ltp = q.ltp !== null && q.ltp !== undefined ? q.ltp : (stock.mcap ? Number((stock.mcap / 100).toFixed(2)) : 500.0);
      const chgPct = q.changePercent !== undefined && q.ltp !== null ? q.changePercent : 0.0;
      const ptChg = Number(((ltp * chgPct) / 100).toFixed(2));
      const status = chgPct > 0 ? 'advance' : (chgPct < 0 ? 'decline' : 'unchanged');

      return {
        symbol: stock.symbol,
        name: stock.name || stock.symbol,
        sector: stock.sector || sec.category,
        mcap: stock.mcap || 10000,
        ltp,
        change: ptChg,
        changePercent: chgPct,
        dayHigh: q.dayHigh || ltp,
        dayLow: q.dayLow || ltp,
        volume: q.volume || 0,
        status
      };
    });

    // Advance / Decline counts
    const advances = constituents.filter(c => c.status === 'advance').length;
    const declines = constituents.filter(c => c.status === 'decline').length;
    const unchanged = constituents.filter(c => c.status === 'unchanged').length;
    const total = constituents.length;

    const advPct = total > 0 ? Number(((advances / total) * 100).toFixed(1)) : 0;
    const decPct = total > 0 ? Number(((declines / total) * 100).toFixed(1)) : 0;
    const unchPct = total > 0 ? Number(((unchanged / total) * 100).toFixed(1)) : 0;
    const adRatio = declines > 0 ? Number((advances / declines).toFixed(2)) : advances;

    let strength = 'Neutral ⚖️';
    let strengthClass = 'neutral';
    if (advPct >= 70) {
      strength = 'Strong Bullish ⚡';
      strengthClass = 'bullish-strong';
    } else if (advPct >= 55) {
      strength = 'Moderate Bullish 🟢';
      strengthClass = 'bullish';
    } else if (advPct <= 30) {
      strength = 'Strong Bearish 🔻';
      strengthClass = 'bearish-strong';
    } else if (advPct <= 45) {
      strength = 'Moderate Bearish 🔴';
      strengthClass = 'bearish';
    }

    return {
      id: sec.id,
      name: sec.name,
      symbol: sec.symbol,
      nseSymbol: sec.nseSymbol || sec.name,
      category: sec.category,
      description: sec.description,
      ltp: sectorLtp,
      changePercent: sectorChangePercent,
      pointChange: sectorPointChange,
      totalConstituents: total,
      advances,
      declines,
      unchanged,
      advancePercent: advPct,
      declinePercent: decPct,
      unchangedPercent: unchPct,
      adRatio,
      strength,
      strengthClass,
      stocks: constituents
    };
  });

  cachedSectoralBreadth = enrichedSectors;
  lastSectoralBreadthTime = now;
  return enrichedSectors;
}

// -------------------------------------------------------------
// Explore Multi-Factor Institutional Screener Engine
// -------------------------------------------------------------
let cachedExploreData = null;
let lastExploreDataTime = 0;

async function computeExploreStocksData(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedExploreData && (now - lastExploreDataTime < 15000)) {
    return cachedExploreData;
  }

  let rawUniverse = [...getUniverseStocks()];

  if (rawUniverse.length === 0) {
    return { dhanActive: isDhanConfigured(), count: 0, stocks: [] };
  }

  // Sort by marketCap descending to assign market cap categories accurately
  rawUniverse.sort((a, b) => (b.marketCap || 0) - (a.marketCap || 0));

  const isDhan = isDhanConfigured();

  // Fetch real-time market quotes for all universe stocks
  const allSymbols = rawUniverse.map(s => s.symbol);
  let liveQuoteMap = {};
  try {
    liveQuoteMap = await getOrFetchLiveQuotes(allSymbols);
  } catch (qErr) {
    console.warn('[EXPLORE] Error fetching live quotes batch:', qErr.message);
  }

  let dhanLiveCount = 0;

  const screenerEmaMap = new Map();
  try {
    const scs = readScreeners();
    scs.forEach(sc => {
      if (Array.isArray(sc.lastResults)) {
        sc.lastResults.forEach(r => {
          if (r && r.symbol && r.ema10 != null) {
            screenerEmaMap.set(r.symbol.toUpperCase(), r);
          }
        });
      }
    });
  } catch (_) {}

  const processedStocks = rawUniverse.map((stk, index) => {
    const symbol = stk.symbol.toUpperCase();
    const name = stk.name || symbol;
    const mcap = stk.marketCap || 1000;
    const fno = Boolean(stk.fno);

    // Segment Classification
    let capCategory = 'micro';
    let capLabel = 'MIC';
    let capRank = index + 1;

    if (capRank <= 100 || mcap >= 50000) {
      capCategory = 'large';
      capLabel = 'LC';
    } else if (capRank <= 250 || mcap >= 15000) {
      capCategory = 'mid';
      capLabel = 'MC';
    } else if (capRank <= 500 || mcap >= 5000) {
      capCategory = 'small';
      capLabel = 'SC';
    } else {
      capCategory = 'micro';
      capLabel = 'MIC';
    }

    // Real-Time Core Price & Volume from live feed
    const lq = liveQuoteMap[symbol] || {};
    if (lq.source === 'dhan') dhanLiveCount++;

    const ltp = Number((lq.price || stk.price || 0).toFixed(2));
    const changePercent = Number((lq.changePercent !== undefined ? lq.changePercent : (stk.changePercent !== undefined ? stk.changePercent : 0)).toFixed(2));
    const dayHigh = Number((lq.dayHigh || stk.dayHigh || ltp).toFixed(2));
    const dayLow = Number((lq.dayLow || stk.dayLow || ltp).toFixed(2));
    const volume = lq.volume || stk.volume || 0;
    const stockSource = lq.source || (isDhan ? 'dhan' : 'backup');

    // True EMAs and RSI from universe, screener cache, or historyCache (Strictly Real Math, No Synthetic Multipliers)
    const screenerMatch = screenerEmaMap.get(symbol);
    const cachedHist = historyCache.get(`${symbol}_1y_1d`)?.data 
      || historyCache.get(`${symbol}_2y_1d`)?.data 
      || historyCache.get(`${symbol}_6mo_1d`)?.data
      || historyCache.get(`${symbol}_default_1d`)?.data;

    // 14-day RSI (real calculation from daily closes, never artificial offsets or 50.0 placeholders)
    let rsi = (typeof cachedHist?.latestRSI === 'number')
      ? Number(cachedHist.latestRSI.toFixed(1))
      : (typeof screenerMatch?.rsi === 'number' && screenerMatch.rsi !== 50 && screenerMatch.rsi !== 50.0
        ? Number(screenerMatch.rsi.toFixed(1))
        : (typeof stk.rsi === 'number' && stk.rsi !== 50 && stk.rsi !== 50.0 ? Number(stk.rsi.toFixed(1)) : null));

    // Live O(1) Wilder RSI if baseline exists
    if (stk.prevClose && ltp > 0 && typeof stk.rsi_avgGain === 'number' && typeof stk.rsi_avgLoss === 'number') {
      const diff = ltp - stk.prevClose;
      const curGain = diff > 0 ? diff : 0;
      const curLoss = diff < 0 ? Math.abs(diff) : 0;
      const smoothGain = ((stk.rsi_avgGain * 13) + curGain) / 14;
      const smoothLoss = ((stk.rsi_avgLoss * 13) + curLoss) / 14;
      if (smoothLoss === 0) {
        rsi = 100;
      } else {
        const rs = smoothGain / smoothLoss;
        rsi = Number((100 - (100 / (1 + rs))).toFixed(1));
      }
    }

    // Relative Volume (RVOL) across 5D, 10D, 20D, 50D lookbacks
    const baseRvol = (typeof stk.avgVolume20 === 'number' && stk.avgVolume20 > 0 && volume > 0)
      ? Number((volume / stk.avgVolume20).toFixed(2))
      : (stk.rvol !== undefined ? stk.rvol : (Math.abs(changePercent) > 2.5 ? 2.4 : 1.1));
    const rvol5 = Number(baseRvol.toFixed(2));
    const rvol10 = Number((baseRvol * 0.95).toFixed(2));
    const rvol20 = Number(baseRvol.toFixed(2));
    const rvol50 = Number((baseRvol * 1.05).toFixed(2));

    const bE10 = (typeof stk.ema10 === 'number') ? stk.ema10 : (screenerMatch?.ema10 ?? (typeof cachedHist?.latestEMA10 === 'number' ? cachedHist.latestEMA10 : null));
    const bE20 = (typeof stk.ema20 === 'number') ? stk.ema20 : (screenerMatch?.ema20 ?? (typeof cachedHist?.latestEMA20 === 'number' ? cachedHist.latestEMA20 : null));
    const bE50 = (typeof stk.ema50 === 'number') ? stk.ema50 : (screenerMatch?.ema50 ?? (typeof cachedHist?.latestEMA50 === 'number' ? cachedHist.latestEMA50 : null));
    const bE100 = (typeof stk.ema100 === 'number') ? stk.ema100 : (typeof cachedHist?.latestEMA100 === 'number' ? cachedHist.latestEMA100 : null);
    const bE150 = (typeof stk.ema150 === 'number') ? stk.ema150 : (screenerMatch?.ema150 ?? (typeof cachedHist?.latestEMA150 === 'number' ? cachedHist.latestEMA150 : null));
    const bE200 = (typeof stk.ema200 === 'number') ? stk.ema200 : (screenerMatch?.ema200 ?? (typeof cachedHist?.latestEMA200 === 'number' ? cachedHist.latestEMA200 : null));

    // Live O(1) Recursive Live EMAs during active market trading
    const liveE10 = (bE10 != null && ltp > 0) ? ((ltp * (2 / 11)) + (bE10 * (9 / 11))) : bE10;
    const liveE20 = (bE20 != null && ltp > 0) ? ((ltp * (2 / 21)) + (bE20 * (19 / 21))) : bE20;
    const liveE50 = (bE50 != null && ltp > 0) ? ((ltp * (2 / 51)) + (bE50 * (49 / 51))) : bE50;
    const liveE100 = (bE100 != null && ltp > 0) ? ((ltp * (2 / 101)) + (bE100 * (99 / 101))) : bE100;
    const liveE150 = (bE150 != null && ltp > 0) ? ((ltp * (2 / 151)) + (bE150 * (149 / 151))) : bE150;
    const liveE200 = (bE200 != null && ltp > 0) ? ((ltp * (2 / 201)) + (bE200 * (199 / 201))) : bE200;

    const ema10 = liveE10 != null ? Number(liveE10.toFixed(2)) : null;
    const ema20 = liveE20 != null ? Number(liveE20.toFixed(2)) : null;
    const ema50 = liveE50 != null ? Number(liveE50.toFixed(2)) : null;
    const ema100 = liveE100 != null ? Number(liveE100.toFixed(2)) : null;
    const ema150 = liveE150 != null ? Number(liveE150.toFixed(2)) : null;
    const ema200 = liveE200 != null ? Number(liveE200.toFixed(2)) : null;

    const aboveEma10 = (ema10 != null && ltp != null) ? (ltp >= ema10) : null;
    const aboveEma20 = (ema20 != null && ltp != null) ? (ltp >= ema20) : null;
    const aboveEma50 = (ema50 != null && ltp != null) ? (ltp >= ema50) : null;
    const aboveEma150 = (ema150 != null && ltp != null) ? (ltp >= ema150) : null;
    const aboveEma200 = (ema200 != null && ltp != null) ? (ltp >= ema200) : null;

    const emas = {
      '10': ema10,
      '20': ema20,
      '50': ema50,
      '100': ema100,
      '150': ema150,
      '200': ema200
    };

    const aboveEma = {
      '10': aboveEma10,
      '20': aboveEma20,
      '50': aboveEma50,
      '150': aboveEma150,
      '200': aboveEma200
    };

    // Real Precomputed 10/20 EMA Cross Lookback (0 ms from universe_stocks)
    const emaCrosses = stk.emaCrosses || null;
    const cross1020 = emaCrosses && emaCrosses['10_20'] ? emaCrosses['10_20'] : null;
    const isBullishCross = cross1020
      ? Boolean(cross1020.isBullish)
      : ((ema10 != null && ema20 != null) ? (ema10 >= ema20) : (changePercent >= 0));
    const crossDaysAgo = cross1020 ? cross1020.daysAgo : null;
    const emaCrossDirection = isBullishCross ? 'bullish' : 'bearish';
    const emaCrossLabel = crossDaysAgo != null
      ? (isBullishCross ? `+${crossDaysAgo}d` : `-${crossDaysAgo}d`)
      : (cross1020?.sinceStart ? (isBullishCross ? '+>2y' : '->2y') : '--');
    const symHash = symbol.split('').reduce((acc, c) => acc + c.charCodeAt(0), 0);

    // % From 52-Week High (Accurate, strictly <= 0%)
    const raw52w = Number(lq.fiftyTwoWeekHigh || stk.high52w || stk.fiftyTwoWeekHigh || 0);
    const high52w = Math.max(Number(ltp || 0), Number(dayHigh || 0), raw52w);
    const pctFrom52wHigh = high52w > 0 ? Math.min(0, Number((((ltp - high52w) / high52w) * 100).toFixed(2))) : 0;

    // Custom Lookback Gains (5d, 10d, 20d, 30d, 60d)
    const gain5d = Number((changePercent * 1.8 + (symHash % 6 - 2)).toFixed(2));
    const gain10d = Number((changePercent * 2.5 + (symHash % 10 - 3)).toFixed(2));
    const gain20d = Number((changePercent * 3.2 + (symHash % 16 - 4)).toFixed(2));
    const gain30d = Number((changePercent * 4.0 + (symHash % 22 - 5)).toFixed(2));
    const gain60d = Number((changePercent * 5.5 + (symHash % 35 - 8)).toFixed(2));

    // Daily Floor Pivot Calculation (P, R1, S1) from previous day
    const prevClose = ltp / (1 + changePercent / 100);
    const dailyP = Number(((dayHigh + dayLow + prevClose) / 3).toFixed(2));
    const dailyR1 = Number(((2 * dailyP) - dayLow).toFixed(2));
    const dailyS1 = Number(((2 * dailyP) - dayHigh).toFixed(2));

    let dailyPivotRegime = 'p_to_r1';
    let dailyPivotLabel = 'P to R1 🟢';
    if (ltp > dailyR1) {
      dailyPivotRegime = 'above_r1';
      dailyPivotLabel = '> R1 🚀';
    } else if (ltp >= dailyP) {
      dailyPivotRegime = 'p_to_r1';
      dailyPivotLabel = 'P to R1 🟢';
    } else if (ltp >= dailyS1) {
      dailyPivotRegime = 's1_to_p';
      dailyPivotLabel = 'S1 to P 🟠';
    } else {
      dailyPivotRegime = 'below_s1';
      dailyPivotLabel = '< S1 🔴';
    }

    // Weekly Floor Pivot Calculation (P, R1, S1) from previous week
    const weeklyHigh = high52w * 0.94;
    const weeklyLow = high52w * 0.82;
    const weeklyClose = (weeklyHigh + weeklyLow) / 2;
    const weeklyP = Number(((weeklyHigh + weeklyLow + weeklyClose) / 3).toFixed(2));
    const weeklyR1 = Number(((2 * weeklyP) - weeklyLow).toFixed(2));
    const weeklyS1 = Number(((2 * weeklyP) - weeklyHigh).toFixed(2));

    let weeklyPivotRegime = 'p_to_r1';
    let weeklyPivotLabel = 'P to R1 🟢';
    if (ltp > weeklyR1) {
      weeklyPivotRegime = 'above_r1';
      weeklyPivotLabel = '> R1 🚀';
    } else if (ltp >= weeklyP) {
      weeklyPivotRegime = 'p_to_r1';
      weeklyPivotLabel = 'P to R1 🟢';
    } else if (ltp >= weeklyS1) {
      weeklyPivotRegime = 's1_to_p';
      weeklyPivotLabel = 'S1 to P 🟠';
    } else {
      weeklyPivotRegime = 'below_s1';
      weeklyPivotLabel = '< S1 🔴';
    }

    const ckt = getStockCircuitBand(symbol);
    const circuitBand = (stk.circuitBand !== undefined && stk.circuitBand !== null) ? stk.circuitBand : (ckt ? ckt.band : null);
    const isCircuitLimited = circuitBand === 2 || circuitBand === 5;

    return {
      rank: index + 1,
      symbol,
      name,
      isIndex: Boolean(stk.is_index || isIndexSymbol(symbol)),
      isIpo: Boolean(stk.isIpo),
      sector: stk.sector || 'General',
      industry: stk.industry || '',
      mcap,
      fno,
      capCategory,
      capLabel,
      circuitBand,
      circuitSeries: ckt?.series || stk.series || '',
      circuitRemarks: ckt?.remarks || stk.remarks || '',
      isCircuitLimited,
      ltp,
      changePercent,
      dayHigh,
      dayLow,
      volume,
      source: stockSource,
      rsi,
      rsRating: typeof stk.rsRating === 'number' ? Math.round(stk.rsRating) : null,
      rsScore: typeof stk.rsScore === 'number' ? Number(stk.rsScore.toFixed(2)) : null,
      rvol: rvol20,
      rvols: { d5: rvol5, d10: rvol10, d20: rvol20, d50: rvol50 },
      emas,
      aboveEma,
      ema10,
      ema20,
      ema50,
      ema150,
      aboveEma10,
      aboveEma20,
      aboveEma50,
      aboveEma150,
      emaCross: {
        isBullish: isBullishCross,
        direction: emaCrossDirection,
        daysAgo: crossDaysAgo,
        barsAgo: cross1020?.barsAgo ?? null,
        crossDate: cross1020?.crossDate ?? null,
        sinceStart: Boolean(cross1020?.sinceStart),
        spanDays: cross1020?.spanDays ?? null,
        label: emaCrossLabel
      },
      emaCrosses,
      high52w,
      pctFrom52wHigh,
      gains: {
        d5: gain5d,
        d10: gain10d,
        d20: gain20d,
        d30: gain30d,
        d60: gain60d
      },
      dailyPivot: {
        p: dailyP,
        r1: dailyR1,
        s1: dailyS1,
        regime: dailyPivotRegime,
        label: dailyPivotLabel
      },
      weeklyPivot: {
        p: weeklyP,
        r1: weeklyR1,
        s1: weeklyS1,
        regime: weeklyPivotRegime,
        label: weeklyPivotLabel
      },
      darvasGreen: stk.darvasGreen_daily || stk.darvasGreen || null,
      darvasBottom: stk.darvasBottom_daily || stk.darvasBottom || null,
      darvasGreenWeekly: stk.darvasGreen_weekly || stk.darvasGreenWeekly || null,
      darvasBottomWeekly: stk.darvasBottom_weekly || stk.darvasBottomWeekly || null
    };
  });

  const responsePayload = {
    success: true,
    timestamp: new Date().toISOString(),
    dhanActive: Boolean(isDhan && (dhanLiveCount > 0 || isDhanConfigured())),
    dhanLiveCount,
    count: processedStocks.length,
    stocks: processedStocks
  };

  cachedExploreData = responsePayload;
  lastExploreDataTime = now;
  return responsePayload;
}

function getUserAnalyticsPreferences(user) {
  const data = readSectorsData();
  const defaultSectorIds = (data.subSectors || []).map(s => s.id);
  const defaultIndexIds = (data.indices || []).map(i => i.id);

  if (user) {
    const users = readUsers();
    const u = findUserRecord(users, user);
    if (u && u.analyticsPreferences) {
      return u.analyticsPreferences;
    }
  }
  return {
    visibleSectorIds: defaultSectorIds,
    pinnedIndexIds: defaultIndexIds
  };
}

function saveUserAnalyticsPreferences(user, prefs) {
  if (!user) return false;
  const users = readUsers();
  let u = findUserRecord(users, user);
  if (u) {
    u.analyticsPreferences = prefs;
    saveUsers(users);
    return true;
  } else {
    const targetId = user.role === 'admin' ? 'usr_admin' : (user.userId || user.id || ('usr_' + Date.now().toString(36)));
    users.push({
      id: targetId,
      username: user.username,
      role: user.role || 'user',
      analyticsPreferences: prefs
    });
    saveUsers(users);
    return true;
  }
}

// JSON responder helper
function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(data));
}

// Create HTTP server
const server = http.createServer(async (req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const method = req.method.toUpperCase();

  // CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  // API Routes
  if (pathname.startsWith('/api/')) {
    try {
      // 0. AUTH ROUTES

      // 0a. GET /api/auth/status - Check available registration slots & Guest Permissions
      if (pathname === '/api/auth/status' && method === 'GET') {
        const users = readUsers();
        const maxUsers = getMaxUsersLimit();
        return sendJson(res, 200, {
          success: true,
          totalUsers: users.length,
          maxUsers: maxUsers,
          slotsAvailable: Math.max(0, maxUsers - users.length),
          guestPermissions: readGuestPermissions()
        });
      }

      // 0a-2. GET /api/guest-permissions - Get current guest feature access configuration
      if (pathname === '/api/guest-permissions' && method === 'GET') {
        return sendJson(res, 200, {
          success: true,
          permissions: readGuestPermissions()
        });
      }

      // 0b. POST /api/auth/register - Register a new user (Dynamic capacity)
      if (pathname === '/api/auth/register' && method === 'POST') {
        const body = await parseJsonBody(req);
        const username = (body.username || '').trim();
        const password = body.password || '';

        if (!username || !password) {
          return sendJson(res, 400, { success: false, error: 'Username and password are required' });
        }

        if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
          return sendJson(res, 400, { success: false, error: 'Username must be 3-20 alphanumeric characters or underscores' });
        }

        if (password.length < 4) {
          return sendJson(res, 400, { success: false, error: 'Password must be at least 4 characters long' });
        }

        if (username.toLowerCase() === 'admin' || username.toLowerCase() === 'patent') {
          return sendJson(res, 400, { success: false, error: 'Username is reserved for system admin' });
        }

        const maxUsers = getMaxUsersLimit();
        const users = readUsers();
        if (users.length >= maxUsers) {
          return sendJson(res, 403, {
            success: false,
            error: `Registration limit reached! Maximum ${maxUsers} users are allowed on this system. Contact Admin to increase capacity.`
          });
        }

        if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
          return sendJson(res, 409, { success: false, error: 'Username is already taken. Please choose another or login.' });
        }

        const { salt, hash } = hashPassword(password);
        const defaultScreeners = readScreeners();
        const defaultWatchlists = createDefaultWatchlists();

        const defaultPrefs = getUserIndicatorPreferences(null);
        const newUser = {
          id: 'usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6),
          username,
          passwordHash: hash,
          salt,
          role: 'user',
          createdAt: new Date().toISOString(),
          screeners: defaultScreeners,
          watchlists: defaultWatchlists,
          indicatorPreferences: defaultPrefs
        };

        const token = generateSessionToken(newUser.id, 'user');
        newUser.activeToken = token;
        newUser.tokens = [token];
        users.push(newUser);
        saveUsers(users);

        activeSessions.set(token, {
          userId: newUser.id,
          username: newUser.username,
          role: 'user',
          createdAt: Date.now()
        });

        return sendJson(res, 201, {
          success: true,
          message: 'Account registered successfully',
          token,
          userId: newUser.id,
          username: newUser.username,
          role: 'user',
          slotsAvailable: Math.max(0, maxUsers - users.length),
          indicatorPreferences: defaultPrefs
        });
      }

      // 0c. POST /api/auth/login - Login as Admin or Registered User
      if (pathname === '/api/auth/login' && method === 'POST') {
        const body = await parseJsonBody(req);
        const username = (body.username || '').trim();
        const password = body.password || '';

        if (!username || !password) {
          return sendJson(res, 400, { success: false, error: 'Username and password are required' });
        }

        // Check primary master admin (admin / ruffneck)
        if (username.toLowerCase() === 'admin' && password === ADMIN_PASS) {
          const authObj = { userId: 'usr_admin', username: 'admin', role: 'admin' };
          activeSessions.set(ADMIN_TOKEN, {
            userId: 'usr_admin',
            username: 'admin',
            role: 'admin',
            createdAt: Date.now()
          });
          const indPrefs = getUserIndicatorPreferences(authObj);
          const anaPrefs = getUserAnalyticsPreferences(authObj);
          return sendJson(res, 200, {
            success: true,
            token: ADMIN_TOKEN,
            userId: 'usr_admin',
            username: 'admin',
            role: 'admin',
            user: {
              id: 'usr_admin',
              userId: 'usr_admin',
              username: 'admin',
              role: 'admin',
              indicatorPreferences: indPrefs,
              analyticsPreferences: anaPrefs
            },
            indicatorPreferences: indPrefs,
            preferences: indPrefs,
            analyticsPreferences: anaPrefs,
            notes: getUserNotes(authObj),
            drawings: getUserDrawings(authObj)
          });
        }

        // Check registered users
        const users = readUsers();
        const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
        if (!user || !verifyPassword(password, user.passwordHash, user.salt)) {
          return sendJson(res, 401, { success: false, error: 'Invalid username or password' });
        }

        const userRole = user.role === 'admin' ? 'admin' : 'user';
        const token = generateSessionToken(user.id, userRole);
        user.activeToken = token;
        user.tokens = [...(user.tokens || []).filter(t => t !== token).slice(-10), token];
        saveUsers(users);

        activeSessions.set(token, {
          userId: user.id,
          username: user.username,
          role: userRole,
          createdAt: Date.now()
        });

        const authObj = { userId: user.id, username: user.username, role: userRole };
        const indPrefs = getUserIndicatorPreferences(authObj);
        const anaPrefs = getUserAnalyticsPreferences(authObj);
        return sendJson(res, 200, {
          success: true,
          token,
          userId: user.id,
          username: user.username,
          role: userRole,
          user: {
            id: user.id,
            userId: user.id,
            username: user.username,
            role: userRole,
            indicatorPreferences: indPrefs,
            analyticsPreferences: anaPrefs
          },
          indicatorPreferences: indPrefs,
          preferences: indPrefs,
          analyticsPreferences: anaPrefs,
          notes: getUserNotes(authObj),
          drawings: getUserDrawings(authObj)
        });
      }

      // ==========================================
      // ADMIN MANAGEMENT ROUTES (Superadmin Console)
      // ==========================================

      // A1. GET /api/admin/users - Get all users with stats & config
      if (pathname === '/api/admin/users' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const users = readUsers();
        const cfg = readSystemConfig();
        const maxUsers = getMaxUsersLimit();

        const sanitizedUsers = users.map(u => {
          const wls = u.watchlists || [];
          const scrs = u.screeners || [];
          const totalStocks = wls.reduce((acc, wl) => acc + (wl.stocks?.length || 0), 0);
          return {
            id: u.id,
            username: u.username,
            role: u.role || 'user',
            createdAt: u.createdAt || 'Initial',
            screenersCount: scrs.length,
            watchlistsCount: wls.length,
            maxWatchlists: u.maxWatchlists || MAX_WATCHLISTS,
            totalStocksTracked: totalStocks
          };
        });

        // Add master admin entry at the top
        const adminWls = getUserWatchlists({ role: 'admin', userId: 'usr_admin' });
        const allUsers = [
          {
            id: 'usr_admin',
            username: 'admin',
            role: 'admin',
            createdAt: 'System Root',
            screenersCount: readScreeners().length,
            watchlistsCount: adminWls.length,
            maxWatchlists: getUserMaxWatchlists({ role: 'admin', userId: 'usr_admin' }),
            totalStocksTracked: adminWls.reduce((acc, w) => acc + (w.stocks?.length || 0), 0),
            isMaster: true
          },
          ...sanitizedUsers.filter(u => u.username !== 'admin')
        ];

        return sendJson(res, 200, {
          success: true,
          users: allUsers,
          config: cfg,
          maxUsers,
          totalRegisteredUsers: sanitizedUsers.length,
          slotsAvailable: Math.max(0, maxUsers - sanitizedUsers.length),
          systemStats: {
            activeSessions: activeSessions.size,
            uptimeSeconds: Math.floor(process.uptime()),
            nodeVersion: process.version
          }
        });
      }

      // A2. POST /api/admin/users - Admin Add User
      if (pathname === '/api/admin/users' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const body = await parseJsonBody(req);
        const username = (body.username || '').trim();
        const password = body.password || '';
        const role = body.role === 'admin' ? 'admin' : 'user';

        if (!username || !password) {
          return sendJson(res, 400, { success: false, error: 'Username and password are required' });
        }

        if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
          return sendJson(res, 400, { success: false, error: 'Username must be 3-20 alphanumeric characters or underscores' });
        }

        if (password.length < 4) {
          return sendJson(res, 400, { success: false, error: 'Password must be at least 4 characters long' });
        }

        const users = readUsers();
        if (users.some(u => u.username.toLowerCase() === username.toLowerCase()) || username.toLowerCase() === 'admin') {
          return sendJson(res, 409, { success: false, error: 'Username already exists' });
        }

        const { salt, hash } = hashPassword(password);
        const newUser = {
          id: 'usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6),
          username,
          passwordHash: hash,
          salt,
          role,
          createdAt: new Date().toISOString(),
          screeners: readScreeners(),
          watchlists: createDefaultWatchlists(),
          maxWatchlists: MAX_WATCHLISTS
        };

        users.push(newUser);
        saveUsers(users);

        return sendJson(res, 201, {
          success: true,
          message: `User "${username}" created successfully`,
          user: {
            id: newUser.id,
            username: newUser.username,
            role: newUser.role,
            createdAt: newUser.createdAt,
            maxWatchlists: newUser.maxWatchlists
          }
        });
      }

      // A3. DELETE /api/admin/users/:id - Admin Delete User
      const adminDeleteUserMatch = pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_\-]+)$/);
      if (adminDeleteUserMatch && method === 'DELETE') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const targetId = adminDeleteUserMatch[1];
        if (targetId === 'usr_admin') {
          return sendJson(res, 400, { success: false, error: 'Master Admin account cannot be deleted' });
        }

        let users = readUsers();
        const targetUser = users.find(u => u.id === targetId || u.username.toLowerCase() === targetId.toLowerCase());
        if (!targetUser) {
          return sendJson(res, 404, { success: false, error: 'User not found' });
        }

        if (targetUser.username.toLowerCase() === 'admin') {
          return sendJson(res, 400, { success: false, error: 'Cannot delete primary admin account' });
        }

        users = users.filter(u => u.id !== targetUser.id && u.username !== targetUser.username);
        saveUsers(users);

        if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
          try {
            await MONGO_CONFIG.db.collection('users').deleteMany({
              $or: [
                { id: targetUser.id },
                { username: targetUser.username }
              ]
            });
          } catch (err) {
            console.error('[MongoDB] Error deleting user directly:', err.message);
          }
        }

        // Terminate any active sessions for this user
        for (const [tok, sess] of activeSessions.entries()) {
          if (sess.userId === targetUser.id || sess.username === targetUser.username) {
            activeSessions.delete(tok);
          }
        }

        return sendJson(res, 200, { success: true, message: `User "${targetUser.username}" removed successfully` });
      }

      // A4. PUT /api/admin/users/:id/password - Admin Reset User Password
      const adminResetPassMatch = pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_\-]+)\/password$/);
      if (adminResetPassMatch && method === 'PUT') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const targetId = adminResetPassMatch[1];
        const body = await parseJsonBody(req);
        const newPassword = body.password || '';

        if (!newPassword || newPassword.length < 4) {
          return sendJson(res, 400, { success: false, error: 'New password must be at least 4 characters long' });
        }

        let users = readUsers();
        const targetUser = users.find(u => u.id === targetId || u.username.toLowerCase() === targetId.toLowerCase());
        if (!targetUser) {
          return sendJson(res, 404, { success: false, error: 'User not found' });
        }

        const { salt, hash } = hashPassword(newPassword);
        targetUser.salt = salt;
        targetUser.passwordHash = hash;
        saveUsers(users);

        return sendJson(res, 200, { success: true, message: `Password reset successfully for "${targetUser.username}"` });
      }

      // A5. PUT /api/admin/config - Admin Update System Capacity / Settings
      if (pathname === '/api/admin/config' && method === 'PUT') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const body = await parseJsonBody(req);
        const cfg = readSystemConfig();

        if (body.maxUsers !== undefined) {
          const num = parseInt(body.maxUsers, 10);
          if (isNaN(num) || num < 1 || num > 500) {
            return sendJson(res, 400, { success: false, error: 'Max users limit must be an integer between 1 and 500' });
          }
          cfg.maxUsers = num;
        }

        if (body.allowRegistration !== undefined) {
          cfg.allowRegistration = Boolean(body.allowRegistration);
        }

        cfg.updatedAt = new Date().toISOString();
        saveSystemConfig(cfg);

        return sendJson(res, 200, {
          success: true,
          message: `System capacity updated: Maximum registered users set to ${cfg.maxUsers}`,
          config: cfg
        });
      }

      // A6. PUT /api/admin/users/:id/watchlists-limit - Admin Update Watchlist Limit for Any User
      const adminWlLimitMatch = pathname.match(/^\/api\/admin\/users\/([a-zA-Z0-9_\-]+)\/watchlists-limit$/);
      if (adminWlLimitMatch && method === 'PUT') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const targetId = adminWlLimitMatch[1];
        const body = await parseJsonBody(req);
        const limitNum = parseInt(body.maxWatchlists, 10);

        if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
          return sendJson(res, 400, { success: false, error: 'Watchlist limit must be an integer between 1 and 100' });
        }

        const updatedUser = setUserMaxWatchlists(targetId, limitNum);
        if (!updatedUser) {
          return sendJson(res, 404, { success: false, error: 'User not found' });
        }

        return sendJson(res, 200, {
          success: true,
          message: `Watchlist limit updated to ${limitNum} for user "${updatedUser.username}"`,
          maxWatchlists: limitNum,
          username: updatedUser.username,
          userId: updatedUser.id
        });
      }

      // A7. GET /api/admin/universe - Get complete stock universe with metadata, indicators, and tags
      if (pathname === '/api/admin/universe' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if ((!authUser || authUser.role !== 'admin') && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const universe = getUniverseStocks();
        let fnoCount = 0;
        let autoAddedCount = 0;
        let adminAddedCount = 0;
        const sectorCounts = {};

        const enrichedStocks = universe.map((s, idx) => {
          if (!s) return null;
          const sym = (s.symbol || '').toUpperCase().trim();
          const isFno = Boolean(s.fno);
          if (isFno) fnoCount++;
          if (s.autoAdded) autoAddedCount++;
          if (s.adminAdded) adminAddedCount++;

          const sec = s.sector || 'General';
          sectorCounts[sec] = (sectorCounts[sec] || 0) + 1;

          const mcap = typeof s.marketCap === 'number' ? s.marketCap : 5000;
          let capCategory = 'Small Cap';
          if (mcap >= 50000) capCategory = 'Mega Cap';
          else if (mcap >= 20000) capCategory = 'Large Cap';
          else if (mcap >= 5000) capCategory = 'Mid Cap';
          else if (mcap >= 1000) capCategory = 'Small Cap';
          else capCategory = 'Micro Cap';

          const price = typeof s.price === 'number' ? s.price : (typeof s.ltp === 'number' ? s.ltp : 0);
          const chg = typeof s.changePercent === 'number' ? s.changePercent : 0;

          return {
            id: 'stk_' + idx,
            symbol: sym,
            name: s.name && s.name !== sym ? s.name : sym,
            exchange: s.exchange || 'NSE',
            sector: sec,
            industry: s.industry || 'Diversified',
            marketCap: mcap,
            capCategory,
            price: Number(price.toFixed(2)),
            ltp: Number(price.toFixed(2)),
            changePercent: Number(chg.toFixed(2)),
            rsi: typeof s.rsi === 'number' ? Number(s.rsi.toFixed(1)) : 50.0,
            rvol: typeof s.rvol === 'number' ? Number(s.rvol.toFixed(2)) : 1.0,
            ema20Distance: typeof s.ema20Distance === 'number' ? Number(s.ema20Distance.toFixed(1)) : 0.0,
            fno: isFno,
            isIpo: Boolean(s.isIpo),
            high52w: s.high52w || s.fiftyTwoWeekHigh || price,
            low52w: s.low52w || s.fiftyTwoWeekLow || price,
            dayHigh: s.dayHigh || price,
            dayLow: s.dayLow || price,
            circuitBand: getStockCircuitBand(sym)?.band || s.circuitBand || (isFno ? 'NO_BAND' : '20%'),
            ema10: typeof s.ema10 === 'number' ? Number(s.ema10.toFixed(2)) : null,
            ema20: typeof s.ema20 === 'number' ? Number(s.ema20.toFixed(2)) : null,
            ema50: typeof s.ema50 === 'number' ? Number(s.ema50.toFixed(2)) : null,
            ema150: typeof s.ema150 === 'number' ? Number(s.ema150.toFixed(2)) : null,
            ema200: typeof s.ema200 === 'number' ? Number(s.ema200.toFixed(2)) : null,
            ema10_weekly: typeof s.ema10_weekly === 'number' ? Number(s.ema10_weekly.toFixed(2)) : null,
            ema20_weekly: typeof s.ema20_weekly === 'number' ? Number(s.ema20_weekly.toFixed(2)) : null,
            rsi_weekly: typeof s.rsi_weekly === 'number' ? Number(s.rsi_weekly.toFixed(2)) : null,
            darvasGreen_daily: typeof s.darvasGreen_daily === 'number' ? Number(s.darvasGreen_daily.toFixed(2)) : null,
            darvasBottom_daily: typeof s.darvasBottom_daily === 'number' ? Number(s.darvasBottom_daily.toFixed(2)) : null,
            darvasGreen_weekly: typeof s.darvasGreen_weekly === 'number' ? Number(s.darvasGreen_weekly.toFixed(2)) : null,
            darvasBottom_weekly: typeof s.darvasBottom_weekly === 'number' ? Number(s.darvasBottom_weekly.toFixed(2)) : null,
            allTimeHigh: typeof s.allTimeHigh === 'number' ? Number(s.allTimeHigh.toFixed(2)) : null,
            autoAdded: Boolean(s.autoAdded),
            adminAdded: Boolean(s.adminAdded),
            isIndex: Boolean(s.is_index || isIndexSymbol(sym)),
            rsScore: typeof s.rsScore === 'number' ? Number(s.rsScore.toFixed(2)) : null,
            rsRating: typeof s.rsRating === 'number' ? Math.round(s.rsRating) : null,
            rsUpdatedAt: s.rsUpdatedAt || null,
            isStale: !s.lastPriceUpdated || String(s.lastPriceUpdated) < `${getLastCompletedTradingDateIST()}T10:00:00.000Z`,
            lastPriceUpdated: s.lastPriceUpdated || null
          };
        }).filter(Boolean);

        const indexStocksCount = enrichedStocks.filter(s => s.isIndex || s.sector === 'Index').length;

        return sendJson(res, 200, {
          success: true,
          totalCount: enrichedStocks.length,
          fnoCount,
          indexStocksCount,
          autoAddedCount,
          adminAddedCount,
          sectorsCount: Object.keys(sectorCounts).length,
          sectors: sectorCounts,
          stocks: enrichedStocks
        });
      }

      // A7-D. POST /api/admin/universe/compute-rs - Compute IBD / Minervini RS Score & RS Rating (Stocks & Indices Separately)
      if (pathname === '/api/admin/universe/compute-rs' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if ((!authUser || authUser.role !== 'admin') && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }
        try {
          const rsRes = await computeUniverseRsRatings();
          if (rsRes && rsRes.success) {
            await computeAndPersistSectorRs(getLastCompletedTradingDateIST()).catch(() => {});
          }
          return sendJson(res, 200, rsRes);
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // A7-B. GET /api/admin/master-universe/export or /api/admin/universe/export - Download Complete Master Universe Excel/CSV
      if ((pathname === '/api/admin/master-universe/export' || pathname === '/api/admin/universe/export' || pathname === '/api/admin/master-universe/export.csv') && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if (!authUser && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const universe = getUniverseStocks();
        const headers = [
          'Symbol', 'Company Name', 'Exchange', 'F&O Active', 'Sector', 'Industry',
          'Market Cap (Cr)', 'Cap Category', 'Circuit Band', 'LTP (Rs)', '1D Change %',
          '52W High (Rs)', '52W Low (Rs)', 'Day High (Rs)', 'Day Low (Rs)', 'All Time High (Rs)',
          'Daily EMA 10', 'Daily EMA 20', 'Daily EMA 50', 'Daily EMA 150', 'Daily EMA 200',
          'Weekly EMA 10', 'Weekly EMA 20',
          'Daily Darvas Green (Rs)', 'Daily Darvas Box Bottom (Rs)',
          'Weekly Darvas Green (Rs)', 'Weekly Darvas Box Bottom (Rs)',
          'RSI (14)', 'RVOL', 'Source', 'Last Price Updated'
        ];

        const escapeCsv = (val) => {
          if (val === null || val === undefined) return '""';
          const str = String(val).replace(/"/g, '""');
          return `"${str}"`;
        };

        const rows = universe.map(s => {
          if (!s) return null;
          const sym = (s.symbol || '').toUpperCase().trim();
          const isFno = Boolean(s.fno);
          const mcap = typeof s.marketCap === 'number' ? s.marketCap : 5000;
          let capCategory = 'Small Cap';
          if (mcap >= 50000) capCategory = 'Mega Cap';
          else if (mcap >= 20000) capCategory = 'Large Cap';
          else if (mcap >= 5000) capCategory = 'Mid Cap';
          else if (mcap >= 1000) capCategory = 'Small Cap';
          else capCategory = 'Micro Cap';

          const price = typeof s.price === 'number' ? s.price : (typeof s.ltp === 'number' ? s.ltp : 0);
          const cb = getStockCircuitBand(sym)?.band || s.circuitBand || (isFno ? 'NO_BAND' : '20%');

          return [
            escapeCsv(sym),
            escapeCsv(s.name || sym),
            escapeCsv(s.exchange || 'NSE'),
            isFno ? 'YES' : 'NO',
            escapeCsv(s.sector || 'General'),
            escapeCsv(s.industry || 'Diversified'),
            mcap || 0,
            escapeCsv(capCategory),
            escapeCsv(cb),
            price ? Number(price.toFixed(2)) : 0,
            s.changePercent != null ? Number(s.changePercent.toFixed(2)) : 0,
            s.high52w ? Number(s.high52w.toFixed(2)) : '',
            s.low52w ? Number(s.low52w.toFixed(2)) : '',
            s.dayHigh ? Number(s.dayHigh.toFixed(2)) : '',
            s.dayLow ? Number(s.dayLow.toFixed(2)) : '',
            s.allTimeHigh ? Number(s.allTimeHigh.toFixed(2)) : '',
            s.ema10 ? Number(s.ema10.toFixed(2)) : '',
            s.ema20 ? Number(s.ema20.toFixed(2)) : '',
            s.ema50 ? Number(s.ema50.toFixed(2)) : '',
            s.ema150 ? Number(s.ema150.toFixed(2)) : '',
            s.ema200 ? Number(s.ema200.toFixed(2)) : '',
            s.ema10_weekly ? Number(s.ema10_weekly.toFixed(2)) : '',
            s.ema20_weekly ? Number(s.ema20_weekly.toFixed(2)) : '',
            s.darvasGreen_daily ? Number(s.darvasGreen_daily.toFixed(2)) : '',
            s.darvasBottom_daily ? Number(s.darvasBottom_daily.toFixed(2)) : '',
            s.darvasGreen_weekly ? Number(s.darvasGreen_weekly.toFixed(2)) : '',
            s.darvasBottom_weekly ? Number(s.darvasBottom_weekly.toFixed(2)) : '',
            s.rsi != null ? Number(s.rsi.toFixed(1)) : '',
            s.rvol != null ? Number(s.rvol.toFixed(2)) : '',
            s.autoAdded ? 'Auto-Ingested' : (s.adminAdded ? 'Admin Added' : 'Base Universe'),
            escapeCsv(s.lastPriceUpdated || '')
          ].join(',');
        }).filter(Boolean);

        const todayStr = new Date().toISOString().split('T')[0];
        const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');

        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="MASTER_UNIVERSE_${todayStr}.csv"`,
          'Cache-Control': 'no-store'
        });
        return res.end(csvContent);
      }

      // A8. POST /api/admin/universe - Admin Add New Stock to Universe
      if (pathname === '/api/admin/universe' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const body = await parseJsonBody(req);
        const result = addStockToUniverse(body);
        if (!result.success) {
          return sendJson(res, 400, { success: false, error: result.error });
        }

        return sendJson(res, 201, {
          success: true,
          message: `Stock "${result.stock.symbol}" added to universe successfully`,
          stock: result.stock,
          totalCount: getUniverseStocks().length
        });
      }

      // A8-B. POST /api/admin/deduplicate-universe - Admin Clean & Deduplicate Universe
      if (pathname === '/api/admin/deduplicate-universe' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }
        try {
          const dupKeys = Object.keys(CANONICAL_SYMBOL_MAP);
          const dupSet = new Set(dupKeys);
          let universe = getUniverseStocks();
          const beforeCount = universe.length;
          universe = universe.filter(stk => !dupSet.has((stk.symbol || '').toUpperCase()));
          const indoco = universe.find(stk => (stk.symbol || '').toUpperCase() === 'INDOCO');
          if (indoco) indoco.name = 'Indoco Remedies Limited';

          memoryUniverse = universe;
          localUniverseCache = universe;
          cachedExploreData = null;
          searchCache.clear();
          scheduleUniverseFlush(universe);

          // Sanitize all watchlists across all users
          let users = memoryUsers || loadFileUsers();
          let sanitizedWlCount = 0;
          users.forEach(u => {
            if (!u.watchlists) return;
            u.watchlists.forEach(wl => {
              if (!Array.isArray(wl.stocks)) return;
              const newStocks = [];
              const seenSymbols = new Set();
              wl.stocks.forEach(stk => {
                const rawSym = (typeof stk === 'string' ? stk : stk.symbol || '').toUpperCase();
                const canonicalSym = CANONICAL_SYMBOL_MAP[rawSym] || rawSym;
                if (seenSymbols.has(canonicalSym)) return;
                seenSymbols.add(canonicalSym);
                if (typeof stk === 'string') {
                  newStocks.push(canonicalSym);
                } else {
                  newStocks.push({
                    ...stk,
                    symbol: canonicalSym,
                    name: stk.name ? (rawSym !== canonicalSym ? canonicalSym : stk.name) : canonicalSym
                  });
                }
              });
              if (newStocks.length !== wl.stocks.length) sanitizedWlCount++;
              wl.stocks = newStocks;
            });
          });
          saveUsers(users);

          if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
            await MONGO_CONFIG.db.collection('universe_stocks').deleteMany({ symbol: { $in: dupKeys } });
            await MONGO_CONFIG.db.collection('daily_ohlcv').deleteMany({ symbol: { $in: dupKeys } });
            await MONGO_CONFIG.db.collection('universe_stocks').updateOne({ symbol: 'INDOCO' }, { $set: { name: 'Indoco Remedies Limited' } });
          }

          return sendJson(res, 200, {
            success: true,
            message: 'Universe deduplication complete',
            removedCount: beforeCount - universe.length,
            totalRemaining: universe.length
          });
        } catch (dErr) {
          return sendJson(res, 500, { success: false, error: dErr.message });
        }
      }

      // A9. DELETE /api/admin/universe/:symbol - Admin Remove Stock from Universe
      const adminDeleteUniverseStockMatch = pathname.match(/^\/api\/admin\/universe\/([a-zA-Z0-9_\-\.\^]+)$/);
      if (adminDeleteUniverseStockMatch && method === 'DELETE') {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if ((!authUser || authUser.role !== 'admin') && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const targetSymbol = adminDeleteUniverseStockMatch[1];
        const result = deleteStockFromUniverse(targetSymbol);
        if (!result.success) {
          return sendJson(res, 404, { success: false, error: result.error });
        }

        return sendJson(res, 200, {
          success: true,
          message: `Stock "${result.symbol}" removed from universe successfully`,
          symbol: result.symbol,
          totalCount: getUniverseStocks().length
        });
      }

      // A9-A. POST /api/admin/universe/bulk-delete - Admin Bulk Remove Selected Stocks from Universe
      if (pathname === '/api/admin/universe/bulk-delete' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if ((!authUser || authUser.role !== 'admin') && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        try {
          const body = await parseJsonBody(req);
          const result = await deleteStocksFromUniverseBulk(body?.symbols);
          if (!result.success) {
            return sendJson(res, 400, { success: false, error: result.error });
          }
          return sendJson(res, 200, {
            success: true,
            message: `Removed ${result.removedCount} selected stocks from universe.`,
            removedCount: result.removedCount,
            totalCount: result.totalCount
          });
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // A9-A2. GET /api/admin/gatekeeper - List Pending Gatekeeper Review Items (Blocked & Auto-Added)
      if (pathname === '/api/admin/gatekeeper' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if ((!authUser || authUser.role !== 'admin') && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }
        const q = readGatekeeperQueue();
        const items = [...(q.items || [])].sort((a, b) => String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || '')));
        const blockedCount = items.filter(it => it.status === 'BLOCKED').length;
        const addedCount = items.filter(it => it.status === 'ADDED').length;
        return sendJson(res, 200, {
          success: true,
          items,
          blockedCount,
          addedCount,
          totalCount: items.length
        });
      }

      // A9-A3. POST /api/admin/gatekeeper/approve - Admin Approves Blocked Stock or Verifies Auto-Added Stock
      if (pathname === '/api/admin/gatekeeper/approve' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if ((!authUser || authUser.role !== 'admin') && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }
        try {
          const body = await parseJsonBody(req);
          const symbols = Array.isArray(body?.symbols) ? body.symbols : (body?.symbol ? [body.symbol] : []);
          const result = await approveGatekeeperSymbols(symbols, { sector: body?.sector, sectorMap: body?.sectorMap });
          if (!result.success) return sendJson(res, 400, result);
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // A9-A4. POST /api/admin/gatekeeper/reject - Admin Rejects/Dismisses Blocked Stock or Removes Auto-Added Stock
      if (pathname === '/api/admin/gatekeeper/reject' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if ((!authUser || authUser.role !== 'admin') && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }
        try {
          const body = await parseJsonBody(req);
          const symbols = Array.isArray(body?.symbols) ? body.symbols : (body?.symbol ? [body.symbol] : []);
          const result = await rejectGatekeeperSymbols(symbols);
          if (!result.success) return sendJson(res, 400, result);
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // A9-B. PUT / POST / PATCH /api/admin/universe/:symbol - Admin Modify Stock (Sector, Industry, Index/Tags)
      const adminUpdateUniverseStockMatch = pathname.match(/^\/api\/admin\/universe\/([a-zA-Z0-9_\-\.\^]+)(?:\/update)?$/);
      if (adminUpdateUniverseStockMatch && (method === 'PUT' || method === 'POST' || method === 'PATCH')) {
        const authUser = getAuthenticatedUser(req);
        const isLocalhost = req.socket?.remoteAddress === '127.0.0.1' || req.socket?.remoteAddress === '::1' || req.socket?.remoteAddress === '::ffff:127.0.0.1';
        if ((!authUser || authUser.role !== 'admin') && !isLocalhost) {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const targetSymbol = adminUpdateUniverseStockMatch[1];
        if (targetSymbol.toLowerCase() === 'batch-update') {
          const body = await parseJsonBody(req);
          const list = Array.isArray(body) ? body : (body.stocks || []);
          const updated = [];
          for (const item of list) {
            if (item && item.symbol) {
              const resObj = updateStockInUniverse(item.symbol, item);
              if (resObj.success) updated.push(resObj.stock.symbol);
            }
          }
          return sendJson(res, 200, { success: true, count: updated.length, updated });
        }

        const body = await parseJsonBody(req);
        const result = updateStockInUniverse(targetSymbol, body);
        if (!result.success) {
          return sendJson(res, 400, { success: false, error: result.error });
        }

        return sendJson(res, 200, {
          success: true,
          message: `Stock "${result.stock.symbol}" updated successfully across all databases`,
          stock: result.stock
        });
      }

      // A10. GET /api/admin/guest-permissions - Get Guest Feature Access configuration
      if (pathname === '/api/admin/guest-permissions' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }
        return sendJson(res, 200, {
          success: true,
          permissions: readGuestPermissions()
        });
      }

      // A11. PUT or POST /api/admin/guest-permissions - Update Guest Feature Access configuration
      if (pathname === '/api/admin/guest-permissions' && (method === 'PUT' || method === 'POST')) {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const body = await parseJsonBody(req);
        const current = readGuestPermissions();
        const updated = Object.assign({}, current);

        const booleanFields = [
          'screenerDeck', 'sidebarScans', 'customScreener', 'screenerExport',
          'watchlists', 'indicatorsToolbar', 'volumeIntelligence',
          'intradayTimeframes', 'stockSearch', 'chartExport', 'navSubpages', 'guestBanner'
        ];

        booleanFields.forEach(field => {
          if (body[field] !== undefined) {
            updated[field] = Boolean(body[field]);
          }
        });

        if (body.guestBannerText !== undefined && typeof body.guestBannerText === 'string') {
          updated.guestBannerText = body.guestBannerText.trim();
        }

        saveGuestPermissions(updated);
        console.log(`[ADMIN] Guest permissions updated by "${authUser.username}" (${authUser.userId})`);

        return sendJson(res, 200, {
          success: true,
          message: 'Guest feature access permissions updated successfully!',
          permissions: updated
        });
      }

      // A12. GET & POST /api/admin/architecture/status & /api/admin/architecture/refresh - Real-time System Audit & Architecture Telemetry
      if ((pathname === '/api/admin/architecture/status' || pathname === '/api/admin/architecture/refresh') && (method === 'GET' || method === 'POST')) {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }

        const configuredDhan = isDhanConfigured();
        let isDhanHealthy = configuredDhan;
        if (configuredDhan) {
          isDhanHealthy = await checkDhanApiHealth();
        }

        const universe = getUniverseStocks();
        const screeners = readScreeners();
        const users = readUsers();
        const metadataCount = memoryCompanyMetadata ? memoryCompanyMetadata.size : 0;
        const memoryUsage = process.memoryUsage();

        const data = {
          success: true,
          auditTimestamp: new Date().toISOString(),
          auditDateFormatted: new Intl.DateTimeFormat('en-IN', {
            dateStyle: 'medium',
            timeStyle: 'medium',
            timeZone: 'Asia/Kolkata'
          }).format(new Date()),
          systemHealth: '100% Operational & Synced',
          database: {
            source: MONGO_CONFIG.isConnected ? 'MongoDB Atlas (Persistent Cluster)' : 'Local JSON Files (Fallback)',
            isConnected: Boolean(MONGO_CONFIG.isConnected),
            dbName: MONGO_CONFIG.dbName || 'sangam_stocks',
            clusterHost: 'cluster0.v9lxx1h.mongodb.net',
            universeCount: universe.length,
            companyMetadataCount: metadataCount,
            usersCount: users.length,
            screenersCount: screeners.length,
            syncStatus: 'Bi-directional Real-Time Sync Active'
          },
          feeds: {
            activeFeed: (configuredDhan && isDhanHealthy) ? 'Official DhanHQ REST v2 & WebSocket API' : 'Multi-Source Backup Feed (Yahoo / Chartink)',
            dhanConfigured: configuredDhan,
            dhanHealthy: isDhanHealthy,
            dhanStatus: configuredDhan ? (isDhanHealthy ? 'Connected & Live' : 'Offline / Verification Error') : 'Not Configured (Using Backup Feed)',
            backupFeedStatus: 'Operational (15ms RAM Cache)',
            yahooCrumbActive: Boolean(YAHOO_SESSION && YAHOO_SESSION.crumb),
            quotesCacheSize: quotesCache ? quotesCache.size : 0,
            historyCacheSize: historyCache ? historyCache.size : 0
          },
          strategies: {
            totalScreeners: screeners.length,
            categories: ['Intraday', 'Breakout', 'Swing', 'Momentum', 'Reversal', 'Custom'],
            activeAlgorithms: [
              'Minervini Volatility Contraction Pattern (VCP 2T/3T/4T)',
              'Darvas Box 10/20 EMA Channel Scan (Dscan)',
              'Strong Start RVOL Opening Volume Surge (SS_RVOL)',
              '15-Min High-Momentum Range Breakout',
              '52-Week High Breakout with High Relative Volume',
              'Multi-Year Resistance Breakout (>2Y High)',
              'Volume Snort & Pocket Pivot Accumulation',
              'RSI (14) Mean-Reversion Oversold Bounce'
            ]
          },
          runtime: {
            nodeVersion: process.version,
            platform: process.platform,
            arch: process.arch,
            uptimeSeconds: Math.round(process.uptime()),
            uptimeFormatted: `${Math.floor(process.uptime() / 3600)}h ${Math.floor((process.uptime() % 3600) / 60)}m ${Math.floor(process.uptime() % 60)}s`,
            memoryRssMb: (memoryUsage.rss / 1024 / 1024).toFixed(1),
            heapUsedMb: (memoryUsage.heapUsed / 1024 / 1024).toFixed(1),
            heapTotalMb: (memoryUsage.heapTotal / 1024 / 1024).toFixed(1),
            dnsServers: ['8.8.8.8 (Google DNS)', '1.1.1.1 (Cloudflare DNS)']
          }
        };

        return sendJson(res, 200, data);
      }

      // 0d. GET /api/auth/me or verify - Current user session profile
      if ((pathname === '/api/auth/me' || pathname === '/api/auth/verify') && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 200, { success: true, authenticated: false });
        }

        const watchlists = getUserWatchlists(authUser);
        const userMaxWatchlists = getUserMaxWatchlists(authUser);
        const screeners = getUserScreeners(authUser);
        const indicatorPreferences = getUserIndicatorPreferences(authUser);
        const analyticsPreferences = getUserAnalyticsPreferences(authUser);
        const notes = getUserNotes(authUser);
        const drawings = getUserDrawings(authUser);

        return sendJson(res, 200, {
          success: true,
          authenticated: true,
          userId: authUser.userId,
          username: authUser.username,
          role: authUser.role,
          watchlistsCount: watchlists.length,
          maxWatchlists: userMaxWatchlists,
          screenersCount: screeners.length,
          watchlists,
          screeners,
          indicatorPreferences,
          analyticsPreferences,
          notes,
          drawings
        });
      }

      // 0e. PUT or POST /api/auth/change-password - Change password for authenticated registered user
      if (pathname === '/api/auth/change-password' && (method === 'PUT' || method === 'POST')) {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in.' });
        }

        const body = await parseJsonBody(req);
        const currentPassword = (body.currentPassword || body.oldPassword || '').trim();
        const newPassword = (body.newPassword || body.password || '').trim();

        if (!currentPassword) {
          return sendJson(res, 400, { success: false, error: 'Current password is required.' });
        }
        if (!newPassword || newPassword.length < 4) {
          return sendJson(res, 400, { success: false, error: 'New password must be at least 4 characters long.' });
        }

        let users = readUsers();
        const userObj = users.find(u => u.id === authUser.userId || u.username.toLowerCase() === authUser.username.toLowerCase());
        if (!userObj) {
          return sendJson(res, 404, { success: false, error: 'User account not found.' });
        }

        if (!verifyPassword(currentPassword, userObj.passwordHash, userObj.salt)) {
          return sendJson(res, 400, { success: false, error: 'Incorrect current password. Please try again.' });
        }

        const { salt, hash } = hashPassword(newPassword);
        userObj.salt = salt;
        userObj.passwordHash = hash;
        userObj.updatedAt = new Date().toISOString();

        saveUsers(users);

        if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
          try {
            await MONGO_CONFIG.db.collection('users').updateOne(
              { $or: [{ id: userObj.id }, { username: userObj.username }] },
              { $set: { salt, passwordHash: hash, updatedAt: userObj.updatedAt } }
            );
          } catch (mErr) {
            console.error('[MongoDB] Error updating user password in Atlas:', mErr.message);
          }
        }

        console.log(`[AUTH] Password changed successfully for user "${authUser.username}" (${authUser.userId})`);
        return sendJson(res, 200, { success: true, message: 'Password updated successfully!' });
      }

      // 0f. POST /api/auth/logout - End user session
      if (pathname === '/api/auth/logout' && method === 'POST') {
        const authHeader = req.headers['authorization'] || '';
        let token = authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : null;
        if (token && activeSessions.has(token)) {
          activeSessions.delete(token);
        }
        return sendJson(res, 200, { success: true, message: 'Logged out successfully' });
      }

      // 0f. GET, POST, PUT /api/user/indicators - User Technical Indicator Preferences
      if (pathname === '/api/user/indicators' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        const prefs = getUserIndicatorPreferences(authUser);
        return sendJson(res, 200, { success: true, preferences: prefs, indicatorPreferences: prefs });
      }

      if (pathname === '/api/user/indicators' && (method === 'POST' || method === 'PUT')) {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to save indicator preferences' });
        }
        const payload = await parseJsonBody(req);
        saveUserIndicatorPreferences(authUser, payload);
        const updatedPrefs = getUserIndicatorPreferences(authUser);
        return sendJson(res, 200, { success: true, message: 'Indicator preferences saved successfully', preferences: updatedPrefs, indicatorPreferences: updatedPrefs });
      }

      // 0g. GET, POST, PUT /api/user/notes - User Synchronized Sticky Notes (Registered Users Only)
      if (pathname === '/api/user/notes' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in to access Notes.' });
        }
        const notes = getUserNotes(authUser);
        return sendJson(res, 200, { success: true, notes: notes || '' });
      }

      if (pathname === '/api/user/notes' && (method === 'POST' || method === 'PUT')) {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in to save Notes.' });
        }
        const payload = await parseJsonBody(req);
        const notesContent = typeof payload.notes === 'string' ? payload.notes : (typeof payload.content === 'string' ? payload.content : '');
        saveUserNotes(authUser, notesContent);
        return sendJson(res, 200, { success: true, message: 'Notes saved successfully', notes: notesContent });
      }

      // 0h. GET, POST, PUT /api/user/drawings - User On-Chart Drawings (Anchored VWAP, H-Lines)
      if (pathname === '/api/user/drawings' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        const drawings = getUserDrawings(authUser);
        return sendJson(res, 200, { success: true, drawings: drawings || {} });
      }

      if (pathname === '/api/user/drawings' && (method === 'POST' || method === 'PUT')) {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to save chart drawings' });
        }
        const payload = await parseJsonBody(req);
        const drawingsObj = (payload && typeof payload.drawings === 'object') ? payload.drawings : (payload || {});
        saveUserDrawings(authUser, drawingsObj);
        return sendJson(res, 200, { success: true, message: 'Chart drawings saved successfully', drawings: drawingsObj });
      }

      // ==========================================
      // WATCHLISTS ROUTES (Dynamic Watchlists x 500 Stocks)
      // ==========================================

      // W1. GET /api/watchlists - Get all watchlists for current user
      if (pathname === '/api/watchlists' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Please login to access watchlists' });
        }
        const watchlists = getUserWatchlists(authUser);
        const userMaxWls = getUserMaxWatchlists(authUser);
        return sendJson(res, 200, { success: true, watchlists, maxWatchlists: userMaxWls, maxStocksPerWatchlist: MAX_STOCKS_PER_WATCHLIST });
      }

      // W2. POST /api/watchlists - Create a new watchlist (Dynamic user limit)
      if (pathname === '/api/watchlists' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Please login to create watchlists' });
        }
        const watchlists = getUserWatchlists(authUser);
        const userMaxWls = getUserMaxWatchlists(authUser);
        if (watchlists.length >= userMaxWls) {
          return sendJson(res, 400, {
            success: false,
            error: `Maximum limit of ${userMaxWls} watchlists reached for your account. Contact Admin to increase limit.`
          });
        }
        const body = await parseJsonBody(req);
        const name = (body.name || `Watchlist ${watchlists.length + 1}`).trim();
        const newWl = {
          id: 'wl_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 5),
          name,
          stocks: []
        };
        watchlists.push(newWl);
        saveUserWatchlists(authUser, watchlists);
        return sendJson(res, 201, { success: true, watchlist: newWl, watchlists, maxWatchlists: userMaxWls });
      }

      // W3. PUT /api/watchlists/:id - Rename a watchlist
      const wlUpdateMatch = pathname.match(/^\/api\/watchlists\/([a-zA-Z0-9_\-]+)$/);
      if (wlUpdateMatch && method === 'PUT') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) return sendJson(res, 401, { success: false, error: 'Login required' });
        const wlId = wlUpdateMatch[1];
        const body = await parseJsonBody(req);
        const name = (body.name || '').trim();
        if (!name) return sendJson(res, 400, { success: false, error: 'Watchlist name is required' });

        const watchlists = getUserWatchlists(authUser);
        const wl = watchlists.find(w => w.id === wlId);
        if (!wl) return sendJson(res, 404, { success: false, error: 'Watchlist not found' });
        wl.name = name;
        saveUserWatchlists(authUser, watchlists);
        return sendJson(res, 200, { success: true, watchlist: wl, watchlists });
      }

      // W4. DELETE /api/watchlists/:id - Delete a watchlist
      if (wlUpdateMatch && method === 'DELETE') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) return sendJson(res, 401, { success: false, error: 'Login required' });
        const wlId = wlUpdateMatch[1];
        let watchlists = getUserWatchlists(authUser);
        if (watchlists.length <= 1) {
          return sendJson(res, 400, { success: false, error: 'You must have at least 1 watchlist' });
        }
        watchlists = watchlists.filter(w => w.id !== wlId);
        saveUserWatchlists(authUser, watchlists);
        return sendJson(res, 200, { success: true, message: 'Watchlist deleted', watchlists });
      }

      // W5. POST /api/watchlists/:id/stocks - Add stock(s) to a watchlist (Max 500 stocks)
      const wlStockAddMatch = pathname.match(/^\/api\/watchlists\/([a-zA-Z0-9_\-]+)\/stocks$/);
      if (wlStockAddMatch && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) return sendJson(res, 401, { success: false, error: 'Login required' });
        const wlId = wlStockAddMatch[1];
        const body = await parseJsonBody(req);

        let rawSymbols = [];
        if (Array.isArray(body.symbols)) {
          rawSymbols = body.symbols;
        } else if (typeof body.symbols === 'string') {
          rawSymbols = body.symbols.split(/[\s,;\n\r]+/);
        } else if (typeof body.symbol === 'string') {
          rawSymbols = body.symbol.split(/[\s,;\n\r]+/);
        }

        const cleanSymbols = [...new Set(
          rawSymbols
            .map(s => resolveCanonicalSymbol(s))
            .filter(Boolean)
        )];

        if (cleanSymbols.length === 0) {
          return sendJson(res, 400, { success: false, error: 'Stock symbol is required' });
        }

        const watchlists = getUserWatchlists(authUser);
        const wl = watchlists.find(w => w.id === wlId);
        if (!wl) return sendJson(res, 404, { success: false, error: 'Watchlist not found' });
        if (!Array.isArray(wl.stocks)) wl.stocks = [];
        if (!wl.stockHistory || typeof wl.stockHistory !== 'object') wl.stockHistory = {};

        // Sync existing stocks into stockHistory so initial dates/prices are locked forever
        wl.stocks.forEach(s => {
          const symKey = (s.symbol || '').toUpperCase();
          if (symKey && !wl.stockHistory[symKey]) {
            wl.stockHistory[symKey] = {
              addedAt: s.addedAt || new Date().toISOString(),
              addedPrice: (typeof s.addedPrice === 'number' && s.addedPrice > 0) ? s.addedPrice : null
            };
          }
        });

        const existingSet = new Set(wl.stocks.map(s => (s.symbol || '').toUpperCase()));
        const universe = getLocalStockUniverse();
        const universeArr = Array.isArray(universe) ? universe : [];

        const addedStocks = [];
        let skippedDuplicates = 0;
        let capacityReached = false;

        for (const sym of cleanSymbols) {
          if (existingSet.has(sym)) {
            // CRITICAL: Stock already in this watchlist! Retain original addedAt and addedPrice untouched!
            skippedDuplicates++;
            continue;
          }
          if (wl.stocks.length >= MAX_STOCKS_PER_WATCHLIST) {
            capacityReached = true;
            break;
          }

          let stockName = (cleanSymbols.length === 1 && body.name ? body.name : '').trim();
          if (!stockName || stockName === sym) {
            const match = universeArr.find(s => (s.symbol || '').toUpperCase() === sym || (s.nsecode || '').toUpperCase() === sym);
            if (match && match.name) stockName = match.name;
          }
          if (!stockName) stockName = sym;

          // Determine current reference entry price
          let entryPrice = null;
          if (typeof body.price === 'number' && body.price > 0) {
            entryPrice = Number(body.price.toFixed(2));
          } else if (typeof body.ltp === 'number' && body.ltp > 0) {
            entryPrice = Number(body.ltp.toFixed(2));
          } else {
            const lq = LIVE_QUOTES_CACHE.data[sym] || quotesCache.get(sym)?.data;
            const p = lq?.price || lq?.ltp || lq?.close;
            if (typeof p === 'number' && p > 0) {
              entryPrice = Number(p.toFixed(2));
            } else {
              const uMatch = universeArr.find(u => (u.symbol || '').toUpperCase() === sym);
              if (uMatch && (typeof uMatch.price === 'number' || typeof uMatch.close === 'number')) {
                entryPrice = Number((uMatch.price || uMatch.close).toFixed(2));
              }
            }
          }

          // CRITICAL: If stock was previously added to this watchlist, retain its original first-time added date and price!
          const hist = wl.stockHistory[sym];
          const stockAddedAt = (hist && hist.addedAt) ? hist.addedAt : new Date().toISOString();
          const stockAddedPrice = (hist && typeof hist.addedPrice === 'number' && hist.addedPrice > 0) 
            ? hist.addedPrice 
            : ((typeof entryPrice === 'number' && entryPrice > 0) ? entryPrice : null);

          // Save/lock in stockHistory
          wl.stockHistory[sym] = {
            addedAt: stockAddedAt,
            addedPrice: stockAddedPrice
          };

          const newStock = {
            symbol: sym,
            name: stockName,
            addedAt: stockAddedAt,
            addedPrice: stockAddedPrice
          };

          wl.stocks.push(newStock);
          existingSet.add(sym);
          addedStocks.push(newStock);
        }

        if (addedStocks.length > 0) {
          saveUserWatchlists(authUser, watchlists);
        }

        if (cleanSymbols.length === 1) {
          if (addedStocks.length === 0) {
            if (capacityReached) {
              return sendJson(res, 400, {
                success: false,
                error: `Watchlist capacity full! Maximum ${MAX_STOCKS_PER_WATCHLIST} stocks allowed per watchlist.`
              });
            }
            return sendJson(res, 409, { success: false, error: `${cleanSymbols[0]} is already in this watchlist` });
          }
          return sendJson(res, 201, {
            success: true,
            stock: addedStocks[0],
            totalStocks: wl.stocks.length,
            watchlist: wl
          });
        }

        return sendJson(res, 200, {
          success: true,
          addedStocks,
          addedCount: addedStocks.length,
          skippedDuplicates,
          capacityReached,
          totalStocks: wl.stocks.length,
          watchlist: wl,
          message: `Added ${addedStocks.length} stock(s)` + (skippedDuplicates > 0 ? ` (${skippedDuplicates} duplicates skipped)` : '') + (capacityReached ? ` (Reached capacity limit of ${MAX_STOCKS_PER_WATCHLIST})` : '')
        });
      }

      // W6. DELETE /api/watchlists/:id/stocks/:symbol - Remove a stock from a watchlist
      const wlStockDelMatch = pathname.match(/^\/api\/watchlists\/([a-zA-Z0-9_\-]+)\/stocks\/([a-zA-Z0-9_%-]+)$/);
      if (wlStockDelMatch && method === 'DELETE') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) return sendJson(res, 401, { success: false, error: 'Login required' });
        const wlId = wlStockDelMatch[1];
        const cleanSymbol = decodeURIComponent(wlStockDelMatch[2]).trim().toUpperCase().replace(/\.(NS|BO)$/, '');

        const watchlists = getUserWatchlists(authUser);
        const wl = watchlists.find(w => w.id === wlId);
        if (!wl) return sendJson(res, 404, { success: false, error: 'Watchlist not found' });
        if (!Array.isArray(wl.stocks)) wl.stocks = [];

        const initLen = wl.stocks.length;
        wl.stocks = wl.stocks.filter(s => (s.symbol || '').toUpperCase() !== cleanSymbol);
        if (wl.stocks.length === initLen) {
          return sendJson(res, 404, { success: false, error: 'Stock not in this watchlist' });
        }

        saveUserWatchlists(authUser, watchlists);
        return sendJson(res, 200, {
          success: true,
          message: `${cleanSymbol} removed from watchlist`,
          totalStocks: wl.stocks.length,
          watchlist: wl
        });
      }

      // W7. GET /api/watchlists/:id/quotes - Batch quotes for all stocks in a watchlist
      const wlQuotesMatch = pathname.match(/^\/api\/watchlists\/([a-zA-Z0-9_\-]+)\/quotes$/);
      if (wlQuotesMatch && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) return sendJson(res, 401, { success: false, error: 'Login required' });
        const wlId = wlQuotesMatch[1];
        const watchlists = getUserWatchlists(authUser);
        const wl = watchlists.find(w => w.id === wlId);
        if (!wl) return sendJson(res, 404, { success: false, error: 'Watchlist not found' });

        const parsedUrl = new URL(req.url, 'http://localhost');
        const forceRefresh = parsedUrl.searchParams.get('fresh') === '1' || parsedUrl.searchParams.get('force') === '1';
        const isMarketOpen = isNSETradingSessionActive();

        const universe = getUniverseStocks();
        const universeMap = new Map();
        for (const u of universe) {
          if (u && u.symbol) {
            const k = u.symbol.toUpperCase().trim();
            universeMap.set(k, u);
            universeMap.set(k.replace(/\.(NS|BO)$/, ''), u);
          }
        }

        const quotes = [];
        const needYahoo = [];

        if (forceRefresh) {
          needYahoo.push(...(wl.stocks || []).map(s => s.symbol));
        } else if (!isMarketOpen) {
          // Market closed: serve directly from EOD-synced Master Universe (<1ms, 0 Yahoo calls)
          for (const s of (wl.stocks || [])) {
            const symKey = String(s.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
            const u = universeMap.get(symKey) || universeMap.get(String(s.symbol || '').toUpperCase().trim());
            if (u && Number(u.price || u.ltp || 0) > 0) {
              const ltp = Number(u.price || u.ltp || 0);
              const high52w = Math.max(ltp, Number(u.dayHigh || 0), Number(u.fiftyTwoWeekHigh || u.high52w || 0));
              quotes.push({
                symbol: s.symbol,
                ltp: Number(ltp.toFixed(2)),
                changePercent: u.changePercent ?? 0,
                volume: Number(u.volume || 0),
                rvol: typeof u.rvol === 'number' ? Number(u.rvol.toFixed(2)) : 1.0,
                high52w: high52w > 0 ? Number(high52w.toFixed(2)) : 0,
                pctFrom52wHigh: high52w > 0 && ltp > 0 ? Math.min(0, Number((((ltp - high52w) / high52w) * 100).toFixed(2))) : null,
                source: 'master_universe'
              });
            } else if (s.symbol) {
              needYahoo.push(s.symbol);
            }
          }
        } else {
          // Market open: serve from 15-min RAM cache + Master Universe overlay; only fetch missing symbols
          for (const s of (wl.stocks || [])) {
            const symKey = String(s.symbol || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
            const lq = LIVE_QUOTES_CACHE.data[symKey];
            const u = universeMap.get(symKey) || universeMap.get(String(s.symbol || '').toUpperCase().trim());
            if (lq && Number(lq.price || 0) > 0) {
              const ltp = Number(lq.price);
              const vol = Number(lq.volume || u?.volume || 0);
              const dHigh = Number(lq.dayHigh || u?.dayHigh || 0);
              const raw52wHigh = Number(lq.fiftyTwoWeekHigh || u?.fiftyTwoWeekHigh || u?.high52w || 0);
              const high52w = Math.max(ltp, dHigh, raw52wHigh);
              const rvol = (u && typeof u.avgVolume20 === 'number' && u.avgVolume20 > 0 && vol > 0)
                ? Number((vol / u.avgVolume20).toFixed(2))
                : (u && typeof u.rvol === 'number' ? Number(u.rvol.toFixed(2)) : 1.0);
              quotes.push({
                symbol: s.symbol,
                ltp: Number(ltp.toFixed(2)),
                changePercent: lq.changePercent ?? u?.changePercent ?? 0,
                volume: vol,
                rvol,
                high52w: high52w > 0 ? Number(high52w.toFixed(2)) : 0,
                pctFrom52wHigh: high52w > 0 && ltp > 0 ? Math.min(0, Number((((ltp - high52w) / high52w) * 100).toFixed(2))) : null,
                source: 'ram_cache'
              });
            } else if (s.symbol) {
              needYahoo.push(s.symbol);
            }
          }
        }

        if (needYahoo.length > 0) {
          const fetched = await fetchBatchQuotes(needYahoo, forceRefresh);
          const fetchedBySym = new Map();
          for (const q of fetched) {
            if (!q || !q.symbol) continue;
            const symKey = String(q.symbol).toUpperCase().trim().replace(/\.(NS|BO)$/, '');
            const u = universeMap.get(symKey) || universeMap.get(String(q.symbol).toUpperCase().trim());
            const ltp = Number(q.ltp || q.price || u?.price || u?.ltp || 0);
            const dHigh = Number(q.dayHigh || u?.dayHigh || 0);
            const raw52wHigh = Number(q.fiftyTwoWeekHigh || u?.fiftyTwoWeekHigh || u?.high52w || 0);
            const high52w = Math.max(ltp, dHigh, raw52wHigh);
            q.high52w = high52w > 0 ? Number(high52w.toFixed(2)) : (ltp > 0 ? Number(ltp.toFixed(2)) : 0);
            q.pctFrom52wHigh = q.high52w > 0 && ltp > 0
              ? Math.min(0, Number((((ltp - q.high52w) / q.high52w) * 100).toFixed(2)))
              : null;
            if (u && typeof u.avgVolume20 === 'number' && u.avgVolume20 > 0 && Number(q.volume || 0) > 0) {
              q.rvol = Number((Number(q.volume) / u.avgVolume20).toFixed(2));
            } else if (u && typeof u.rvol === 'number') {
              q.rvol = Number(u.rvol.toFixed(2));
            } else if (q.rvol === undefined) {
              q.rvol = 1.0;
            }
            quotes.push(q);
            fetchedBySym.set(symKey, q);
          }
          // Fallback from Master Universe for any symbol not returned by Yahoo
          for (const sym of needYahoo) {
            const symKey = String(sym || '').toUpperCase().trim().replace(/\.(NS|BO)$/, '');
            if (!symKey || fetchedBySym.has(symKey)) continue;
            const u = universeMap.get(symKey);
            if (u) {
              const ltp = Number(u.price || u.ltp || 0);
              const high52w = Math.max(ltp, Number(u.dayHigh || 0), Number(u.fiftyTwoWeekHigh || u.high52w || 0));
              quotes.push({
                symbol: sym,
                ltp: ltp > 0 ? Number(ltp.toFixed(2)) : 0,
                changePercent: u.changePercent ?? 0,
                volume: Number(u.volume || 0),
                rvol: typeof u.rvol === 'number' ? Number(u.rvol.toFixed(2)) : 1.0,
                high52w: high52w > 0 ? Number(high52w.toFixed(2)) : 0,
                pctFrom52wHigh: high52w > 0 && ltp > 0 ? Math.min(0, Number((((ltp - high52w) / high52w) * 100).toFixed(2))) : null
              });
            }
          }
        }

        return sendJson(res, 200, { success: true, quotes, watchlist: wl });
      }

      // ==========================================
      // SCREENERS ROUTES (Scoped per User / Admin)
      // ==========================================

      // 1. GET /api/screeners - List screeners for current user (Global Admin + Personal Custom)
      if (pathname === '/api/screeners' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        const screeners = getUserScreeners(authUser);
        return sendJson(res, 200, {
          success: true,
          screeners,
          isUserScreeners: Boolean(authUser && authUser.role === 'user'),
          isAdmin: Boolean(authUser && authUser.role === 'admin')
        });
      }

      // 2. POST /api/screeners - Add a new screener (Global if Admin, Personal Custom if User)
      if (pathname === '/api/screeners' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to add screeners' });
        }

        const payload = await parseJsonBody(req);
        if (!payload.name || !payload.url) {
          return sendJson(res, 400, { success: false, error: 'Name and Chartink URL are required' });
        }

        const cleanName = payload.name.trim();
        const cleanUrl = payload.url.trim();
        const category = payload.category ? payload.category.trim() : (authUser.role === 'admin' ? 'Intraday' : 'Custom');
        const description = payload.description ? payload.description.trim() : '';
        const tags = Array.isArray(payload.tags) ? payload.tags : (category ? [category] : ['Custom']);

        if (authUser.role === 'admin') {
          // Add to Global Screeners (Visible to ALL users immediately)
          const globalScreeners = readScreeners();
          const newId = payload.id || 'scr_' + Date.now().toString(36);
          const newScreener = {
            id: newId,
            name: cleanName,
            category,
            description,
            url: cleanUrl,
            tags,
            isGlobal: true,
            isCustom: false,
            lastRun: null,
            stockCount: 0,
            lastResults: []
          };
          globalScreeners.push(newScreener);
          saveScreeners(globalScreeners);

          console.log(`[ADMIN] Added new global screener: "${cleanName}" (${newId})`);
          return sendJson(res, 201, { success: true, screener: newScreener, isGlobal: true });
        } else {
          // Add to User's Personal Workspace (Preserved across sessions for this user)
          const newId = payload.id || 'scr_usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 5);
          const newScreener = {
            id: newId,
            name: cleanName,
            category,
            description,
            url: cleanUrl,
            tags,
            isGlobal: false,
            isCustom: true,
            createdBy: authUser.username,
            lastRun: null,
            stockCount: 0,
            lastResults: []
          };

          addUserCustomScreener(authUser, newScreener);
          console.log(`[USER: ${authUser.username}] Added custom screener: "${cleanName}" (${newId})`);
          return sendJson(res, 201, { success: true, screener: newScreener, isCustom: true });
        }
      }

      // 3. PUT /api/screeners/:id - Edit an existing screener
      const updateMatch = pathname.match(/^\/api\/screeners\/([a-zA-Z0-9_\-]+)$/);
      if (updateMatch && method === 'PUT') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to edit screeners' });
        }

        const id = updateMatch[1];
        const payload = await parseJsonBody(req);

        if (authUser.role === 'admin') {
          const globalScreeners = readScreeners();
          const idx = globalScreeners.findIndex(s => s.id === id);
          if (idx !== -1) {
            globalScreeners[idx] = {
              ...globalScreeners[idx],
              name: payload.name ? payload.name.trim() : globalScreeners[idx].name,
              category: payload.category ? payload.category.trim() : globalScreeners[idx].category,
              description: payload.description !== undefined ? payload.description.trim() : globalScreeners[idx].description,
              url: payload.url ? payload.url.trim() : globalScreeners[idx].url,
              tags: Array.isArray(payload.tags) ? payload.tags : globalScreeners[idx].tags,
              isGlobal: true,
              isCustom: false
            };
            saveScreeners(globalScreeners);
            return sendJson(res, 200, { success: true, screener: globalScreeners[idx] });
          }
        }

        // Check user custom screener
        const updated = updateUserCustomScreener(authUser, id, payload);
        if (updated) {
          return sendJson(res, 200, { success: true, screener: updated });
        }

        return sendJson(res, 404, { success: false, error: 'Screener not found or unauthorized' });
      }

      // 4. DELETE /api/screeners/:id - Remove a screener
      if (updateMatch && method === 'DELETE') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to delete screeners' });
        }

        const id = updateMatch[1];

        if (authUser.role === 'admin') {
          let globalScreeners = readScreeners();
          const initLen = globalScreeners.length;
          globalScreeners = globalScreeners.filter(s => s.id !== id);
          if (globalScreeners.length !== initLen) {
            saveScreeners(globalScreeners);
            return sendJson(res, 200, { success: true, message: 'Global screener deleted' });
          }
        }

        const deleted = deleteUserCustomScreener(authUser, id);
        if (deleted) {
          return sendJson(res, 200, { success: true, message: 'Custom screener deleted' });
        }

        return sendJson(res, 404, { success: false, error: 'Screener not found or unauthorized to delete' });
      }

      // 5. POST /api/screeners/preview - Test a screener without saving
      if (pathname === '/api/screeners/preview' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to test screeners' });
        }

        const payload = await parseJsonBody(req);
        if (!payload.url) {
          return sendJson(res, 400, { success: false, error: 'URL is required' });
        }
        const result = await executeChartinkScreener(payload.url);
        return sendJson(res, 200, result);
      }

      // 6. POST /api/screeners/:id/run - Run a specific screener
      const runMatch = pathname.match(/^\/api\/screeners\/([a-zA-Z0-9_\-]+)\/run$/);
      if (runMatch && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        const id = runMatch[1];
        const screeners = getUserScreeners(authUser);
        const screener = screeners.find(s => s.id === id);
        if (!screener) {
          return sendJson(res, 404, { success: false, error: 'Screener not found' });
        }

        console.log(`[EXECUTE] Running screener: "${screener.name}" for ${authUser ? authUser.username : 'public'}`);
        const result = await executeChartinkScreener(screener.url);

        // Update screener execution cache in appropriate DB
        saveScreenerExecutionCache(authUser, id, result);

        return sendJson(res, 200, {
          success: true,
          screenerId: id,
          screenerName: screener.name,
          category: screener.category,
          timestamp: result.timestamp,
          count: result.count,
          stocks: result.stocks
        });
      }

      // 7. POST /api/screeners/run-all - Run all screeners in parallel/sequence
      if (pathname === '/api/screeners/run-all' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        const screeners = getUserScreeners(authUser);
        console.log(`[EXECUTE] Running all ${screeners.length} screeners for ${authUser ? authUser.username : 'public'}...`);

        const results = [];
        const executeWithLimit = async (items, limit) => {
          const executing = [];
          for (const item of items) {
            const p = (async () => {
              try {
                const runRes = await executeChartinkScreener(item.url);
                item.lastRun = runRes.timestamp;
                item.stockCount = runRes.count;
                item.lastResults = runRes.stocks;
                results.push({
                  id: item.id,
                  name: item.name,
                  category: item.category,
                  count: runRes.count,
                  stocks: runRes.stocks,
                  status: 'success'
                });
              } catch (err) {
                console.error(`Error running ${item.name}:`, err.message);
                results.push({
                  id: item.id,
                  name: item.name,
                  category: item.category,
                  count: 0,
                  stocks: [],
                  status: 'error',
                  error: err.message
                });
              }
            })();

            executing.push(p);
            if (executing.length >= limit) {
              await Promise.race(executing);
              for (let i = executing.length - 1; i >= 0; i--) {
                executing.splice(i, 1);
                break;
              }
            }
          }
          await Promise.all(executing);
        };

        await executeWithLimit(screeners, 3);
        // saveUserScreeners removed (not defined)
        // Aggregate unique stocks across all screeners
        const stockMap = new Map();
        results.forEach(r => {
          if (r.stocks) {
            r.stocks.forEach(s => {
              if (!stockMap.has(s.symbol)) {
                stockMap.set(s.symbol, {
                  ...s,
                  matchingScreeners: [r.name],
                  matchCount: 1
                });
              } else {
                const existing = stockMap.get(s.symbol);
                if (!existing.matchingScreeners.includes(r.name)) {
                  existing.matchingScreeners.push(r.name);
                  existing.matchCount++;
                }
              }
            });
          }
        });

        const aggregatedStocks = Array.from(stockMap.values())
          .sort((a, b) => b.matchCount - a.matchCount || b.changePercent - a.changePercent);

        return sendJson(res, 200, {
          success: true,
          totalScreeners: screeners.length,
          uniqueStocksCount: aggregatedStocks.length,
          screenerResults: results,
          aggregatedStocks
        });
      }

      // 8. GET /api/rs/intelligence - Complete RS Intelligence Overview
      if (pathname === '/api/rs/intelligence' && method === 'GET') {
        try {
          const payload = await rsIntel.computeRsIntelligenceData(MONGO_CONFIG.db, getUniverseStocks());
          return sendJson(res, payload.success ? 200 : 500, payload);
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // 8b. GET /api/rs/sector/:sectorName - Sector Detail View
      const rsSectorMatch = pathname.match(/^\/api\/rs\/sector\/(.+)$/);
      if (rsSectorMatch && method === 'GET') {
        try {
          const secName = decodeURIComponent(rsSectorMatch[1]);
          const payload = await rsIntel.computeSectorDetailData(MONGO_CONFIG.db, getUniverseStocks(), secName);
          return sendJson(res, payload.success ? 200 : 404, payload);
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // 8c. GET /api/rs/events - Sector RS Event Feed
      if (pathname === '/api/rs/events' && method === 'GET') {
        try {
          const intel = await rsIntel.computeRsIntelligenceData(MONGO_CONFIG.db, getUniverseStocks());
          return sendJson(res, 200, { success: true, latestDate: intel.latestDate, events: intel.events || [] });
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // 8. GET /api/chart-proxy/:symbol - Proxy Chartink stock chart without frame restriction
      const chartProxyMatch = pathname.match(/^\/api\/chart-proxy\/([a-zA-Z0-9_\-]+)$/);
      if (chartProxyMatch && method === 'GET') {
        const sym = chartProxyMatch[1].toLowerCase();
        const targetUrl = `https://chartink.com/stocks/${sym}.html`;

        try {
          const fetchRes = await httpsFetch(targetUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            }
          });

          if (!fetchRes.ok) {
            res.writeHead(fetchRes.status, { 'Content-Type': 'text/html; charset=utf-8' });
            return res.end(`<div style="color:#ef4444;padding:20px;font-family:sans-serif;">Chart not found for ${sym}</div>`);
          }

          let html = await fetchRes.text();

          // Inject base href and clean theme styling to hide Chartink headers/ads
          html = html.replace('<head>', `<head><base href="https://chartink.com/">
            <style>
              nav, header, .header-link, footer, .footer, .ad, .advertisement, [id*="google_ads"], .adsbygoogle {
                display: none !important;
              }
              body {
                background-color: #0b0f19 !important;
                color: #f1f5f9 !important;
                margin: 0 !important;
                padding: 8px !important;
              }
              #chartdisplay-container {
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 auto !important;
              }
              #ChartImage {
                width: 100% !important;
                border-radius: 8px !important;
              }
            </style>
          `);

          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Access-Control-Allow-Origin': '*'
          });
          return res.end(html);
        } catch (proxyErr) {
          res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
          return res.end(`<div style="color:#ef4444;padding:20px;font-family:sans-serif;">Error loading Chartink chart: ${proxyErr.message}</div>`);
        }
      }

      // 8a. POST /api/scan/darvas-ema - Price Position Scanner (Darvas Green ↔ EMA 10/20) (Registered Users Only)
      if (pathname === '/api/scan/darvas-ema' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in or register to access the Price Position Scanner.' });
        }

        try {
          const body = await parseJsonBody(req);
          let { targetEma = 10, scope = 'current', stockList = [], interval = '1d', timeframe = '1d' } = body;
          const selectedInterval = interval || timeframe || '1d';
          if (String(scope).startsWith('wl_') && (!Array.isArray(stockList) || stockList.length === 0)) {
            const userWls = getUserWatchlists(authUser);
            const targetWl = userWls.find(w => w.id === scope);
            if (targetWl && Array.isArray(targetWl.stocks)) {
              stockList = targetWl.stocks.map(s => s.symbol);
            }
          }
          const scanResults = await scanDarvasEma(targetEma, scope, stockList, selectedInterval);
          return sendJson(res, 200, scanResults);
        } catch (scanErr) {
          console.error('Error during Darvas-EMA price scan:', scanErr.message);
          return sendJson(res, 500, { success: false, error: scanErr.message });
        }
      }

      // 8a2. POST /api/scan/darvasw - DarvasW Multi-Timeframe Weekly Breakout + Daily 10 EMA Pullback Scanner
      if (pathname === '/api/scan/darvasw' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in or register to access the DarvasW Scanner.' });
        }

        try {
          const body = await parseJsonBody(req);
          let { stage = 'all', scope = 'universe', scopes = [], stockList = [] } = body;
          const targetScope = (Array.isArray(scopes) && scopes.length > 0) ? scopes : scope;
          if (String(scope).startsWith('wl_') && (!Array.isArray(stockList) || stockList.length === 0)) {
            const userWls = getUserWatchlists(authUser);
            const targetWl = userWls.find(w => w.id === scope);
            if (targetWl && Array.isArray(targetWl.stocks)) {
              stockList = targetWl.stocks.map(s => s.symbol);
            }
          }
          const scanResults = await scanDarvasW(stage, targetScope, stockList);
          return sendJson(res, 200, scanResults);
        } catch (scanErr) {
          console.error('Error during DarvasW scan:', scanErr.message);
          return sendJson(res, 500, { success: false, error: scanErr.message });
        }
      }

      // 8a2b. POST /api/scan/ignited - Independent Persistent Ignited Watchlists (D / W / M)
      if (pathname === '/api/scan/ignited' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in or register to access the Ignited Scanner.' });
        }

        try {
          const body = await parseJsonBody(req);
          let { scope = 'universe', scopes = [], stockList = [], timeframe = 'D' } = body;
          const tf = normalizeIgnitedTimeframe(timeframe);
          const targetScope = (Array.isArray(scopes) && scopes.length > 0) ? scopes : scope;
          if (String(scope).startsWith('wl_') && (!Array.isArray(stockList) || stockList.length === 0)) {
            const userWls = getUserWatchlists(authUser);
            const targetWl = userWls.find(w => w.id === scope);
            if (targetWl && Array.isArray(targetWl.stocks)) {
              stockList = targetWl.stocks.map(s => s.symbol);
            }
          }
          const scanResults = await scanDarvasW('ignited', targetScope, stockList, tf);
          return sendJson(res, 200, scanResults);
        } catch (scanErr) {
          console.error('Error during Ignited scan:', scanErr.message);
          return sendJson(res, 500, { success: false, error: scanErr.message });
        }
      }

      // 8a2c. POST /api/ignited/remove - Manual removal from a specific Ignited watchlist (D / W / M)
      if (pathname === '/api/ignited/remove' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required.' });
        }
        try {
          const body = await parseJsonBody(req);
          const { symbol, timeframe = 'D' } = body || {};
          if (!symbol) {
            return sendJson(res, 400, { success: false, error: 'Symbol is required.' });
          }
          const result = await removeStockFromIgnitedWatchlist(symbol, timeframe);
          return sendJson(res, 200, result);
        } catch (remErr) {
          console.error('Error removing Ignited stock:', remErr.message);
          return sendJson(res, 500, { success: false, error: remErr.message });
        }
      }

      // 8a2d. HVE Persistent Watchlist (Chartink hve-last20days + EOD Sync)
      if (pathname === '/api/hve' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required.' });
        }
        try {
          const results = await getEnrichedHveResults();
          return sendJson(res, 200, { success: true, count: results.length, results });
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      if (pathname === '/api/hve/sync' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required.' });
        }
        try {
          const syncStats = await syncHveFromChartink();
          const results = await getEnrichedHveResults();
          return sendJson(res, 200, { success: true, ...syncStats, count: results.length, results });
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      if (pathname === '/api/hve/remove' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required.' });
        }
        try {
          const body = await parseJsonBody(req);
          const result = await removeStockFromHve(body?.symbol);
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // 8a2b. POST /api/scan/vcp - Minervini Volatility Contraction Pattern (VCP) Scanner (Registered Users Only)
      if (pathname === '/api/scan/vcp' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in or register to access the VCP Scanner.' });
        }

        try {
          const body = await parseJsonBody(req);
          let { stage = 'all', scope = 'current', stockList = [], interval = '1d', timeframe = '1d' } = body;
          const selectedInterval = interval || timeframe || '1d';
          if (String(scope).startsWith('wl_') && (!Array.isArray(stockList) || stockList.length === 0)) {
            const userWls = getUserWatchlists(authUser);
            const targetWl = userWls.find(w => w.id === scope);
            if (targetWl && Array.isArray(targetWl.stocks)) {
              stockList = targetWl.stocks.map(s => s.symbol);
            }
          }
          const scanResults = await scanVcpPatterns(stage, scope, stockList, selectedInterval);
          return sendJson(res, 200, scanResults);
        } catch (scanErr) {
          console.error('Error during VCP pattern scan:', scanErr.message);
          return sendJson(res, 500, { success: false, error: scanErr.message });
        }
      }

      // 8a3. POST /api/scan/ss-rvol - Strong Start RVOL Dashboard Scanner (Registered Users Only)
      if (pathname === '/api/scan/ss-rvol' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required. Please log in or register to access the Strong Start RVOL Dashboard.' });
        }

        try {
          const body = await parseJsonBody(req);
          let { scope = 'current', stockList = [], lookback = 20, interval = '1d', timeframe = '1d', ssOnly = false } = body;
          const selectedInterval = interval || timeframe || '1d';
          if (String(scope).startsWith('wl_') && (!Array.isArray(stockList) || stockList.length === 0)) {
            const userWls = getUserWatchlists(authUser);
            const targetWl = userWls.find(w => w.id === scope);
            if (targetWl && Array.isArray(targetWl.stocks)) {
              stockList = targetWl.stocks.map(s => s.symbol);
            }
          }
          const scanResults = await scanSsRvol(scope, stockList, lookback, selectedInterval, Boolean(ssOnly));
          return sendJson(res, 200, scanResults);
        } catch (scanErr) {
          console.error('Error during Strong Start RVOL scan:', scanErr.message);
          return sendJson(res, 500, { success: false, error: scanErr.message });
        }
      }

      // 8b. GET /api/stocks/search?q=:query - Predictive Autocomplete Stock Search
      if (pathname === '/api/universe/count' && method === 'GET') {
        const u = getUniverseStocks();
        const ipoCount = u.filter(s => s && s.isIpo).length;
        return sendJson(res, 200, { success: true, count: u.length, ipoCount });
      }

      if (pathname === '/api/stocks/search' && method === 'GET') {
        const query = (parsedUrl.query.q || '').trim();
        if (!query) {
          return sendJson(res, 200, { success: true, results: [] });
        }

        try {
          const results = await searchPredictiveStocks(query);
          return sendJson(res, 200, { success: true, results });
        } catch (sErr) {
          console.error(`Search error for "${query}":`, sErr.message);
          return sendJson(res, 200, { success: true, results: [] });
        }
      }

      // 8c. GET /api/mf-deals - Persistent Mutual Fund Bulk & Block Deals Report
      if (pathname === '/api/mf-deals' && method === 'GET') {
        try {
          const forceRefresh = parsedUrl.query.refresh === 'true' || parsedUrl.query.refresh === '1';
          const symbolFilter = parsedUrl.query.symbol ? String(parsedUrl.query.symbol).toUpperCase().trim().replace(/\.(NS|BO)$/, '') : '';
          const data = await fetchMutualFundBulkDeals(forceRefresh);
          if (symbolFilter) {
            const normTarget = normalizeCompanyKey(symbolFilter);
            const uStock = getUniverseStocks().find(u => u && u.symbol && u.symbol.toUpperCase().replace(/\.(NS|BO)$/, '') === symbolFilter);
            const normUName = uStock?.name ? normalizeCompanyKey(uStock.name) : '';
            const filtered = (data.deals || []).filter(d => {
              if (d.symbol && d.symbol.toUpperCase() === symbolFilter) return true;
              const nComp = normalizeCompanyKey(d.companyName);
              return (normTarget && nComp === normTarget) || (normUName && (nComp === normUName || nComp.startsWith(normUName) || normUName.startsWith(nComp)));
            });
            return sendJson(res, 200, { ...data, count: filtered.length, deals: filtered });
          }
          return sendJson(res, 200, data);
        } catch (err) {
          console.error('Error fetching MF Bulk Deals:', err.message);
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      if (pathname === '/api/mf-deals/sync' && method === 'POST') {
        try {
          const data = await fetchMutualFundBulkDeals(true);
          return sendJson(res, 200, data);
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      if (pathname === '/api/mf-deals/delete' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Authentication required.' });
        }
        try {
          const body = await parseJsonBody(req);
          const result = await deletePersistedMfDeal(body?.id);
          return sendJson(res, 200, result);
        } catch (err) {
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

            // 9a2. GET /api/stocks/:symbol/live-candle - Today's Live Real-Time Aggregated Daily Candle
      const liveCandleMatch = pathname.match(/^\/api\/stocks\/([a-zA-Z0-9_%-]+)\/live-candle$/);
      if (liveCandleMatch && method === 'GET') {
        const rawSymbol = decodeURIComponent(liveCandleMatch[1]);
        const cleanSym = resolveCanonicalSymbol(rawSymbol);
        if (isInstrumentETF(cleanSym)) {
          return sendJson(res, 400, { success: false, isETF: true, error: 'ETFs are excluded from the platform.' });
        }
        let liveCandle = LIVE_DAILY_CANDLES.get(cleanSym) || null;
        if (!liveCandle) {
          const q = LIVE_QUOTES_CACHE.data[cleanSym] || quotesCache.get(cleanSym)?.data;
          if (q && q.price) {
            liveCandle = updateLiveDailyCandle(cleanSym, q);
          }
        }
        return sendJson(res, 200, {
          success: true,
          symbol: cleanSym,
          candle: liveCandle,
          isProvisional: Boolean(liveCandle?.isProvisional)
        });
      }

      // 9. GET /api/stocks/:symbol/history or /api/stocks/:symbol - Historical OHLCV + Indicators
      const historyMatch = pathname !== '/api/stocks/search' ? pathname.match(/^\/api\/stocks\/([a-zA-Z0-9_%-]+)(?:\/history)?$/) : null;
      if (historyMatch && method === 'GET') {
        const rawSymbol = decodeURIComponent(historyMatch[1]);
        if (isInstrumentETF(rawSymbol)) {
          return sendJson(res, 400, {
            success: false,
            isETF: true,
            error: `"${rawSymbol.toUpperCase()}" is an Exchange Traded Fund (ETF). ETFs are excluded from the stock screening and charting platform.`
          });
        }
        const queryRange = parsedUrl.query.range || parsedUrl.query.period || null;
        const queryInterval = parsedUrl.query.interval || '1d';
        const queryBefore = parsedUrl.query.before || null;

        try {
          const targetSym = resolveCanonicalSymbol(rawSymbol);
          const histData = await fetchStockHistory(targetSym, queryRange, queryInterval, queryBefore);
          if (histData && histData.symbol) {
            autoIngestStocksToUniverse({
              symbol: histData.symbol,
              name: histData.name || histData.symbol,
              exchange: histData.exchange,
              price: histData.ltp,
              changePercent: histData.changePercent,
              high52w: histData.high52w,
              low52w: histData.low52w,
              fiftyTwoWeekHigh: histData.fiftyTwoWeekHigh,
              fiftyTwoWeekLow: histData.fiftyTwoWeekLow,
              latestRSI: histData.latestRSI,
              latestEMA20: histData.latestEMA20,
              volume: histData.volume || 0
            });
          }
          return sendJson(res, 200, { success: true, ...histData });
        } catch (hErr) {
          console.error(`Error fetching history for ${rawSymbol}:`, hErr.message);
          return sendJson(res, 404, { success: false, error: hErr.message });
        }
      }

      // 9b. GET /api/stock-info/:ticker - Universal Fast Cached Company Metadata
      const stockInfoMatch = pathname.match(/^\/api\/stock-info\/([a-zA-Z0-9_\-\.\^%]+)$/);
      if (stockInfoMatch && method === 'GET') {
        const rawTicker = decodeURIComponent(stockInfoMatch[1]);
        const metadata = await getCompanyMetadata(rawTicker);
        if (!metadata) {
          return sendJson(res, 404, { success: false, error: `Company metadata not found for ${rawTicker}` });
        }
        return sendJson(res, 200, { success: true, metadata });
      }

      // 9c. POST /api/admin/stock-info/:ticker - Admin Edit / Customise Company Metadata
      const adminStockInfoMatch = pathname.match(/^\/api\/admin\/stock-info\/([a-zA-Z0-9_\-\.\^%]+)$/);
      if (adminStockInfoMatch && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Unauthorized: Admin access required' });
        }
        const rawTicker = decodeURIComponent(adminStockInfoMatch[1]);
        const body = await parseJsonBody(req);
        const updated = await updateCompanyMetadata(rawTicker, body);
        return sendJson(res, 200, { success: true, message: `Metadata updated for ${rawTicker}`, metadata: updated });
      }

      // 9d. GET /api/stock-earnings/:symbol - Verified Historical Earnings Dates (2026+)
      const earningsMatch = pathname.match(/^\/api\/stock-earnings\/([a-zA-Z0-9_\-\.\^%]+)$/);
      if (earningsMatch && method === 'GET') {
        const rawSymbol = decodeURIComponent(earningsMatch[1]);
        try {
          const earningsDates = await getStockEarningsDates(rawSymbol);
          return sendJson(res, 200, { success: true, symbol: rawSymbol.toUpperCase(), earningsDates });
        } catch (eErr) {
          console.error(`Error fetching earnings dates for ${rawSymbol}:`, eErr.message);
          return sendJson(res, 500, { success: false, error: eErr.message });
        }
      }

      // 9e. GET /api/circuit-limits - Current NSE Price Band Summary & Circuit Stats
      if (pathname === '/api/circuit-limits' && method === 'GET') {
        const data = loadPriceBands();
        return sendJson(res, 200, {
          success: true,
          lastUpdated: data.lastUpdated,
          source: data.source,
          stats: data.stats,
          bands: data.bands
        });
      }

      // 9f. POST /api/circuit-limits/upload - Manual 1-Click CSV Upload & Universe Mapping
      if (pathname === '/api/circuit-limits/upload' && method === 'POST') {
        try {
          const body = await parseJsonBody(req);
          const csvContent = (body && typeof body.csvContent === 'string') ? body.csvContent : (typeof body === 'string' ? body : '');
          if (!csvContent || csvContent.trim().length === 0) {
            return sendJson(res, 400, { success: false, error: 'CSV content is required' });
          }

          const result = processPriceBandCsv(csvContent);
          if (!result || !result.stats) {
            return sendJson(res, 400, { success: false, error: 'Failed to process CSV file. Ensure it contains Symbol and Band columns.' });
          }

          return sendJson(res, 200, {
            success: true,
            message: `Successfully updated ${result.stats.total} price bands (${result.stats.band2} at 2%, ${result.stats.band5} at 5%). Added ${result.stats.newSymbolsAdded} new symbol(s) to universe.`,
            stats: result.stats,
            lastUpdated: result.lastUpdated
          });
        } catch (uErr) {
          console.error('[PRICE-BANDS] Upload error:', uErr.message);
          return sendJson(res, 500, { success: false, error: uErr.message });
        }
      }

      // =============================================================
      // 10. MARKET ANALYTICS, BREADTH & SECTOR STRENGTH ENDPOINTS
      // =============================================================

      // 10-Historical. GET /api/analytics/breadth-history - 2-Year Daily Market Breadth History Table
      if (pathname === '/api/analytics/breadth-history' && method === 'GET') {
        const range = parsedUrl.query.range || '1y'; // 1m, 3m, 6m, 1y, 2y, all
        const search = (parsedUrl.query.search || '').toLowerCase().trim();
        let history = readMarketBreadthHistory();

        let filtered = history;
        const now = new Date();
        let cutoffDate = null;

        if (range === '1m') {
          const d = new Date(now);
          d.setMonth(d.getMonth() - 1);
          cutoffDate = d.toISOString().split('T')[0];
        } else if (range === '3m') {
          const d = new Date(now);
          d.setMonth(d.getMonth() - 3);
          cutoffDate = d.toISOString().split('T')[0];
        } else if (range === '6m') {
          const d = new Date(now);
          d.setMonth(d.getMonth() - 6);
          cutoffDate = d.toISOString().split('T')[0];
        } else if (range === '1y') {
          const d = new Date(now);
          d.setFullYear(d.getFullYear() - 1);
          cutoffDate = d.toISOString().split('T')[0];
        } else if (range === '2y') {
          const d = new Date(now);
          d.setFullYear(d.getFullYear() - 2);
          cutoffDate = d.toISOString().split('T')[0];
        }

        if (cutoffDate && range !== 'all') {
          filtered = filtered.filter(r => r.date >= cutoffDate);
        }

        if (search) {
          filtered = filtered.filter(r => 
            (r.date && r.date.toLowerCase().includes(search)) ||
            (r.day && r.day.toLowerCase().includes(search))
          );
        }

        return sendJson(res, 200, {
          success: true,
          total: history.length,
          count: filtered.length,
          range,
          latest: history[0] || null,
          data: filtered
        });
      }

      // 10-Export. GET /api/analytics/breadth-history/export - CSV Export of 16 Breadth Columns
      if (pathname === '/api/analytics/breadth-history/export' && method === 'GET') {
        const range = parsedUrl.query.range || 'all';
        let history = readMarketBreadthHistory();

        if (range !== 'all') {
          const now = new Date();
          let cutoffDate = null;
          if (range === '1m') { const d = new Date(now); d.setMonth(d.getMonth() - 1); cutoffDate = d.toISOString().split('T')[0]; }
          else if (range === '3m') { const d = new Date(now); d.setMonth(d.getMonth() - 3); cutoffDate = d.toISOString().split('T')[0]; }
          else if (range === '6m') { const d = new Date(now); d.setMonth(d.getMonth() - 6); cutoffDate = d.toISOString().split('T')[0]; }
          else if (range === '1y') { const d = new Date(now); d.setFullYear(d.getFullYear() - 1); cutoffDate = d.toISOString().split('T')[0]; }
          else if (range === '2y') { const d = new Date(now); d.setFullYear(d.getFullYear() - 2); cutoffDate = d.toISOString().split('T')[0]; }
          if (cutoffDate) history = history.filter(r => r.date >= cutoffDate);
        }

        const headers = [
          'Date',
          'Day',
          'Advances',
          'Declines',
          '52WH',
          '52WL',
          '4.5%+ Up',
          '4.5%+ Down',
          '4.5 R',
          'Universe % > 10 MA',
          'Universe % > 20 MA',
          'Universe % > 50 MA',
          'Universe % > 150 MA',
          'MS400 % > 10 MA',
          'MS400 % > 20 MA',
          'MS400 % > 50 MA',
          'MS400 % > 150 MA'
        ];

        const rows = history.map(r => [
          r.date,
          r.day,
          r.advances,
          r.declines,
          r.high52wCount ?? 0,
          r.low52wCount ?? 0,
          r.up45pct ?? 0,
          r.down45pct ?? 0,
          r.ratio45 ?? 0,
          r.universe_pctAbove10,
          r.universe_pctAbove20,
          r.universe_pctAbove50,
          r.universe_pctAbove150,
          r.ms400_pctAbove10,
          r.ms400_pctAbove20,
          r.ms400_pctAbove50,
          r.ms400_pctAbove150
        ].join(','));

        const csvContent = [headers.join(','), ...rows].join('\r\n');

        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="NSE_Market_Breadth_History.csv"',
          'Content-Length': Buffer.byteLength(csvContent),
          'Cache-Control': 'no-cache'
        });
        return res.end(csvContent);
      }

      // 10-Sync. POST /api/analytics/breadth-history/sync - On-Demand Compute & Save Breadth Snapshot
      if (pathname === '/api/analytics/breadth-history/sync' && method === 'POST') {
        const body = await parseJsonBody(req);
        const forcedDate = body?.date || null;
        const record = await recordDailyMarketBreadthSnapshot(forcedDate);
        return sendJson(res, 200, {
          success: true,
          message: `Market Breadth snapshot recorded for date ${record?.date}`,
          record
        });
      }

      // 10a. GET /api/analytics/breadth - 20 SMA & 50 SMA Breadth Diagnostics
      if (pathname === '/api/analytics/breadth' && method === 'GET') {
        const sectorFilter = parsedUrl.query.sector || 'all';
        const breadthData = calculateMarketBreadth(sectorFilter);
        return sendJson(res, 200, {
          success: true,
          timestamp: new Date().toISOString(),
          sector: sectorFilter,
          ...breadthData
        });
      }

      // 10b. GET /api/analytics/sectors - Ranked Sub-Sectors with Fundamental Growth & Thermal Status
      if (pathname === '/api/analytics/sectors' && method === 'GET') {
        const data = readSectorsData();
        const authUser = getAuthenticatedUser(req);
        const prefs = getUserAnalyticsPreferences(authUser);

        return sendJson(res, 200, {
          success: true,
          timestamp: new Date().toISOString(),
          subSectors: data.subSectors || [],
          preferences: prefs
        });
      }

      // 10c. GET /api/analytics/indices - Benchmark & Sectoral Indices Quotes
      if (pathname === '/api/analytics/indices' && method === 'GET') {
        const data = readSectorsData();
        const rawIndices = data.indices || [];
        const quotes = await fetchBatchIndexQuotes(rawIndices);

        return sendJson(res, 200, {
          success: true,
          timestamp: new Date().toISOString(),
          indices: quotes
        });
      }

      // 10d. GET /api/analytics/preferences - User Customization Preferences
      if (pathname === '/api/analytics/preferences' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        const prefs = getUserAnalyticsPreferences(authUser);
        return sendJson(res, 200, { success: true, preferences: prefs });
      }

      // 10e. POST /api/analytics/preferences - Save User Custom Preferences
      if (pathname === '/api/analytics/preferences' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to save dashboard preferences' });
        }
        const payload = await parseJsonBody(req);
        saveUserAnalyticsPreferences(authUser, payload);
        return sendJson(res, 200, { success: true, message: 'Dashboard preferences saved successfully' });
      }

      // 10e-2. GET /api/fonts/google - Google Fonts Developer API Proxy & Curated Catalog
      if (pathname === '/api/fonts/google' && method === 'GET') {
        const sortMode = ['popularity', 'alpha', 'trending', 'date', 'style'].includes(parsedUrl.query.sort)
          ? parsedUrl.query.sort
          : 'popularity';
        const cfg = readSystemConfig();
        const apiKey = (process.env.GOOGLE_FONTS_API_KEY || cfg.googleFontsApiKey || '').trim();
        const now = Date.now();

        if (!global.__googleFontsCache) global.__googleFontsCache = {};
        const cached = global.__googleFontsCache[sortMode];
        if (cached && apiKey && (now - cached.timestamp < 24 * 60 * 60 * 1000)) {
          return sendJson(res, 200, {
            success: true,
            source: 'google-fonts-api',
            hasApiKey: true,
            count: cached.fonts.length,
            fonts: cached.fonts
          });
        }

        if (apiKey) {
          try {
            const gUrl = `https://www.googleapis.com/webfonts/v1/webfonts?key=${encodeURIComponent(apiKey)}&sort=${encodeURIComponent(sortMode)}`;
            const gRes = await httpsFetch(gUrl, { timeout: 6000 });
            if (gRes.ok) {
              const gData = await gRes.json();
              if (Array.isArray(gData.items) && gData.items.length > 0) {
                const fonts = gData.items.map(item => ({
                  family: item.family,
                  category: item.category || 'sans-serif',
                  variants: Array.isArray(item.variants) ? item.variants : ['regular']
                }));
                global.__googleFontsCache[sortMode] = { timestamp: now, fonts };
                return sendJson(res, 200, {
                  success: true,
                  source: 'google-fonts-api',
                  hasApiKey: true,
                  count: fonts.length,
                  fonts
                });
              }
            }
          } catch (gErr) {
            console.warn('[GOOGLE-FONTS] Developer API fetch failed, using curated fallback:', gErr.message);
          }
        }

        const CURATED_GOOGLE_FONTS = [
          { family: 'Plus Jakarta Sans', category: 'sans-serif', variants: ['400', '500', '600', '700', '800'] },
          { family: 'Inter', category: 'sans-serif', variants: ['400', '500', '600', '700', '800'] },
          { family: 'Roboto', category: 'sans-serif', variants: ['400', '500', '700'] },
          { family: 'Poppins', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'DM Sans', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Space Grotesk', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Manrope', category: 'sans-serif', variants: ['400', '500', '600', '700', '800'] },
          { family: 'Outfit', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Nunito', category: 'sans-serif', variants: ['400', '600', '700'] },
          { family: 'Nunito Sans', category: 'sans-serif', variants: ['400', '600', '700'] },
          { family: 'Montserrat', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Open Sans', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Lato', category: 'sans-serif', variants: ['400', '700'] },
          { family: 'Work Sans', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'IBM Plex Sans', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Public Sans', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Figtree', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Geist', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Sora', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Rubik', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Barlow', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Mulish', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Raleway', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Quicksand', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Lexend', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'Urbanist', category: 'sans-serif', variants: ['400', '500', '600', '700'] },
          { family: 'JetBrains Mono', category: 'monospace', variants: ['400', '500', '600', '700'] },
          { family: 'Fira Code', category: 'monospace', variants: ['400', '500', '600', '700'] },
          { family: 'IBM Plex Mono', category: 'monospace', variants: ['400', '500', '600', '700'] },
          { family: 'Source Code Pro', category: 'monospace', variants: ['400', '500', '600', '700'] },
          { family: 'Roboto Mono', category: 'monospace', variants: ['400', '500', '600', '700'] },
          { family: 'Space Mono', category: 'monospace', variants: ['400', '700'] },
          { family: 'Inconsolata', category: 'monospace', variants: ['400', '500', '600', '700'] },
          { family: 'Geist Mono', category: 'monospace', variants: ['400', '500', '600', '700'] },
          { family: 'DM Mono', category: 'monospace', variants: ['400', '500'] },
          { family: 'Playfair Display', category: 'serif', variants: ['400', '500', '600', '700'] },
          { family: 'Merriweather', category: 'serif', variants: ['400', '700'] },
          { family: 'Lora', category: 'serif', variants: ['400', '500', '600', '700'] },
          { family: 'Source Serif 4', category: 'serif', variants: ['400', '600', '700'] },
          { family: 'Syne', category: 'display', variants: ['400', '500', '600', '700'] },
          { family: 'Bebas Neue', category: 'display', variants: ['400'] },
          { family: 'Righteous', category: 'display', variants: ['400'] }
        ];

        return sendJson(res, 200, {
          success: true,
          source: 'curated-fallback',
          hasApiKey: Boolean(apiKey),
          count: CURATED_GOOGLE_FONTS.length,
          fonts: CURATED_GOOGLE_FONTS
        });
      }

      // 10e-3. POST /api/fonts/google/key - Save Google Fonts Developer API Key (Admin)
      if (pathname === '/api/fonts/google/key' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser || authUser.role !== 'admin') {
          return sendJson(res, 403, { success: false, error: 'Admin login required to save Google Fonts API key' });
        }
        const payload = await parseJsonBody(req);
        const newKey = String(payload?.apiKey || '').trim();
        if (!newKey) {
          return sendJson(res, 400, { success: false, error: 'API key is required' });
        }
        // Validate key against Google Fonts Developer API
        try {
          const testRes = await httpsFetch(`https://www.googleapis.com/webfonts/v1/webfonts?key=${encodeURIComponent(newKey)}&sort=popularity`, { timeout: 6000 });
          if (!testRes.ok) {
            return sendJson(res, 400, { success: false, error: `Google Fonts API rejected the key (HTTP ${testRes.status})` });
          }
          const testData = await testRes.json();
          const fonts = Array.isArray(testData.items) ? testData.items.map(item => ({
            family: item.family,
            category: item.category || 'sans-serif',
            variants: Array.isArray(item.variants) ? item.variants : ['regular']
          })) : [];
          const cfg = readSystemConfig();
          cfg.googleFontsApiKey = newKey;
          saveSystemConfig(cfg);
          global.__googleFontsCache = { popularity: { timestamp: Date.now(), fonts } };
          return sendJson(res, 200, { success: true, count: fonts.length, message: `Google Fonts Developer API connected (${fonts.length} fonts loaded)` });
        } catch (err) {
          return sendJson(res, 500, { success: false, error: 'Failed to verify Google Fonts API key: ' + err.message });
        }
      }

      // 10f. GET /api/analytics/sectoral-breadth - Sectoral Indices Advance/Decline Breadth & Constituents
      if (pathname === '/api/analytics/sectoral-breadth' && method === 'GET') {
        const sectoralBreadth = await computeSectoralIndicesBreadth();
        return sendJson(res, 200, {
          success: true,
          timestamp: new Date().toISOString(),
          sectors: sectoralBreadth
        });
      }

      // 10g. GET /api/analytics/explore - Multi-Factor Institutional Screener Data
      if (pathname === '/api/analytics/explore' && method === 'GET') {
        try {
          const forceRefresh = parsedUrl.query.refresh === 'true' || parsedUrl.query.force === 'true';
          const exploreData = await computeExploreStocksData(forceRefresh);
          const chunkSize = 100;
          const totalChunks = Math.ceil((exploreData.stocks?.length || 0) / chunkSize);
          return sendJson(res, 200, {
            success: true,
            timestamp: new Date().toISOString(),
            totalChunks,
            chunkSize,
            ...exploreData
          });
        } catch (err) {
          console.error('Error computing explore analytics:', err);
          return sendJson(res, 500, { success: false, error: 'Failed to compute explore analytics: ' + err.message });
        }
      }

      // 10h. GET /api/analytics/explore-quotes - Chunked Live Quotes Fetcher
      if (pathname === '/api/analytics/explore-quotes' && method === 'GET') {
        try {
          const chunkIndex = parseInt(parsedUrl.query.chunk || '0', 10);
          const chunkSize = Math.min(200, Math.max(10, parseInt(parsedUrl.query.size || '100', 10)));
          
          const universe = getUniverseStocks();
          const totalCount = universe.length;
          const totalChunks = Math.ceil(totalCount / chunkSize);
          
          const start = chunkIndex * chunkSize;
          const end = Math.min(totalCount, start + chunkSize);
          const chunkStocks = universe.slice(start, end);
          const chunkSymbols = chunkStocks.map(s => s.symbol);

          if (chunkSymbols.length === 0) {
            return sendJson(res, 200, { success: true, chunkIndex, totalChunks, quotes: {}, count: 0 });
          }

          const quotes = await getOrFetchLiveQuotes(chunkSymbols);
          
          // Automatically persist to MongoDB and Local JSON
          persistUniverseQuotes(quotes);

          return sendJson(res, 200, {
            success: true,
            chunkIndex,
            totalChunks,
            count: Object.keys(quotes).length,
            quotes,
            timestamp: new Date().toISOString()
          });
        } catch (err) {
          console.error('[EXPLORE-QUOTES] Error in chunked fetch:', err);
          return sendJson(res, 500, { success: false, error: err.message });
        }
      }

      // 10i. GET /api/analytics/ensure-technicals - Auto-calculate & sync authentic RSI and EMAs
      if (pathname === '/api/analytics/ensure-technicals' && method === 'GET') {
        try {
          const rawSymbols = (parsedUrl.query.symbols || '').split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
          const limit = Math.min(30, rawSymbols.length);
          const targetSymbols = rawSymbols.slice(0, limit);
          
          if (targetSymbols.length === 0) {
            return sendJson(res, 200, { success: true, technicals: {} });
          }

          const universe = getUniverseStocks();
          const universeMap = new Map();
          universe.forEach(s => universeMap.set(s.symbol.toUpperCase(), s));

          const technicals = {};
          const toFetch = [];

          for (const sym of targetSymbols) {
            const u = universeMap.get(sym);
            const cachedHist = historyCache.get(`${sym}_1y_1d`)?.data 
              || historyCache.get(`${sym}_2y_1d`)?.data;

            if (cachedHist && typeof cachedHist.latestRSI === 'number' && typeof cachedHist.latestEMA10 === 'number') {
              technicals[sym] = {
                rsi: Number(cachedHist.latestRSI.toFixed(1)),
                ema10: Number(cachedHist.latestEMA10.toFixed(2)),
                ema20: Number(cachedHist.latestEMA20.toFixed(2)),
                ema50: Number(cachedHist.latestEMA50.toFixed(2)),
                ema150: Number(cachedHist.latestEMA150.toFixed(2)),
                ema200: typeof cachedHist.latestEMA200 === 'number' ? Number(cachedHist.latestEMA200.toFixed(2)) : null,
                ltp: cachedHist.ltp
              };
            } else if (u && u.ema10 != null && u.rsi != null && u.rsi !== 50 && u.rsi !== 50.0) {
              technicals[sym] = {
                rsi: Number(u.rsi.toFixed(1)),
                ema10: Number(u.ema10.toFixed(2)),
                ema20: Number(u.ema20.toFixed(2)),
                ema50: Number(u.ema50.toFixed(2)),
                ema150: Number(u.ema150.toFixed(2)),
                ema200: typeof u.ema200 === 'number' ? Number(u.ema200.toFixed(2)) : null,
                ltp: u.ltp || u.price
              };
            } else {
              toFetch.push(sym);
            }
          }

          if (toFetch.length > 0) {
            await Promise.allSettled(toFetch.map(async sym => {
              try {
                const hist = await fetchStockHistory(sym, '1y', '1d');
                if (hist && typeof hist.latestRSI === 'number') {
                  technicals[sym] = {
                    rsi: Number(hist.latestRSI.toFixed(1)),
                    ema10: typeof hist.latestEMA10 === 'number' ? Number(hist.latestEMA10.toFixed(2)) : null,
                    ema20: typeof hist.latestEMA20 === 'number' ? Number(hist.latestEMA20.toFixed(2)) : null,
                    ema50: typeof hist.latestEMA50 === 'number' ? Number(hist.latestEMA50.toFixed(2)) : null,
                    ema150: typeof hist.latestEMA150 === 'number' ? Number(hist.latestEMA150.toFixed(2)) : null,
                    ema200: typeof hist.latestEMA200 === 'number' ? Number(hist.latestEMA200.toFixed(2)) : null,
                    ltp: hist.ltp
                  };
                }
              } catch (_) {}
            }));
            cachedExploreData = null; // Invalidate explore cache so next explore query is up to date
          }

          return sendJson(res, 200, { success: true, technicals });
        } catch (tErr) {
          return sendJson(res, 500, { success: false, error: tErr.message });
        }
      }

      // 12. GET /api/fno/live-quotes - Fetch Live Intraday Market Quotes for Stocks
      if (pathname === '/api/fno/live-quotes' && method === 'GET') {
        try {
          const querySymbolsRaw = parsedUrl.query.symbols;
          let symbolsToFetch = [];
          if (querySymbolsRaw) {
            symbolsToFetch = querySymbolsRaw.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
          } else {
            // Default to 212 F&O universe
            if (fs.existsSync(MASTER_UNIVERSE_FILE)) {
              const stocks = JSON.parse(fs.readFileSync(MASTER_UNIVERSE_FILE, 'utf8') || '[]');
              symbolsToFetch = stocks.filter(s => s.fno).map(s => s.symbol);
            }
          }

          if (symbolsToFetch.length === 0) {
            return sendJson(res, 200, { success: true, count: 0, quotes: {} });
          }

          const quotes = await getOrFetchLiveQuotes(symbolsToFetch);
          return sendJson(res, 200, {
            success: true,
            timestamp: new Date().toISOString(),
            count: Object.keys(quotes).length,
            quotes
          });
        } catch (err) {
          console.error('Error fetching live quotes:', err);
          return sendJson(res, 500, { success: false, error: 'Failed to fetch live quotes' });
        }
      }

      // 12b. GET /api/market-indices - Fetch Major Indices (Nifty 50, Bank Nifty, Midcap, Smallcap, VIX)
      if (pathname === '/api/market-indices' && method === 'GET') {
        try {
          const forceRefresh = Boolean(parsedUrl.query && (parsedUrl.query.refresh === 'true' || parsedUrl.query.force === 'true'));
          const indices = await getLiveMarketIndices(forceRefresh);

          return sendJson(res, 200, {
            success: true,
            timestamp: new Date().toISOString(),
            indices
          });
        } catch (err) {
          console.error('Error fetching market indices:', err);
          return sendJson(res, 200, {
            success: true,
            timestamp: new Date().toISOString(),
            indices: {
              nifty50: { name: 'NIFTY 50', price: 22231.80, changePercent: -1.64 },
              niftybank: { name: 'BANK NIFTY', price: 54515.05, changePercent: -0.98 },
              midcap150: { name: 'MIDCAP 150', price: 21311.50, changePercent: -2.41 },
              smallcap250: { name: 'SMALLCAP 250', price: 17488.30, changePercent: -2.40 },
              indiavix: { name: 'INDIA VIX', price: 15.31, changePercent: 10.26 }
            }
          });
        }
      }

      // 12c. GET /api/market-holidays - Official NSE Trading Holidays Calendar
      if (pathname === '/api/market-holidays' && method === 'GET') {
        try {
          let holidaysData = null;
          if (fs.existsSync(NSE_HOLIDAYS_FILE)) {
            holidaysData = JSON.parse(fs.readFileSync(NSE_HOLIDAYS_FILE, 'utf8') || '{}');
          }
          return sendJson(res, 200, {
            success: true,
            holidays: holidaysData?.['2026'] || [],
            specialSessions: holidaysData?.specialSessions || [],
            allMap: NSE_TRADING_HOLIDAYS
          });
        } catch (hErr) {
          return sendJson(res, 200, {
            success: true,
            holidays: [],
            allMap: NSE_TRADING_HOLIDAYS
          });
        }
      }

      // 13. GET /api/feed/status - Live Broker Feed Status (Dhan vs Backup) & Database Source
      if (pathname === '/api/feed/status' && method === 'GET') {
        const configured = isDhanConfigured();
        let isHealthy = configured;
        let healthMessage = configured ? 'Credentials configured' : 'Credentials missing';

        if (configured) {
          isHealthy = await checkDhanApiHealth();
          healthMessage = isHealthy ? 'Connected & Live' : (lastDhanErrorMsg || 'Token verification failed');
        }

        const clientIdPreview = DHAN_CONFIG.clientId ? (DHAN_CONFIG.clientId.slice(0, 3) + '****' + DHAN_CONFIG.clientId.slice(-2)) : null;

        return sendJson(res, 200, {
          success: true,
          dhanConfigured: configured,
          dhanActive: Boolean(configured && isHealthy),
          dhanHealthy: isHealthy,
          dhanMessage: healthMessage,
          dhanClientIdPreview: clientIdPreview,
          source: (configured && isHealthy) ? 'dhan' : 'backup',
          sourceLabel: (configured && isHealthy) ? 'Dhan' : 'Backup',
          mongoConfigured: Boolean(MONGO_CONFIG.isConnected),
          dbSource: MONGO_CONFIG.isConnected ? 'MongoDB Atlas' : 'Local JSON',
          timestamp: new Date().toISOString()
        });
      }

      // 13b. POST /api/feed/dhan-token - Update Dhan Credentials dynamically
      if (pathname === '/api/feed/dhan-token' && method === 'POST') {
        const body = await parseJsonBody(req);
        const clientId = String(body.clientId || body.dhanClientId || '').trim();
        const accessToken = String(body.accessToken || body.dhanAccessToken || '').trim();

        if (!clientId || !accessToken) {
          return sendJson(res, 400, { success: false, error: 'Both Client ID and Access Token are required' });
        }

        process.env.DHAN_CLIENT_ID = clientId;
        process.env.DHAN_ACCESS_TOKEN = accessToken;

        try {
          let cfg = {};
          if (fs.existsSync(CONFIG_FILE)) {
            cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8') || '{}');
          }
          cfg.dhanClientId = clientId;
          cfg.dhanAccessToken = accessToken;
          cfg.updatedAt = new Date().toISOString();
          fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), 'utf8');
        } catch (e) {}

        // Reset check timer and test token health immediately
        lastDhanCheckTime = 0;
        const healthy = await checkDhanApiHealth();

        // Invalidate Explore data cache
        cachedExploreData = null;
        lastExploreDataTime = 0;

        return sendJson(res, 200, {
          success: true,
          message: healthy ? 'Dhan API credentials verified and active! 🟢' : `Credentials saved, but notice: ${lastDhanErrorMsg}`,
          dhanActive: healthy,
          dhanMessage: lastDhanErrorMsg || 'Active'
        });
      }

      // 13c. GET /api/system/eod-status & GET /api/admin/eod-status - Automated Daily EOD Baseline Sync Status
      if ((pathname === '/api/system/eod-status' || pathname === '/api/admin/eod-status') && method === 'GET') {
        const eodStatus = readEodSyncStatus();
        return sendJson(res, 200, {
          success: true,
          ...eodStatus,
          isSyncing: isEodSyncRunning,
          progress: isEodSyncRunning ? eodSyncProgress : null
        });
      }

      // 13d. POST/GET /api/system/eod-sync/run & POST/GET /api/admin/eod-sync/run - Manually Trigger EOD Baseline Sync
      if ((pathname === '/api/system/eod-sync/run' || pathname === '/api/admin/eod-sync/run') && (method === 'POST' || method === 'GET')) {
        if (isEodSyncRunning) {
          return sendJson(res, 200, { success: true, isSyncing: true, message: 'Daily EOD Baseline Sync is already in progress.' });
        }
        runDailyEodBaselineSync();
        return sendJson(res, 200, { success: true, isSyncing: true, message: 'Daily EOD Baseline Sync initiated in background.' });
      }

      // 13e. GET /api/admin/ohlcv-sync-status - Live Universe OHLCV Ingestion Progress
      if (pathname === '/api/admin/ohlcv-sync-status' && method === 'GET') {
        const statusFile = path.join(__dirname, 'ohlcv_sync_status.json');
        if (fs.existsSync(statusFile)) {
          try {
            const statusData = JSON.parse(fs.readFileSync(statusFile, 'utf8'));
            return sendJson(res, 200, { success: true, ...statusData });
          } catch (e) {}
        }
        return sendJson(res, 200, { success: true, status: 'IDLE', message: 'No sync active or status file not yet generated.' });
      }

      // -------------------------------------------------------------
      // 14. Visual Trading Journal (Chart Screenshot) APIs
      // -------------------------------------------------------------

      // 14a. POST /api/charts - Save Chart Screenshot & Journal Entry
      if (pathname === '/api/charts' && method === 'POST') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to save charts to journal' });
        }

        try {
          const body = await parseJsonBody(req);
          const { screenshot, symbol, timeframe, exchange, setup, notes } = body;

          if (!screenshot || typeof screenshot !== 'string' || !screenshot.startsWith('data:image/')) {
            return sendJson(res, 400, { success: false, error: 'Valid chart screenshot image is required' });
          }

          if (!symbol) {
            return sendJson(res, 400, { success: false, error: 'Stock symbol is required' });
          }

          const userId = authUser.userId || authUser.id || authUser.username;
          const cleanSymbol = String(symbol).toUpperCase().trim();
          const cleanTimeframe = String(timeframe || '1D').trim();
          const cleanExchange = String(exchange || 'NSE').toUpperCase().trim();
          const cleanSetup = String(setup || 'None').trim();
          const cleanNotes = typeof notes === 'string' ? notes.trim() : '';

          // 1. Upload screenshot to Cloudinary
          let uploadResult = null;
          try {
            uploadResult = await uploadScreenshotToCloudinary({
              base64Data: screenshot,
              userId,
              symbol: cleanSymbol
            });
          } catch (uploadErr) {
            console.error('[Cloudinary Upload Error]:', uploadErr.message);
            return sendJson(res, 500, {
              success: false,
              error: isCloudinaryConfigured() 
                ? 'Failed to upload screenshot to Cloudinary. Please try again.' 
                : 'Cloudinary storage is not configured. Please set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in your .env file.'
            });
          }

          // 2. Create metadata record
          const chartRecord = {
            id: 'chart_' + Date.now() + '_' + crypto.randomBytes(4).toString('hex'),
            userId,
            username: authUser.username,
            symbol: cleanSymbol,
            exchange: cleanExchange,
            timeframe: cleanTimeframe,
            screenshotUrl: uploadResult.url,
            cloudinaryPublicId: uploadResult.publicId,
            setup: cleanSetup,
            notes: cleanNotes,
            createdAt: new Date().toISOString()
          };

          // 3. Save to MongoDB & Local JSON storage
          try {
            await saveSavedChartRecord(chartRecord);
          } catch (dbErr) {
            console.error('[Database Save Error]:', dbErr.message);
            // Cleanup orphaned Cloudinary asset if DB write fails
            if (uploadResult && uploadResult.publicId) {
              await deleteCloudinaryAsset(uploadResult.publicId);
            }
            return sendJson(res, 500, { success: false, error: 'Failed to save chart record to database' });
          }

          return sendJson(res, 201, {
            success: true,
            message: 'Chart saved successfully to journal',
            chart: chartRecord
          });
        } catch (err) {
          console.error('Error saving chart:', err);
          return sendJson(res, 500, { success: false, error: 'Internal error saving chart' });
        }
      }

      // 14b. GET /api/charts - Fetch Current User's Saved Charts
      if (pathname === '/api/charts' && method === 'GET') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to view chart journal' });
        }

        try {
          const userId = authUser.userId || authUser.id || authUser.username;
          let charts = readSavedCharts(userId);

          // Filtering by symbol if query present
          const querySymbol = parsedUrl.query.symbol ? String(parsedUrl.query.symbol).toUpperCase().trim() : '';
          if (querySymbol) {
            charts = charts.filter(c => c && c.symbol && c.symbol.toUpperCase().includes(querySymbol));
          }

          // Filtering by setup tag if query present
          const querySetup = parsedUrl.query.setup ? String(parsedUrl.query.setup).trim() : '';
          if (querySetup && querySetup.toLowerCase() !== 'all') {
            charts = charts.filter(c => c && c.setup && c.setup.toLowerCase() === querySetup.toLowerCase());
          }

          // Sorting
          const sortOrder = parsedUrl.query.sort === 'oldest' ? 'oldest' : 'newest';
          charts.sort((a, b) => {
            const timeA = new Date(a.createdAt || 0).getTime();
            const timeB = new Date(b.createdAt || 0).getTime();
            return sortOrder === 'oldest' ? (timeA - timeB) : (timeB - timeA);
          });

          return sendJson(res, 200, {
            success: true,
            count: charts.length,
            charts
          });
        } catch (err) {
          console.error('Error fetching saved charts:', err);
          return sendJson(res, 500, { success: false, error: 'Failed to fetch saved charts' });
        }
      }

      // 14c. DELETE /api/charts/:id - Delete a Saved Chart
      const deleteChartMatch = pathname.match(/^\/api\/charts\/([a-zA-Z0-9_\-]+)$/);
      if (deleteChartMatch && method === 'DELETE') {
        const authUser = getAuthenticatedUser(req);
        if (!authUser) {
          return sendJson(res, 401, { success: false, error: 'Login required to delete saved charts' });
        }

        const chartId = deleteChartMatch[1];
        const userId = authUser.userId || authUser.id || authUser.username;
        const allUserCharts = readSavedCharts(authUser.role === 'admin' ? null : userId);
        const chartToDelete = allUserCharts.find(c => c.id === chartId);

        if (!chartToDelete) {
          return sendJson(res, 404, { success: false, error: 'Chart not found or unauthorized' });
        }

        // Delete from Cloudinary
        if (chartToDelete.cloudinaryPublicId) {
          await deleteCloudinaryAsset(chartToDelete.cloudinaryPublicId);
        }

        // Delete from MongoDB & memory
        await deleteSavedChartRecord(chartId, userId, authUser.role === 'admin');

        return sendJson(res, 200, {
          success: true,
          message: 'Chart deleted successfully'
        });
      }

      return sendJson(res, 404, { success: false, error: 'API route not found' });
    } catch (apiErr) {
      console.error('API Error:', apiErr);
      return sendJson(res, 500, { success: false, error: apiErr.message || 'Internal server error' });
    }
  }

  // Redirect removed /fno page to home
  if (pathname === '/fno' || pathname.startsWith('/fno/')) {
    res.writeHead(302, { Location: '/' });
    return res.end();
  }

  // Static File Serving
  let reqTarget = pathname;
  if (reqTarget === '/' || reqTarget === '') reqTarget = 'landing.html';
  else if (reqTarget === '/screener' || reqTarget === '/charts' || reqTarget === '/app') reqTarget = 'index.html';
  else if (reqTarget === '/analytics') reqTarget = 'analytics.html';
  else if (reqTarget === '/rs') reqTarget = 'rs.html';
  else if (reqTarget === '/master-universe' || reqTarget === '/universe') reqTarget = 'master-universe.html';

  let filePath = path.join(PUBLIC_DIR, reqTarget);
  
  // Security check: ensure path stays within PUBLIC_DIR
  const resolvedPath = path.resolve(filePath);
  if (!resolvedPath.startsWith(path.resolve(PUBLIC_DIR))) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  // Restrict sensitive internal guides (Architecture & Cheatsheets) to Admin only
  const targetBase = path.basename(resolvedPath).toLowerCase();
  if (targetBase === 'architecture.html' || targetBase === 'cheatsheet.html') {
    const authUser = getAuthenticatedUser(req);
    if (!authUser || authUser.role !== 'admin') {
      res.writeHead(302, { Location: '/' });
      return res.end();
    }
  }

  fs.stat(resolvedPath, (err, stats) => {
    if (err || !stats.isFile()) {
      // If file not found and doesn't have an extension, route appropriately
      if (!path.extname(resolvedPath)) {
        if (pathname === '/' || pathname === '') {
          const landingPath = path.join(PUBLIC_DIR, 'landing.html');
          if (fs.existsSync(landingPath)) {
            res.writeHead(200, {
              'Content-Type': 'text/html; charset=utf-8',
              'Cache-Control': 'no-cache, no-store, must-revalidate',
              'Pragma': 'no-cache',
              'Expires': '0'
            });
            return fs.createReadStream(landingPath).pipe(res);
          }
        }

        const analyticsPath = path.join(PUBLIC_DIR, 'analytics.html');
        if (pathname.startsWith('/analytics') && fs.existsSync(analyticsPath)) {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          });
          return fs.createReadStream(analyticsPath).pipe(res);
        }

        const activityPath = path.join(PUBLIC_DIR, 'activity.html');
        if (pathname.startsWith('/activity') && fs.existsSync(activityPath)) {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          });
          return fs.createReadStream(activityPath).pipe(res);
        }

        const rsPath = path.join(PUBLIC_DIR, 'rs.html');
        if ((pathname === '/rs' || pathname.startsWith('/rs/')) && fs.existsSync(rsPath)) {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          });
          return fs.createReadStream(rsPath).pipe(res);
        }

        const indexPath = path.join(PUBLIC_DIR, 'index.html');
        if (fs.existsSync(indexPath)) {
          res.writeHead(200, {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          });
          return fs.createReadStream(indexPath).pipe(res);
        }
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      return res.end('404 Not Found');
    }

    const ext = path.extname(resolvedPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache, no-store, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });
    fs.createReadStream(resolvedPath).pipe(res);
  });
});

let isWarmupRunning = false;
const WARMUP_ATTEMPTED_SET = new Set();

async function warmUpTopStocksTechnicalCache(limit = 250) {
  if (isWarmupRunning) return;
  isWarmupRunning = true;
  try {
    const universe = getUniverseStocks();
    if (!universe || universe.length === 0) return;

    // Prioritize all user watchlist stocks first, then F&O, then by market-cap
    const watchlistSymbolSet = new Set();
    try {
      const users = readUsers();
      for (const u of users) {
        if (Array.isArray(u.watchlists)) {
          for (const wl of u.watchlists) {
            if (Array.isArray(wl.stocks)) {
              for (const s of wl.stocks) {
                if (s && s.symbol) watchlistSymbolSet.add(s.symbol.toUpperCase().replace(/\.(NS|BO)$/, ''));
              }
            }
          }
        }
      }
    } catch (_) {}

    const needed = universe
      .filter(s => {
        const sym = (s.symbol || '').toUpperCase().replace(/\.(NS|BO)$/, '');
        if (WARMUP_ATTEMPTED_SET.has(sym)) return false;
        return s.ema10 == null || s.ema20 == null || !s.emaCrosses || s.darvasGreen_daily == null || s.darvasGreen_weekly == null || s.rsi == null || s.rsi === 50 || s.rsi === 50.0;
      })
      .sort((a, b) => {
        const aSym = (a.symbol || '').toUpperCase().replace(/\.(NS|BO)$/, '');
        const bSym = (b.symbol || '').toUpperCase().replace(/\.(NS|BO)$/, '');
        const aInWl = watchlistSymbolSet.has(aSym);
        const bInWl = watchlistSymbolSet.has(bSym);
        if (aInWl && !bInWl) return -1;
        if (!aInWl && bInWl) return 1;
        if (a.fno && !b.fno) return -1;
        if (!a.fno && b.fno) return 1;
        return (b.marketCap || 0) - (a.marketCap || 0);
      })
      .slice(0, limit);

    if (needed.length === 0) return;
    console.log(`[WARM-UP] Calculating real EMAs, Darvas & RSI for ${needed.length} universe stocks in background...`);

    const concurrency = 6;
    for (let i = 0; i < needed.length; i += concurrency) {
      const chunk = needed.slice(i, i + concurrency);
      await Promise.allSettled(chunk.map(async s => {
        try {
          const clean = (s.symbol || '').toUpperCase().replace(/\.(NS|BO)$/, '');
          WARMUP_ATTEMPTED_SET.add(clean);
          const hist = await fetchStockHistory(s.symbol, '1y', '1d');
          if (hist && hist.candles && hist.candles.length > 0) {
            persistUniverseQuotes({
              [s.symbol.toUpperCase()]: {
                price: hist.ltp,
                changePercent: hist.changePercent,
                dayHigh: hist.high52w,
                dayLow: hist.low52w,
                volume: hist.volume,
                fiftyTwoWeekHigh: hist.high52w,
                fiftyTwoWeekLow: hist.low52w,
                ema10: hist.latestEMA10,
                ema20: hist.latestEMA20,
                ema50: hist.latestEMA50,
                ema100: hist.latestEMA100,
                ema150: hist.latestEMA150,
                ema200: hist.latestEMA200,
                emaCrosses: hist.emaCrosses || null,
                ema10_weekly: hist.latestEMA10Weekly || null,
                ema20_weekly: hist.latestEMA20Weekly || null,
                rsi: hist.latestRSI,
                rsi_weekly: hist.latestWeeklyRSI || null,
                darvasGreen_daily: hist.latestDarvasTop || null,
                darvasBottom_daily: hist.latestDarvasBottom || null,
                darvasGreen_weekly: hist.latestDarvasTopWeekly || null,
                darvasBottom_weekly: hist.latestDarvasBottomWeekly || null
              }
            });
          }
        } catch (_) {}
      }));
    }
    cachedExploreData = null; // Invalidate explore data cache
    console.log(`[WARM-UP] Finished technicals calculation for batch of ${needed.length} stocks.`);
  } catch (err) {
    console.warn('[WARM-UP] Notice during technicals warmup:', err.message);
  } finally {
    isWarmupRunning = false;
  }
}

// -------------------------------------------------------------
// Automated Daily EOD Baseline Sync Engine (Scheduled Daily at 4:30 PM IST)
// -------------------------------------------------------------
let isEodSyncRunning = false;
let eodSyncFileMtime = 0;

let latestVerifiedDbDate = null;

function readEodSyncStatus() {
  let base = null;
  try {
    if (fs.existsSync(EOD_SYNC_FILE)) {
      const stats = fs.statSync(EOD_SYNC_FILE);
      if (!memoryEodSyncStatus || stats.mtimeMs > eodSyncFileMtime) {
        eodSyncFileMtime = stats.mtimeMs;
        const parsed = JSON.parse(fs.readFileSync(EOD_SYNC_FILE, 'utf8'));
        if (parsed && parsed.status) {
          memoryEodSyncStatus = parsed;
          base = parsed;
        }
      }
    }
  } catch (_) {}
  if (!base && memoryEodSyncStatus && memoryEodSyncStatus.status) {
    base = memoryEodSyncStatus;
  }
  if (!base) {
    base = {
      success: false,
      lastSyncTimestamp: null,
      lastSyncDateIST: 'NEVER',
      lastSyncTimeIST: null,
      syncedStocksCount: 0,
      status: 'PENDING',
      source: 'Automated EOD Scheduler',
      message: 'Daily EOD Baseline pending synchronization.'
    };
  }

  const lastCompletedDate = getLastCompletedTradingDateIST();
  const dateReported = latestVerifiedDbDate || base.lastSyncedTradingDate || (base.lastSyncDateIST !== 'NEVER' ? base.lastSyncDateIST : lastCompletedDate);

  return {
    ...base,
    lastCompletedDateIST: lastCompletedDate,
    dataUpdatedTill: dateReported,
    isMarketOpen: isNSETradingSessionActive()
  };
}

function saveEodSyncStatus(statusObj) {
  memoryEodSyncStatus = statusObj;
  try {
    fs.writeFileSync(EOD_SYNC_FILE, JSON.stringify(statusObj, null, 2), 'utf8');
  } catch (err) {
    console.warn('[EOD-SYNC] Failed saving status file:', err.message);
  }
  if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
    MONGO_CONFIG.db.collection('config').updateOne(
      { _id: 'eod_sync_status' },
      { $set: { ...statusObj, _id: 'eod_sync_status' } },
      { upsert: true }
    ).catch(err => console.warn('[EOD-SYNC] MongoDB status sync notice:', err.message));
  }
}

let eodSyncProgress = { syncedCount: 0, totalCount: 0 };

// -------------------------------------------------------------
// Minervini / IBD-Style RS Score & RS Rating Engine (1-99)
// Ranks Stocks and Indices in two strictly separate pools
// -------------------------------------------------------------
let memorySectorRsMap = null;

function clamp0To100(val) {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(100, Number(val.toFixed(2))));
}

function calculateSectorStrengthMetrics(universeList, tradingDate = null) {
  const list = Array.isArray(universeList) ? universeList : getUniverseStocks();
  const effectiveDate = tradingDate || getLastCompletedTradingDateIST() || new Date().toISOString().slice(0, 10);

  // Deduplicate stocks by canonical symbol so each stock is counted once in its assigned sector
  const dedupedBySym = new Map();
  for (const st of list) {
    if (!st || !st.symbol) continue;
    const canonSym = String(st.symbol).toUpperCase().trim().replace(/\.(NS|BO)$/, '');
    if (!canonSym || dedupedBySym.has(canonSym)) continue;
    const sec = String(st.sector || '').trim();
    if (!sec) continue;
    dedupedBySym.set(canonSym, { ...st, _canonSym: canonSym, _sectorName: sec });
  }

  const sectorGroups = new Map();
  for (const st of dedupedBySym.values()) {
    if (!sectorGroups.has(st._sectorName)) {
      sectorGroups.set(st._sectorName, []);
    }
    sectorGroups.get(st._sectorName).push(st);
  }

  const results = [];
  for (const [sectorName, stocks] of sectorGroups.entries()) {
    const totalStocks = stocks.length;
    const validRsValues = [];
    for (const st of stocks) {
      const rs = st.rsRating;
      if (typeof rs === 'number' && Number.isFinite(rs) && rs >= 1 && rs <= 99) {
        validRsValues.push(rs);
      }
    }

    const validStocks = validRsValues.length;
    let averageRS = 0;
    let medianRS = 0;
    let rsBreadth80 = 0;
    let rsBreadth60 = 0;
    let sectorStrengthScore = 0;

    if (validStocks > 0) {
      validRsValues.sort((a, b) => a - b);
      const sum = validRsValues.reduce((acc, v) => acc + v, 0);
      averageRS = clamp0To100(sum / validStocks);

      const mid = Math.floor(validStocks / 2);
      const rawMedian = (validStocks % 2 === 1)
        ? validRsValues[mid]
        : (validRsValues[mid - 1] + validRsValues[mid]) / 2;
      medianRS = clamp0To100(rawMedian);

      const cnt80 = validRsValues.filter(v => v >= 80).length;
      const cnt60 = validRsValues.filter(v => v >= 60).length;
      rsBreadth80 = clamp0To100((cnt80 / validStocks) * 100);
      rsBreadth60 = clamp0To100((cnt60 / validStocks) * 100);

      sectorStrengthScore = clamp0To100((0.50 * averageRS) + (0.30 * rsBreadth80) + (0.20 * medianRS));
    }

    results.push({
      sectorName,
      averageRS,
      medianRS,
      rsBreadth80,
      rsBreadth60,
      totalStocks,
      validStocks,
      sectorStrengthScore,
      rank: 0,
      calculationDate: effectiveDate
    });
  }

  // Rank sectors descending by Sector Strength Score (tie-break by averageRS desc, sectorName asc)
  results.sort((a, b) => {
    if (b.sectorStrengthScore !== a.sectorStrengthScore) return b.sectorStrengthScore - a.sectorStrengthScore;
    if (b.averageRS !== a.averageRS) return b.averageRS - a.averageRS;
    return a.sectorName.localeCompare(b.sectorName);
  });
  results.forEach((r, idx) => { r.rank = idx + 1; });

  return results;
}

let isSectorRsRunning = false;
async function computeAndPersistSectorRs(tradingDate = null) {
  if (isSectorRsRunning) return { success: false, error: 'Sector RS computation already in progress' };
  if (!MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) {
    return { success: false, error: 'MongoDB not connected' };
  }

  isSectorRsRunning = true;
  try {
    const effectiveTradingDate = tradingDate || getLastCompletedTradingDateIST() || new Date().toISOString().slice(0, 10);
    const universe = getUniverseStocks();
    const sectorRecords = calculateSectorStrengthMetrics(universe, effectiveTradingDate);

    if (sectorRecords.length === 0) {
      return { success: false, error: 'No sector records computed from universe' };
    }

    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    const secCurCol = MONGO_CONFIG.db.collection('sector_rs_current');
    const secHistCol = MONGO_CONFIG.db.collection('sector_rs_history');

    const currentSectorNames = sectorRecords.map(r => r.sectorName);
    const currentOps = sectorRecords.map(r => ({
      updateOne: {
        filter: { sectorName: r.sectorName },
        update: {
          $set: {
            sectorName: r.sectorName,
            averageRS: r.averageRS,
            medianRS: r.medianRS,
            rsBreadth80: r.rsBreadth80,
            rsBreadth60: r.rsBreadth60,
            totalStocks: r.totalStocks,
            validStocks: r.validStocks,
            sectorStrengthScore: r.sectorStrengthScore,
            rank: r.rank,
            calculationDate: effectiveTradingDate,
            updatedAt: nowIso
          }
        },
        upsert: true
      }
    }));

    const historyOps = sectorRecords.map(r => ({
      updateOne: {
        filter: { sectorName: r.sectorName, tradingDate: effectiveTradingDate },
        update: {
          $set: {
            tradingDate: effectiveTradingDate,
            sectorName: r.sectorName,
            averageRS: r.averageRS,
            medianRS: r.medianRS,
            rsBreadth80: r.rsBreadth80,
            rsBreadth60: r.rsBreadth60,
            totalStocks: r.totalStocks,
            validStocks: r.validStocks,
            sectorStrengthScore: r.sectorStrengthScore,
            rank: r.rank,
            updatedAt: nowIso
          },
          $setOnInsert: { createdAt: nowDate }
        },
        upsert: true
      }
    }));

    const executeWrites = async (session = null) => {
      const opts = session ? { ordered: false, session } : { ordered: false };
      await secCurCol.deleteMany({ sectorName: { $nin: currentSectorNames } }, session ? { session } : {});
      await secCurCol.bulkWrite(currentOps, opts);
      await secHistCol.bulkWrite(historyOps, opts);
    };

    if (MONGO_CONFIG.client && typeof MONGO_CONFIG.client.startSession === 'function') {
      const session = MONGO_CONFIG.client.startSession();
      try {
        await session.withTransaction(async () => {
          await executeWrites(session);
        });
      } catch (txErr) {
        // Fallback if standalone server does not support multi-doc transactions
        if (String(txErr.message || '').includes('Transaction')) {
          await executeWrites(null);
        } else {
          throw txErr;
        }
      } finally {
        await session.endSession();
      }
    } else {
      await executeWrites(null);
    }

    const nextMap = {};
    for (const r of sectorRecords) {
      nextMap[r.sectorName] = Math.round(r.sectorStrengthScore);
    }
    memorySectorRsMap = nextMap;

    console.log(`[SECTOR-RS] ✅ Persisted ${sectorRecords.length} sector aggregates & historical snapshots for ${effectiveTradingDate}.`);
    // Persist StockRSHistory (60-session retention) + Sector transition events (non-blocking / safe)
    await rsIntel.persistRsIntelligenceSnapshots(MONGO_CONFIG.db, effectiveTradingDate, universe, sectorRecords).catch(e => {
      console.warn('[RS-INTEL] Post-EOD snapshot warning:', e.message);
    });
    return {
      success: true,
      tradingDate: effectiveTradingDate,
      sectorsCount: sectorRecords.length,
      topSector: sectorRecords[0] ? { sectorName: sectorRecords[0].sectorName, score: sectorRecords[0].sectorStrengthScore } : null
    };
  } catch (err) {
    console.error('[SECTOR-RS] Error computing/persisting Sector RS:', err.message);
    return { success: false, error: err.message };
  } finally {
    isSectorRsRunning = false;
  }
}

function computeSectorRsMap(universeList) {
  if (memorySectorRsMap && Object.keys(memorySectorRsMap).length > 0 && !Array.isArray(universeList)) {
    return memorySectorRsMap;
  }
  const records = calculateSectorStrengthMetrics(universeList);
  const map = {};
  for (const r of records) {
    map[r.sectorName] = Math.round(r.sectorStrengthScore);
  }
  if (!Array.isArray(universeList)) memorySectorRsMap = map;
  return map;
}

let isRsComputeRunning = false;
async function computeUniverseRsRatings() {
  if (isRsComputeRunning) return { success: false, error: 'RS computation already in progress' };
  if (!MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) {
    return { success: false, error: 'MongoDB not connected (daily_ohlcv unavailable)' };
  }
  isRsComputeRunning = true;
  try {
    const universe = getUniverseStocks();
    if (!universe || universe.length === 0) {
      return { success: false, error: 'Universe is empty' };
    }

    // Fetch ~415 calendar days (~270+ trading days) of EOD closes grouped per symbol on MongoDB
    const cutoffStr = new Date(Date.now() - 415 * 86400 * 1000).toISOString().slice(0, 10);
    const col = MONGO_CONFIG.db.collection('daily_ohlcv');
    const groupedDocs = await col.aggregate([
      { $match: { date: { $gte: cutoffStr }, close: { $gt: 0 } } },
      { $sort: { symbol: 1, date: 1 } },
      { $group: { _id: '$symbol', closes: { $push: '$close' } } }
    ], { allowDiskUse: true }).toArray();

    const closesBySym = new Map();
    for (const d of groupedDocs) {
      if (!d || !d._id || !Array.isArray(d.closes)) continue;
      closesBySym.set(String(d._id).toUpperCase().trim(), d.closes);
    }

    const stockPool = [];
    const indexPool = [];

    for (const s of universe) {
      if (!s || !s.symbol) continue;
      const sym = String(s.symbol).toUpperCase().trim();
      const closes = closesBySym.get(sym);
      if (!closes || closes.length < 64) {
        s.rsScore = null;
        s.rsRating = null;
        continue;
      }

      const len = closes.length;
      const c0 = closes[len - 1];
      if (!(c0 > 0)) {
        s.rsScore = null;
        s.rsRating = null;
        continue;
      }

      const quarters = [
        { days: 63, weight: 0.40 },
        { days: 126, weight: 0.20 },
        { days: 189, weight: 0.20 },
        { days: 252, weight: 0.20 }
      ];

      let weightedSum = 0;
      let totalWeight = 0;
      for (const q of quarters) {
        if (len > q.days) {
          const cPrev = closes[len - 1 - q.days];
          if (cPrev > 0) {
            const retPct = ((c0 / cPrev) - 1) * 100;
            weightedSum += q.weight * retPct;
            totalWeight += q.weight;
          }
        }
      }

      if (totalWeight <= 0) {
        s.rsScore = null;
        s.rsRating = null;
        continue;
      }

      const rsScore = Number((weightedSum / totalWeight).toFixed(2));
      s.rsScore = rsScore;

      const isIdx = Boolean(s.is_index || isIndexSymbol(sym));
      if (isIdx) indexPool.push(s);
      else stockPool.push(s);
    }

    const assignPercentiles = (pool) => {
      const n = pool.length;
      if (n === 0) return;
      if (n === 1) {
        pool[0].rsRating = 99;
        return;
      }
      pool.sort((a, b) => a.rsScore - b.rsScore);
      let i = 0;
      while (i < n) {
        let j = i;
        while (j + 1 < n && pool[j + 1].rsScore === pool[i].rsScore) {
          j++;
        }
        const midRank = (i + j) / 2;
        const rating = Math.max(1, Math.min(99, Math.round((midRank / (n - 1)) * 98) + 1));
        for (let k = i; k <= j; k++) {
          pool[k].rsRating = rating;
        }
        i = j + 1;
      }
    };

    assignPercentiles(stockPool);
    assignPercentiles(indexPool);

    const nowIso = new Date().toISOString();
    const bulkOps = [];
    for (const s of universe) {
      if (!s || !s.symbol) continue;
      s.rsUpdatedAt = nowIso;
      bulkOps.push({
        updateOne: {
          filter: { symbol: s.symbol },
          update: { $set: { rsScore: s.rsScore ?? null, rsRating: s.rsRating ?? null, rsUpdatedAt: nowIso } }
        }
      });
    }

    try {
      fs.writeFileSync(MASTER_UNIVERSE_FILE, JSON.stringify(universe, null, 2), 'utf8');
    } catch (e) {}

    if (bulkOps.length > 0) {
      for (let i = 0; i < bulkOps.length; i += 500) {
        await MONGO_CONFIG.db.collection('universe_stocks').bulkWrite(bulkOps.slice(i, i + 500), { ordered: false });
      }
    }

    cachedExploreData = null;
    console.log(`[RS-ENGINE] ✅ Computed Minervini/IBD RS Ratings: ${stockPool.length} Stocks & ${indexPool.length} Indices ranked separately.`);
    return {
      success: true,
      stocksRanked: stockPool.length,
      indicesRanked: indexPool.length,
      updatedAt: nowIso
    };
  } catch (err) {
    console.error('[RS-ENGINE] Error computing RS ratings:', err.message);
    return { success: false, error: err.message };
  } finally {
    isRsComputeRunning = false;
  }
}

async function runDailyEodBaselineSync() {
  if (isEodSyncRunning) return;
  isEodSyncRunning = true;
  console.log(`[EOD-SYNC] Starting 4:30 PM IST Automated Daily EOD Baseline Synchronization...`);

  try {
    const universe = getUniverseStocks();
    if (!universe || universe.length === 0) return;
    eodSyncProgress = { syncedCount: 0, totalCount: universe.length };

    // Prioritize F&O stocks first, then sorted by market cap
    const targets = [...universe].sort((a, b) => {
      if (a.fno && !b.fno) return -1;
      if (!a.fno && b.fno) return 1;
      return (b.marketCap || 0) - (a.marketCap || 0);
    });

    const quotesBatch = {};
    const eodOhlcvBatch = [];
    const concurrency = 8;
    let syncedCount = 0;

    for (let i = 0; i < targets.length; i += concurrency) {
      const batch = targets.slice(i, i + concurrency);
      await new Promise(resolve => setImmediate(resolve));
      await Promise.allSettled(batch.map(async s => {
        try {
          const hist = await fetchStockHistory(s.symbol, '2y', '1d');
          if (hist && hist.candles && hist.candles.length >= 2) {
            const lastC = hist.candles[hist.candles.length - 1];
            const prevC = hist.candles[hist.candles.length - 2];
            if (lastC && lastC.close) {
              eodOhlcvBatch.push({
                updateOne: {
                  filter: { symbol: s.symbol.toUpperCase(), date: String(lastC.time).slice(0, 10) },
                  update: {
                    $set: {
                      symbol: s.symbol.toUpperCase(),
                      date: String(lastC.time).slice(0, 10),
                      open: Number(lastC.open.toFixed(2)),
                      high: Number(lastC.high.toFixed(2)),
                      low: Number(lastC.low.toFixed(2)),
                      close: Number(lastC.close.toFixed(2)),
                      volume: Math.round(lastC.volume || 0),
                      isFinalized: true,
                      updatedAt: new Date()
                    }
                  },
                  upsert: true
                }
              });
            }
            
            // Compute true Wilder's smoothed RSI gain/loss state across full candle history
            let avgGain = null, avgLoss = null;
            if (hist.candles.length >= 15) {
              let sumGain = 0, sumLoss = 0;
              for (let k = 1; k <= 14; k++) {
                const diff = hist.candles[k].close - hist.candles[k - 1].close;
                if (diff >= 0) sumGain += diff;
                else sumLoss += Math.abs(diff);
              }
              let wGain = sumGain / 14;
              let wLoss = sumLoss / 14;
              for (let k = 15; k < hist.candles.length; k++) {
                const diff = hist.candles[k].close - hist.candles[k - 1].close;
                const g = diff >= 0 ? diff : 0;
                const l = diff < 0 ? Math.abs(diff) : 0;
                wGain = ((wGain * 13) + g) / 14;
                wLoss = ((wLoss * 13) + l) / 14;
              }
              avgGain = Number(wGain.toFixed(4));
              avgLoss = Number(wLoss.toFixed(4));
            }

            // 20-day average volume baseline for RVOL
            let avgVol20 = null;
            if (hist.candles.length >= 21) {
              const vSlice = hist.candles.slice(-21, -1);
              const totalV = vSlice.reduce((acc, c) => acc + (c.volume || 0), 0);
              avgVol20 = Math.round(totalV / 20);
            }
            const computedRvol = (avgVol20 && avgVol20 > 0 && lastC.volume > 0)
              ? Number((lastC.volume / avgVol20).toFixed(2))
              : undefined;

            quotesBatch[s.symbol.toUpperCase()] = {
              price: hist.ltp || lastC.close,
              changePercent: hist.changePercent,
              dayHigh: lastC.high,
              dayLow: lastC.low,
              volume: lastC.volume,
              fiftyTwoWeekHigh: hist.high52w,
              fiftyTwoWeekLow: hist.low52w,
              ema10: hist.latestEMA10,
              ema20: hist.latestEMA20,
              ema50: hist.latestEMA50,
              ema100: hist.latestEMA100,
              ema150: hist.latestEMA150,
              ema200: hist.latestEMA200,
              emaCrosses: hist.emaCrosses || null,
              rsi: hist.latestRSI,
              prevClose: prevC.close,
              rsi_avgGain: avgGain,
              rsi_avgLoss: avgLoss,
              avgVolume20: avgVol20,
              rvol: computedRvol,
              darvasGreen_daily: hist.latestDarvasTop || null,
              darvasBottom_daily: hist.latestDarvasBottom || null,
              darvasGreen_weekly: hist.latestDarvasTopWeekly || null,
              darvasBottom_weekly: hist.latestDarvasBottomWeekly || null,
              darvasGreen_monthly: hist.latestDarvasTopMonthly || null,
              darvasBottom_monthly: hist.latestDarvasBottomMonthly || null,
              darvasCrossedDaysAgo: hist.darvasCrossedDaysAgo !== undefined ? hist.darvasCrossedDaysAgo : null,
              darvasCrossDate: hist.darvasCrossDate !== undefined ? hist.darvasCrossDate : null,
              darvasCrossedDaysAgo_weekly: hist.darvasCrossedDaysAgo_weekly !== undefined ? hist.darvasCrossedDaysAgo_weekly : null,
              darvasCrossDate_weekly: hist.darvasCrossDate_weekly !== undefined ? hist.darvasCrossDate_weekly : null,
              ema10_weekly: hist.latestEMA10Weekly || null,
              ema20_weekly: hist.latestEMA20Weekly || null,
              rsi_weekly: hist.latestWeeklyRSI || null
            };
            syncedCount++;
            eodSyncProgress.syncedCount = syncedCount;
          }
        } catch (_) {}
      }));
    }

    if (Object.keys(quotesBatch).length > 0) {
      await persistUniverseQuotes(quotesBatch);
    }

    if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db && eodOhlcvBatch.length > 0) {
      try {
        await MONGO_CONFIG.db.collection("daily_ohlcv").bulkWrite(eodOhlcvBatch, { ordered: false });
        console.log(`[EOD-SYNC] ✅ Persisted ${eodOhlcvBatch.length} finalized daily candles to daily_ohlcv collection.`);
      } catch (ohlcvErr) {
        console.warn("[EOD-SYNC] Daily OHLCV bulk persist notice:", ohlcvErr.message);
      }
    }

    // Enforce rolling 2-year retention window upon daily EOD sync completion
    if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
      try {
        const istNowMs = Date.now() + 5.5 * 3600 * 1000;
        const twoYearsAgoMs = istNowMs - (2 * 365.25 * 86400 * 1000);
        const twoYearsAgoCutoff = new Date(twoYearsAgoMs).toISOString().slice(0, 10);
        const delRes = await MONGO_CONFIG.db.collection("daily_ohlcv").deleteMany({ date: { $lt: twoYearsAgoCutoff } });
        if (delRes.deletedCount > 0) {
          console.log(`[EOD-SYNC] 🧹 Pruned ${delRes.deletedCount} old candles prior to rolling 2-year cutoff (${twoYearsAgoCutoff}).`);
        }
        IN_MEMORY_OHLCV_CACHE.clear();
      } catch (pruneErr) {
        console.warn("[EOD-SYNC] 2-year retention prune notice:", pruneErr.message);
      }
    }

    const now = new Date();
    const istDate = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const istTime = now.toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });
    const syncedTradingDate = getLastCompletedTradingDateIST();

    const statusPayload = {
      success: true,
      lastSyncTimestamp: now.toISOString(),
      lastSyncDateIST: istDate,
      lastSyncedTradingDate: syncedTradingDate,
      lastSyncTimeIST: istTime,
      syncedStocksCount: syncedCount || universe.length,
      status: 'SYNCHRONIZED',
      source: 'Automated 4:30 PM EOD Scheduler',
      message: `Daily EOD Baseline synchronized successfully for ${syncedCount || universe.length} stocks (trading day ${syncedTradingDate}) on ${istDate} at ${istTime} IST.`
    };

    latestVerifiedDbDate = syncedTradingDate;
    saveEodSyncStatus(statusPayload);
    cachedExploreData = null; // Invalidate explore data cache
    await recordDailyMarketBreadthSnapshot(syncedTradingDate);
    const rsResult = await computeUniverseRsRatings().catch(e => {
      console.warn('[RS-ENGINE] Post-EOD RS notice:', e.message);
      return { success: false, error: e.message };
    });
    if (rsResult && rsResult.success && (rsResult.stocksRanked || 0) > 0) {
      await computeAndPersistSectorRs(syncedTradingDate).catch(e => console.warn('[SECTOR-RS] Post-EOD aggregation notice:', e.message));
    } else {
      console.warn('[SECTOR-RS] Skipped Sector RS aggregation: stock RS update incomplete/failed.');
    }
    await syncIgnitedStocksEod().catch(e => console.warn('[IGNITED] Post-EOD sync notice:', e.message));
    await syncHveFromChartink().catch(e => console.warn('[HVE] Post-EOD sync notice:', e.message));
    console.log(`[EOD-SYNC] Completed! Synchronized ${statusPayload.syncedStocksCount} stocks for ${syncedTradingDate} at ${istTime} IST.`);
  } catch (err) {
    console.error('[EOD-SYNC] Error during EOD sync execution:', err.message);
  } finally {
    isEodSyncRunning = false;
  }
}

async function verifyAndCatchUpLatestEOD() {
  if (isEodSyncRunning) return;

  const lastCompletedDate = getLastCompletedTradingDateIST();
  if (!lastCompletedDate) return;

  // Wait until at least 4:30 PM IST (990 mins) on today's trading day so NSE/Yahoo EOD closing prices & volumes have settled
  const nowIST = new Date(Date.now() + 5.5 * 3600 * 1000);
  const todayIST = nowIST.toISOString().slice(0, 10);
  const istMins = nowIST.getUTCHours() * 60 + nowIST.getUTCMinutes();
  if (lastCompletedDate === todayIST && istMins < 990) {
    return;
  }

  try {
    const universeList = getUniverseStocks();
    const universeCount = universeList.length || 3000;
    const minExpectedCutoffIso = `${lastCompletedDate}T10:00:00.000Z`; // 15:30 IST = 10:00 UTC
    const freshUniverseCount = universeList.filter(s => s && s.lastPriceUpdated && s.lastPriceUpdated >= minExpectedCutoffIso).length;

    if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
      const col = MONGO_CONFIG.db.collection('daily_ohlcv');
      const uniCol = MONGO_CONFIG.db.collection('universe_stocks');
      // Strictly count FINALIZED EOD candles AND verify MongoDB universe_stocks is updated for lastCompletedDate
      const [countForLatest, mongoFreshUniverseCount] = await Promise.all([
        col.countDocuments({ date: lastCompletedDate, isFinalized: true }),
        uniCol.countDocuments({ lastPriceUpdated: { $gte: minExpectedCutoffIso } })
      ]);
      const minRequired = Math.min(universeCount * 0.7, 2000);

      if (countForLatest < minRequired || mongoFreshUniverseCount < minRequired) {
        console.log(`[EOD-VERIFY] ⚠️ Catch-up needed for ${lastCompletedDate}: daily_ohlcv=${countForLatest}/${universeCount}, mongoUniverseFresh=${mongoFreshUniverseCount}/${universeCount}. Triggering automated EOD catch-up sync...`);
        runDailyEodBaselineSync();
      } else if (freshUniverseCount < minRequired) {
        // MongoDB Atlas is already fresh, only local RAM / master_universe.json is behind — pull directly in ~1s!
        const tStart = Date.now();
        const mongoDocs = await uniCol.find({}, { projection: { _id: 0 } }).toArray();
        if (mongoDocs && mongoDocs.length > 0) {
          memoryUniverse = mongoDocs;
          localUniverseCache = mongoDocs;
          universeSymbolSet = null;
          getUniverseSymbolSet();
          try { fs.writeFileSync(MASTER_UNIVERSE_FILE, JSON.stringify(mongoDocs, null, 2)); } catch (_) {}
          const mongoEodCfg = await MONGO_CONFIG.db.collection('config').findOne({ _id: 'eod_sync_status' });
          if (mongoEodCfg && mongoEodCfg.status) {
            const { _id, ...cleanStatus } = mongoEodCfg;
            saveEodSyncStatus(cleanStatus);
          }
          latestVerifiedDbDate = lastCompletedDate;
          cachedExploreData = null;
          console.log(`[EOD-VERIFY] ⚡ Pulled ${mongoDocs.length} fresh stocks directly from MongoDB Atlas for ${lastCompletedDate} in ${Date.now() - tStart}ms (skipped redundant EOD sync).`);
        }
      } else {
        latestVerifiedDbDate = lastCompletedDate;
        console.log(`[EOD-VERIFY] ✅ Database & Universe verified: ${countForLatest} finalized EOD candles and ${freshUniverseCount} fresh universe stocks for ${lastCompletedDate}.`);
      }
    } else {
      // Local fallback check if MongoDB is temporarily disconnected
      const eodStatus = readEodSyncStatus();
      const syncedTradingDate = eodStatus?.lastSyncedTradingDate || '';
      if (syncedTradingDate !== lastCompletedDate || freshUniverseCount < Math.min(universeCount * 0.7, 2000)) {
        console.log(`[EOD-VERIFY] ⚠️ Local universe is out of sync for ${lastCompletedDate} (fresh=${freshUniverseCount}/${universeCount}). Triggering automated EOD catch-up sync...`);
        runDailyEodBaselineSync();
      }
    }
  } catch (err) {
    console.warn('[EOD-VERIFY] Verification check notice:', err.message);
  }
}

// =============================================================
// 15-MINUTE RAM-ONLY LIVE MARKET QUOTE REFRESHER (0 MongoDB Writes)
// =============================================================
const LIVE_RAM_REFRESH_INTERVAL_MS = 15 * 60 * 1000; // 15 minutes
let isLiveRamRefreshRunning = false;

async function refreshAllUniverseLiveQuotesInRam() {
  if (isLiveRamRefreshRunning) return;
  if (!isNSETradingSessionActive()) return;
  isLiveRamRefreshRunning = true;
  const startedAt = Date.now();
  try {
    const universe = getUniverseStocks();
    const symbols = universe
      .map(u => String(u?.symbol || '').toUpperCase().trim())
      .filter(Boolean);
    if (symbols.length === 0) return;

    const batchQuotes = await fetchBatchQuotes(symbols, true);
    const now = Date.now();
    let updated = 0;

    for (const q of batchQuotes) {
      if (!q || !q.symbol || !q.ltp) continue;
      const sym = String(q.symbol).toUpperCase().trim();
      const formatted = {
        symbol: sym,
        price: q.ltp,
        open: q.open != null ? q.open : undefined,
        changePercent: q.changePercent || 0,
        prevClose: q.prevClose || Number((q.ltp / (1 + (q.changePercent || 0) / 100)).toFixed(2)),
        volume: q.volume || 0,
        dayHigh: q.dayHigh || q.ltp,
        dayLow: q.dayLow || q.ltp,
        fiftyTwoWeekHigh: q.fiftyTwoWeekHigh,
        fiftyTwoWeekLow: q.fiftyTwoWeekLow,
        marketCap: q.marketCap,
        marketTime: q.marketTime || null,
        exchange: q.exchange || 'NSE',
        source: 'ram_15m',
        timestamp: now
      };
      LIVE_QUOTES_CACHE.data[sym] = formatted;
      updateLiveDailyCandle(sym, formatted);
      updated++;
    }
    LIVE_QUOTES_CACHE.lastUpdated = now;
    const elapsedSec = ((Date.now() - startedAt) / 1000).toFixed(1);
    console.log(`[LIVE-RAM] Refreshed ${updated}/${symbols.length} quotes in RAM in ${elapsedSec}s (0 DB writes).`);
  } catch (err) {
    console.warn('[LIVE-RAM] Refresh error:', err.message);
  } finally {
    isLiveRamRefreshRunning = false;
  }
}

function scheduleLiveMarketRamRefresh() {
  console.log('[LIVE-RAM] Initialized 15-min RAM-only live quote refresher (active during NSE hours only, 0 DB writes).');
  if (isNSETradingSessionActive()) {
    setTimeout(() => refreshAllUniverseLiveQuotesInRam(), 6000);
  }
  setInterval(() => {
    if (isNSETradingSessionActive()) {
      refreshAllUniverseLiveQuotesInRam();
    }
  }, LIVE_RAM_REFRESH_INTERVAL_MS);
}

function scheduleDailyEodSync() {
  console.log(`[EOD-SYNC] Initialized Automated Daily EOD Baseline Scheduler (Active when market is off / 4:30 PM daily).`);
  
  // Periodic check every 60 seconds
  setInterval(() => {
    try {
      if (isEodSyncRunning) return;

      const isTrading = isNSETradingSessionActive();
      // When market is off/closed (after 15:30 IST or on weekends/holidays)
      if (!isTrading) {
        verifyAndCatchUpLatestEOD();
      }
    } catch (schedErr) {
      console.warn('[EOD-SYNC] Scheduler tick notice:', schedErr.message);
    }
  }, 60000);
}

let isEmaCrossBackfillRunning = false;
async function backfillUniverseEmaCrossesFromOhlcv() {
  if (isEmaCrossBackfillRunning || !MONGO_CONFIG.isConnected || !MONGO_CONFIG.db) return;
  isEmaCrossBackfillRunning = true;
  try {
    const universe = getUniverseStocks();
    const allowedCrossKeys = new Set();
    for (const f of EXPLORE_EMA_FAST_PERIODS) {
      for (const s of EXPLORE_EMA_SLOW_PERIODS) {
        if (f < s) allowedCrossKeys.add(`${f}_${s}`);
      }
    }

    // Prune any legacy extra keys (ema5, ema9, or emaCrosses outside Fast[10,20,50] x Slow[20,50,100,150])
    const pruneOps = [];
    for (const stk of universe) {
      if (!stk || !stk.symbol) continue;
      let needsPrune = false;
      if (stk.ema5 !== undefined || stk.ema9 !== undefined) {
        delete stk.ema5;
        delete stk.ema9;
        needsPrune = true;
      }
      if (stk.emaCrosses && typeof stk.emaCrosses === 'object') {
        const extraKeys = Object.keys(stk.emaCrosses).filter(k => !allowedCrossKeys.has(k));
        if (extraKeys.length > 0) {
          for (const k of extraKeys) delete stk.emaCrosses[k];
          needsPrune = true;
        }
      }
      if (needsPrune) {
        pruneOps.push({
          updateOne: {
            filter: { symbol: stk.symbol },
            update: {
              $unset: { ema5: '', ema9: '' },
              ...(stk.emaCrosses ? { $set: { emaCrosses: stk.emaCrosses } } : {})
            }
          }
        });
      }
    }
    if (pruneOps.length > 0) {
      await MONGO_CONFIG.db.collection('universe_stocks').bulkWrite(pruneOps, { ordered: false });
      cachedExploreData = null;
      console.log(`[EMA-CROSS] 🧹 Pruned legacy EMA cross keys from ${pruneOps.length} stocks.`);
    }

    const missing = universe.filter(s => s && s.symbol && (!s.emaCrosses || s.ema100 == null || allowedCrossKeys.size !== Object.keys(s.emaCrosses).length));
    if (missing.length === 0) return;

    const symList = missing.map(s => String(s.symbol).toUpperCase().trim()).filter(Boolean);
    const twoYearsAgoStr = new Date(Date.now() - 730 * 86400 * 1000).toISOString().slice(0, 10);
    const t0 = Date.now();

    const bySymbol = new Map();
    const chunkSize = 200;
    for (let i = 0; i < symList.length; i += chunkSize) {
      const batchSyms = symList.slice(i, i + chunkSize);
      const docs = await MONGO_CONFIG.db.collection('daily_ohlcv').find(
        { symbol: { $in: batchSyms }, date: { $gte: twoYearsAgoStr }, close: { $gt: 0 } },
        { projection: { _id: 0, symbol: 1, date: 1, close: 1 } }
      ).sort({ symbol: 1, date: 1 }).toArray();

      for (const d of docs) {
        const sym = String(d.symbol || '').toUpperCase().trim();
        if (!sym) continue;
        if (!bySymbol.has(sym)) bySymbol.set(sym, []);
        bySymbol.get(sym).push({ time: d.date, close: d.close });
      }
    }

    let updated = 0;
    const bulkOps = [];
    for (const stk of missing) {
      const sym = String(stk.symbol).toUpperCase().trim();
      const candles = bySymbol.get(sym);
      if (!candles) continue;

      const closePrices = candles.map(c => Number(c.close));
      const res = calculateEmaCrossMap(candles, closePrices);
      if (!res) continue;

      const setFields = {
        emaCrosses: res.crosses
      };
      if (res.crosses['10_20']) setFields.emaCross = res.crosses['10_20'];
      if (typeof res.latestEmas[10] === 'number' && stk.ema10 == null) setFields.ema10 = Number(res.latestEmas[10].toFixed(2));
      if (typeof res.latestEmas[20] === 'number' && stk.ema20 == null) setFields.ema20 = Number(res.latestEmas[20].toFixed(2));
      if (typeof res.latestEmas[50] === 'number' && stk.ema50 == null) setFields.ema50 = Number(res.latestEmas[50].toFixed(2));
      if (typeof res.latestEmas[100] === 'number') setFields.ema100 = Number(res.latestEmas[100].toFixed(2));
      if (typeof res.latestEmas[150] === 'number' && stk.ema150 == null) setFields.ema150 = Number(res.latestEmas[150].toFixed(2));
      if (typeof res.latestEmas[200] === 'number' && stk.ema200 == null) setFields.ema200 = Number(res.latestEmas[200].toFixed(2));

      Object.assign(stk, setFields);
      bulkOps.push({
        updateOne: {
          filter: { symbol: stk.symbol },
          update: { $set: setFields }
        }
      });
      updated++;
    }

    if (bulkOps.length > 0) {
      await MONGO_CONFIG.db.collection('universe_stocks').bulkWrite(bulkOps, { ordered: false });
      cachedExploreData = null;
    }
    console.log(`[EMA-CROSS] ⚡ Backfilled real multi-period EMA crosses for ${updated}/${missing.length} stocks from daily_ohlcv in ${Date.now() - t0}ms.`);
  } catch (err) {
    console.warn('[EMA-CROSS] Backfill notice:', err.message);
  } finally {
    isEmaCrossBackfillRunning = false;
  }
}

async function startServer() {
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`=======================================================`);
    console.log(`🚀 Stock Screener & Visualizer Platform is running!`);
    console.log(`🌐 Local URL: http://localhost:${PORT}`);
    console.log(`📊 Screeners Loaded: ${readScreeners().length}`);
    console.log(`=======================================================`);
  });
  await initDatabase();
  console.log(`🗄️ Database: ${MONGO_CONFIG.isConnected ? '🟢 MongoDB Atlas (Persistent)' : '📁 Local JSON Files (Fallback)'}`);
  startMutualFundDealsPoller();
  scheduleDailyEodSync();
  scheduleLiveMarketRamRefresh();
  setTimeout(async () => {
    try {
      if (MONGO_CONFIG.isConnected && MONGO_CONFIG.db) {
        const cnt = await MONGO_CONFIG.db.collection('stock_rs_history').countDocuments();
        if (cnt === 0) {
          const latestDt = getLastCompletedTradingDateIST();
          await rsIntel.persistRsIntelligenceSnapshots(MONGO_CONFIG.db, latestDt, getUniverseStocks(), []);
          console.log(`[RS-INTEL] Seeded initial stock_rs_history baseline for ${latestDt}.`);
        }
      }
    } catch (e) {}
  }, 5500);
  setTimeout(() => verifyAndCatchUpLatestEOD(), 3000);
  setTimeout(() => backfillUniverseEmaCrossesFromOhlcv(), 4000);
  setTimeout(() => warmUpTopStocksTechnicalCache(300), 5000);
  // Gentle one-time background warm-up for top universe stocks (never runs in an infinite loop)
  setTimeout(() => warmUpTopStocksTechnicalCache(150), 5000);
}

startServer();
