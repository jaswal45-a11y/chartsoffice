const fs = require('fs');
const path = require('path');
const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4', '1.1.1.1']);

const { MongoClient } = require('mongodb');
const appDir = path.join(__dirname, '..');
let uri = '';
fs.readFileSync(path.join(appDir, '.env'), 'utf8').split(/\r?\n/).forEach(l => {
  if (l.startsWith('MONGODB_URI=')) uri = l.slice(12).trim().replace(/^['"]|['"]$/g, '');
});

function calculateRSI(closes, period = 14) {
  if (!Array.isArray(closes) || closes.length < period + 1) return [];
  const rsi = new Array(closes.length).fill(null);
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  rsi[period] = avgLoss === 0 ? 100 : Number((100 - 100 / (1 + avgGain / avgLoss)).toFixed(2));
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff >= 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    rsi[i] = avgLoss === 0 ? 100 : Number((100 - 100 / (1 + avgGain / avgLoss)).toFixed(2));
  }
  return rsi;
}

function getMondayKey(dStr) {
  const dt = new Date(dStr + 'T00:00:00Z');
  const day = dt.getUTCDay();
  const diff = dt.getUTCDate() - day + (day === 0 ? -6 : 1);
  return new Date(Date.UTC(dt.getUTCFullYear(), dt.getUTCMonth(), diff)).toISOString().slice(0, 10);
}

async function run() {
  const client = new MongoClient(uri, {
    tlsAllowInvalidCertificates: true,
    serverSelectionTimeoutMS: 30000,
    socketTimeoutMS: 60000
  });
  await client.connect();
  console.log('Connected to MongoDB Atlas');
  const db = client.db('sangam_stocks');

  const univCol = db.collection('universe_stocks');
  const ohlcvCol = db.collection('daily_ohlcv');

  // Query month-by-month via { date: -1 } index (2026 YTD = ~47 weeks)
  const months = [
    ['2026-01-01', '2026-02-01'],
    ['2026-02-01', '2026-03-01'],
    ['2026-03-01', '2026-04-01'],
    ['2026-04-01', '2026-05-01'],
    ['2026-05-01', '2026-06-01'],
    ['2026-06-01', '2026-07-01'],
    ['2026-07-01', '2026-08-01'],
    ['2026-08-01', '2026-09-01'],
    ['2026-09-01', '2026-10-01'],
    ['2026-10-01', '2026-11-01'],
    ['2026-11-01', '2026-12-31']
  ];

  const bySym = new Map();
  for (const [start, end] of months) {
    const docs = await ohlcvCol
      .find({ date: { $gte: start, $lt: end } }, { projection: { symbol: 1, date: 1, close: 1, _id: 0 } })
      .toArray();
    for (const d of docs) {
      if (!d || !d.symbol || !d.date || typeof d.close !== 'number') continue;
      const sym = String(d.symbol).toUpperCase();
      if (!bySym.has(sym)) bySym.set(sym, []);
      bySym.get(sym).push(d);
    }
    console.log(`Fetched ${start}..${end}: ${docs.length} rows`);
  }

  const weeklyRsiMap = new Map();
  for (const [sym, candles] of bySym.entries()) {
    candles.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const weeklyCloses = [];
    let lastWeekKey = null;
    for (const c of candles) {
      const wk = getMondayKey(c.date);
      if (wk !== lastWeekKey) {
        weeklyCloses.push(c.close);
        lastWeekKey = wk;
      } else {
        weeklyCloses[weeklyCloses.length - 1] = c.close;
      }
    }
    if (weeklyCloses.length >= 15) {
      const rsis = calculateRSI(weeklyCloses, 14);
      const lastRsi = rsis[rsis.length - 1];
      if (typeof lastRsi === 'number' && !isNaN(lastRsi)) {
        weeklyRsiMap.set(sym, lastRsi);
      }
    }
  }
  console.log(`Computed rsi_weekly for ${weeklyRsiMap.size} symbols.`);

  const univDocs = await univCol.find({}).toArray();
  const bulkOps = [];
  const updatedUniverse = [];
  for (const u of univDocs) {
    const { _id, ...stock } = u;
    const sym = String(stock.symbol || '').toUpperCase();
    const wRsi = weeklyRsiMap.get(sym);
    if (typeof wRsi === 'number') {
      stock.rsi_weekly = wRsi;
      bulkOps.push({
        updateOne: {
          filter: { symbol: stock.symbol },
          update: { $set: { rsi_weekly: wRsi } }
        }
      });
    } else if (stock.rsi_weekly === undefined) {
      stock.rsi_weekly = null;
    }
    updatedUniverse.push(stock);
  }

  console.log(`Updating ${bulkOps.length} stocks in MongoDB universe_stocks...`);
  for (let i = 0; i < bulkOps.length; i += 500) {
    await univCol.bulkWrite(bulkOps.slice(i, i + 500), { ordered: false });
  }

  const masterPath = path.join(appDir, 'data', 'master_universe.json');
  fs.writeFileSync(masterPath, JSON.stringify(updatedUniverse, null, 2), 'utf8');
  console.log(`Saved master_universe.json with rsi_weekly populated for ${bulkOps.length} stocks.`);

  await client.close();
  console.log('Done!');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
