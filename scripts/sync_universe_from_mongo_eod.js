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

async function run() {
  const client = new MongoClient(uri, { tlsAllowInvalidCertificates: true });
  await client.connect();
  console.log('Connected to MongoDB Atlas');
  const db = client.db('sangam_stocks');

  // 1. Fetch latest 2 days from daily_ohlcv in one fast query
  const targetDate = '2026-11-27';
  const prevDate = '2026-11-26';

  console.log(`Fetching ${prevDate} and ${targetDate} candles from daily_ohlcv...`);
  const docs = await db.collection('daily_ohlcv').find({
    date: { $in: [prevDate, targetDate] }
  }).toArray();

  const bySymbol = new Map();
  for (const d of docs) {
    const sym = String(d.symbol || '').toUpperCase();
    if (!sym) continue;
    if (!bySymbol.has(sym)) bySymbol.set(sym, {});
    bySymbol.get(sym)[d.date] = d;
  }
  console.log(`Loaded EOD data for ${bySymbol.size} symbols from MongoDB.`);

  // 2. Load universe from MongoDB universe_stocks
  const univCol = db.collection('universe_stocks');
  const univDocs = await univCol.find({}).toArray();
  const nowIso = new Date().toISOString();

  let updatedCount = 0;
  const bulkOps = [];
  const cleanUniverse = [];

  for (const u of univDocs) {
    const { _id, ...stock } = u;
    const sym = String(stock.symbol || '').toUpperCase();
    const pair = bySymbol.get(sym);
    const todayC = pair ? pair[targetDate] : null;
    const prevC = pair ? pair[prevDate] : null;

    if (todayC && todayC.close > 0) {
      const closePrice = Number(Number(todayC.close).toFixed(2));
      const prevClosePrice = prevC && prevC.close > 0 ? Number(Number(prevC.close).toFixed(2)) : (stock.prevClose || closePrice);
      const chgPct = prevClosePrice > 0 ? Number((((closePrice - prevClosePrice) / prevClosePrice) * 100).toFixed(2)) : 0;

      stock.price = closePrice;
      stock.ltp = closePrice;
      stock.prevClose = prevClosePrice;
      stock.changePercent = chgPct;
      if (todayC.high > 0) stock.dayHigh = Number(Number(todayC.high).toFixed(2));
      if (todayC.low > 0) stock.dayLow = Number(Number(todayC.low).toFixed(2));
      if (todayC.volume > 0) stock.volume = Math.round(todayC.volume);
      stock.lastPriceUpdated = nowIso;

      updatedCount++;
      bulkOps.push({
        updateOne: {
          filter: { symbol: stock.symbol },
          update: {
            $set: {
              price: stock.price,
              ltp: stock.ltp,
              prevClose: stock.prevClose,
              changePercent: stock.changePercent,
              dayHigh: stock.dayHigh,
              dayLow: stock.dayLow,
              volume: stock.volume,
              lastPriceUpdated: stock.lastPriceUpdated
            }
          }
        }
      });
    }
    cleanUniverse.push(stock);
  }

  console.log(`Updating ${bulkOps.length} stocks in MongoDB universe_stocks...`);
  for (let i = 0; i < bulkOps.length; i += 500) {
    await univCol.bulkWrite(bulkOps.slice(i, i + 500), { ordered: false });
  }

  // 3. Write updated universe to local JSON files
  const masterPath = path.join(appDir, 'data', 'master_universe.json');
  const fnoPath = path.join(appDir, 'data', 'fno_stocks_universe.json');
  fs.writeFileSync(masterPath, JSON.stringify(cleanUniverse, null, 2), 'utf8');
  fs.writeFileSync(fnoPath, JSON.stringify(cleanUniverse, null, 2), 'utf8');
  console.log(`Updated master_universe.json & fno_stocks_universe.json (${updatedCount} stocks synced to ${targetDate}).`);

  // 4. Update eod_sync_status.json and MongoDB config
  const now = new Date();
  const istDate = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const istTime = now.toLocaleTimeString('en-US', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: true });
  const statusPayload = {
    success: true,
    lastSyncTimestamp: nowIso,
    lastSyncDateIST: istDate,
    lastSyncedTradingDate: targetDate,
    lastSyncTimeIST: istTime,
    syncedStocksCount: updatedCount,
    status: 'SYNCHRONIZED',
    source: 'MongoDB EOD Fast Sync',
    message: `Daily EOD Baseline synchronized successfully for ${updatedCount} stocks (trading day ${targetDate}) on ${istDate} at ${istTime} IST.`
  };
  fs.writeFileSync(path.join(appDir, 'data', 'eod_sync_status.json'), JSON.stringify(statusPayload, null, 2), 'utf8');
  await db.collection('config').updateOne(
    { _id: 'eod_sync_status' },
    { $set: statusPayload },
    { upsert: true }
  );

  await client.close();
  console.log('Done! Full universe synchronized.');
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
