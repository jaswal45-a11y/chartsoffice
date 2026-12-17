'use strict';

// ============================================================================
// CHARTSOFFICE RS INTELLIGENCE ENGINE
// Reuses existing sector_rs_current, sector_rs_history, and universe_stocks.
// Adds stock_rs_history (60-session retention) & sector_rs_events (idempotent).
// ============================================================================

const STOCK_RS_HISTORY_COL = 'stock_rs_history';
const SECTOR_RS_EVENTS_COL = 'sector_rs_events';
const MAX_INTELLIGENCE_SESSIONS = 60;

let rsIntelIndexesEnsured = false;
let cachedRsIntelligence = null;
let cachedRsIntelligenceAt = 0;
const RS_INTEL_CACHE_TTL_MS = 60 * 1000;

function invalidateRsIntelligenceCache() {
  cachedRsIntelligence = null;
  cachedRsIntelligenceAt = 0;
}

async function ensureRsIntelligenceIndexes(db) {
  if (rsIntelIndexesEnsured || !db) return;
  try {
    const stockHistCol = db.collection(STOCK_RS_HISTORY_COL);
    await stockHistCol.createIndex({ symbol: 1, date: 1 }, { unique: true });
    await stockHistCol.createIndex({ sector: 1, date: -1 });
    await stockHistCol.createIndex({ date: -1 });

    const eventsCol = db.collection(SECTOR_RS_EVENTS_COL);
    await eventsCol.createIndex({ key: 1 }, { unique: true });
    await eventsCol.createIndex({ date: -1 });
    await eventsCol.createIndex({ sector: 1, date: -1 });

    rsIntelIndexesEnsured = true;
  } catch (e) {
    console.warn('[RS-INTEL] Index setup notice:', e.message);
  }
}

function classifyRotationQuadrant(rs, weeklyDelta) {
  if (typeof rs !== 'number' || typeof weeklyDelta !== 'number') {
    return { quadrant: 'Insufficient Data', reason: 'At least 6 trading sessions are required for 5-session momentum.' };
  }
  if (rs >= 50 && weeklyDelta > 0) {
    return { quadrant: 'Leading', reason: `RS (${rs.toFixed(1)}) >= 50 and 5-session momentum (+${weeklyDelta.toFixed(2)}) > 0.` };
  }
  if (rs < 50 && weeklyDelta > 0) {
    return { quadrant: 'Improving', reason: `RS (${rs.toFixed(1)}) < 50, but 5-session momentum (+${weeklyDelta.toFixed(2)}) > 0.` };
  }
  if (rs >= 50 && weeklyDelta < 0) {
    return { quadrant: 'Weakening', reason: `RS (${rs.toFixed(1)}) >= 50, but 5-session momentum (${weeklyDelta.toFixed(2)}) < 0.` };
  }
  if (rs < 50 && weeklyDelta < 0) {
    return { quadrant: 'Lagging', reason: `RS (${rs.toFixed(1)}) < 50 and 5-session momentum (${weeklyDelta.toFixed(2)}) < 0.` };
  }
  return { quadrant: 'Neutral', reason: '5-session RS momentum is flat (0.00).' };
}

function classifyAccelerationCategory(weeklyDelta, acceleration) {
  if (typeof weeklyDelta !== 'number' || typeof acceleration !== 'number') return null;
  if (weeklyDelta > 0 && acceleration > 0) return 'Accelerating';
  if (weeklyDelta > 0 && acceleration < 0) return 'Decelerating';
  if (weeklyDelta <= 0 && acceleration > 0) return 'Recovering';
  if (weeklyDelta <= 0 && acceleration < 0) return 'Deteriorating';
  return null;
}

function generateSectorInterpretation(metrics) {
  const {
    sectorName,
    currentRS,
    dailyDelta,
    weeklyDelta,
    monthlyDelta,
    acceleration,
    weeklyParticipationPct,
    dailyParticipationPct
  } = metrics;

  const hasWeekly = typeof weeklyDelta === 'number';
  const hasMonthly = typeof monthlyDelta === 'number';
  const hasAccel = typeof acceleration === 'number';
  const partPct = typeof weeklyParticipationPct === 'number' ? weeklyParticipationPct : dailyParticipationPct;
  const hasPart = typeof partPct === 'number';

  if (!hasWeekly && typeof dailyDelta !== 'number') {
    return {
      label: 'Insufficient Data',
      tone: 'grey',
      text: `${sectorName} has only 1 trading session recorded so far. Additional EOD sessions are needed for momentum analysis.`,
      why: 'Insufficient Data: At least 2 sessions needed for Daily Δ and 6 sessions for 5-session momentum.'
    };
  }

  // Use weeklyDelta when available, otherwise fall back to dailyDelta for directional cues
  const dirDelta = hasWeekly ? weeklyDelta : dailyDelta;
  const dirLabel = hasWeekly ? 'weekly' : 'daily';

  // High RS + Low participation check
  if (currentRS >= 65 && hasPart && partPct < 40 && dirDelta > 0) {
    return {
      label: 'Narrow Leadership',
      tone: 'amber',
      text: `Sector RS is strong (${currentRS.toFixed(1)}), but only ${partPct.toFixed(0)}% of constituents are improving. Leadership may be concentrated in a few stocks.`,
      why: `Narrow Leadership: Current RS >= 65 while constituent participation (${partPct.toFixed(0)}%) is below 40%.`
    };
  }

  // High RS + High participation + Positive momentum
  if (currentRS >= 60 && dirDelta > 0 && hasPart && partPct >= 70 && (!hasMonthly || monthlyDelta >= 0)) {
    return {
      label: 'Broad-Based Strength',
      tone: 'dark-green',
      text: `Strong RS (${currentRS.toFixed(1)}) with ${partPct.toFixed(0)}% of ${sectorName} constituents improving. Leadership is broad-based and intact.`,
      why: `Broad-Based Strength: RS >= 60, ${dirLabel} momentum positive (+${dirDelta.toFixed(2)}), and participation >= 70%.`
    };
  }

  // Strong RS + Positive Momentum (+ positive or neutral monthly)
  if (currentRS >= 50 && dirDelta > 0 && (!hasMonthly || monthlyDelta >= 0)) {
    const accelNote = hasAccel && acceleration > 0 ? ' Momentum is accelerating.' : '';
    return {
      label: 'Strong Leadership',
      tone: 'dark-green',
      text: `Strong sector leadership. ${sectorName} is outperforming (RS ${currentRS.toFixed(1)}) and its ${dirLabel} momentum remains positive.${accelNote}`,
      why: `Strong Leadership: Current RS >= 50 with positive ${dirLabel} momentum (+${dirDelta.toFixed(2)}).`
    };
  }

  // Strong RS + Conflicting monthly / weekly
  if (currentRS >= 50 && dirDelta > 0 && hasMonthly && monthlyDelta < 0) {
    return {
      label: 'Mixed Signals',
      tone: 'amber',
      text: `RS is improving over the ${dirLabel} window (+${dirDelta.toFixed(2)}), although monthly momentum (${monthlyDelta.toFixed(2)}) remains negative. Recovery is not yet confirmed.`,
      why: `Mixed Signals: Short-term ${dirLabel} momentum is positive while 21-session monthly Δ is negative.`
    };
  }

  // Strong RS + Negative Momentum
  if (currentRS >= 50 && dirDelta < 0) {
    return {
      label: hasAccel && acceleration < 0 ? 'Weakening' : 'Momentum Slowing',
      tone: 'amber',
      text: `RS remains above median (${currentRS.toFixed(1)}), but recent ${dirLabel} momentum (${dirDelta.toFixed(2)}) is fading. Watch for possible loss of leadership.`,
      why: `Momentum Slowing: Current RS >= 50, but ${dirLabel} Δ (${dirDelta.toFixed(2)}) turned negative.`
    };
  }

  // Weak RS + Positive Momentum (Early Recovery)
  if (currentRS < 50 && dirDelta > 0) {
    const accelText = hasAccel && acceleration > 0
      ? ' Momentum is accelerating faster than the prior 5 sessions.'
      : '';
    return {
      label: 'Early Recovery',
      tone: 'light-green',
      text: `Current RS (${currentRS.toFixed(1)}) is below market median, but ${dirLabel} momentum is positive (+${dirDelta.toFixed(2)}). Early recovery attempt.${accelText}`,
      why: `Early Recovery: Current RS < 50, but ${dirLabel} Δ (+${dirDelta.toFixed(2)}) is positive.`
    };
  }

  // Weak RS + Negative Momentum but Positive Acceleration (decline slowing)
  if (currentRS < 50 && dirDelta < 0 && hasAccel && acceleration > 0) {
    return {
      label: 'Mixed Signals',
      tone: 'amber',
      text: `RS remains weak (${currentRS.toFixed(1)}) and ${dirLabel} momentum is negative, though pace of decline is slowing (+${acceleration.toFixed(2)} acceleration).`,
      why: `Mixed Signals: ${dirLabel} Δ is negative, but 5D acceleration (+${acceleration.toFixed(2)}) is positive.`
    };
  }

  // Weak RS + Negative Momentum
  if (currentRS < 50 && dirDelta < 0) {
    return {
      label: 'Persistent Weakness',
      tone: 'red',
      text: `Persistent relative weakness. ${sectorName} (RS ${currentRS.toFixed(1)}) is underperforming and ${dirLabel} momentum (${dirDelta.toFixed(2)}) remains negative.`,
      why: `Persistent Weakness: Current RS < 50 and ${dirLabel} Δ (${dirDelta.toFixed(2)}) is negative.`
    };
  }

  return {
    label: 'Mixed Signals',
    tone: 'blue',
    text: `${sectorName} is holding steady near RS ${currentRS.toFixed(1)} with minimal net directional change.`,
    why: 'Mixed Signals: Directional RS change is near zero.'
  };
}

// Persist Stock RS snapshots (60-session retention) + detect genuine Sector RS events
async function persistRsIntelligenceSnapshots(db, tradingDate, universeList, sectorRecords) {
  if (!db || !tradingDate) return;
  try {
    await ensureRsIntelligenceIndexes(db);
    const nowDate = new Date();

    // 1. Save StockRSHistory snapshots for valid stocks
    if (Array.isArray(universeList) && universeList.length > 0) {
      const stockOps = [];
      for (const u of universeList) {
        if (!u || !u.symbol) continue;
        const sym = String(u.symbol).toUpperCase().trim();
        const sector = String(u.sector || '').trim();
        const rs = Number(u.rsScore ?? u.rsRating);
        if (!sector || !Number.isFinite(rs) || rs < 1 || rs > 99) continue;
        stockOps.push({
          updateOne: {
            filter: { symbol: sym, date: tradingDate },
            update: {
              $set: { date: tradingDate, symbol: sym, sector, rs: Number(rs.toFixed(2)), updatedAt: nowDate },
              $setOnInsert: { createdAt: nowDate }
            },
            upsert: true
          }
        });
      }
      if (stockOps.length > 0) {
        const stockHistCol = db.collection(STOCK_RS_HISTORY_COL);
        for (let i = 0; i < stockOps.length; i += 500) {
          await stockHistCol.bulkWrite(stockOps.slice(i, i + 500), { ordered: false });
        }

        // Enforce 60 distinct trading sessions retention
        const distinctDates = await stockHistCol.distinct('date');
        const sortedDates = distinctDates.filter(Boolean).sort();
        if (sortedDates.length > MAX_INTELLIGENCE_SESSIONS) {
          const cutoffDate = sortedDates[sortedDates.length - MAX_INTELLIGENCE_SESSIONS];
          await stockHistCol.deleteMany({ date: { $lt: cutoffDate } });
        }
      }
    }

    // 2. Detect genuine Sector RS transition events against prior trading session
    if (Array.isArray(sectorRecords) && sectorRecords.length > 0) {
      await generateSectorTransitionEvents(db, tradingDate);
    }

    invalidateRsIntelligenceCache();
  } catch (err) {
    console.warn('[RS-INTEL] Snapshot/event persistence notice:', err.message);
  }
}

async function generateSectorTransitionEvents(db, targetDate = null) {
  const secHistCol = db.collection('sector_rs_history');
  const eventsCol = db.collection(SECTOR_RS_EVENTS_COL);

  const distinctDates = (await secHistCol.distinct('tradingDate')).filter(Boolean).sort();
  if (distinctDates.length < 2) return 0;

  const latestDate = targetDate && distinctDates.includes(targetDate)
    ? targetDate
    : distinctDates[distinctDates.length - 1];
  const latestIdx = distinctDates.indexOf(latestDate);
  if (latestIdx < 1) return 0;

  // Fetch up to last 25 sessions before/including latestDate
  const windowDates = distinctDates.slice(Math.max(0, latestIdx - 25), latestIdx + 1);
  const docs = await secHistCol
    .find({ tradingDate: { $in: windowDates } }, { projection: { _id: 0, tradingDate: 1, sectorName: 1, sectorStrengthScore: 1 } })
    .toArray();

  const bySector = new Map();
  for (const d of docs) {
    if (!d.sectorName || !d.tradingDate) continue;
    if (!bySector.has(d.sectorName)) bySector.set(d.sectorName, new Map());
    bySector.get(d.sectorName).set(d.tradingDate, Number(d.sectorStrengthScore));
  }

  const prevDate = distinctDates[latestIdx - 1];
  const prev5Date = latestIdx >= 5 ? distinctDates[latestIdx - 5] : null;
  const prev6Date = latestIdx >= 6 ? distinctDates[latestIdx - 6] : null;
  const prev10Date = latestIdx >= 10 ? distinctDates[latestIdx - 10] : null;
  const prev11Date = latestIdx >= 11 ? distinctDates[latestIdx - 11] : null;
  const prev21Date = latestIdx >= 21 ? distinctDates[latestIdx - 21] : null;
  const prev22Date = latestIdx >= 22 ? distinctDates[latestIdx - 22] : null;

  const eventOps = [];
  const nowDate = new Date();

  const pushEvent = (sector, eventType, label, explanation, rs, severity) => {
    const key = `${latestDate}__${sector}__${eventType}`;
    eventOps.push({
      updateOne: {
        filter: { key },
        update: {
          $set: {
            key,
            date: latestDate,
            sector,
            eventType,
            label,
            explanation,
            rs: Number(rs.toFixed(2)),
            severity,
            updatedAt: nowDate
          },
          $setOnInsert: { createdAt: nowDate }
        },
        upsert: true
      }
    });
  };

  for (const [sector, dateMap] of bySector.entries()) {
    const curr = dateMap.get(latestDate);
    const prev = dateMap.get(prevDate);
    if (typeof curr !== 'number' || typeof prev !== 'number') continue;

    // 1 & 2: Crossed 50
    if (prev < 50 && curr >= 50) {
      pushEvent(sector, 'CROSS_ABOVE_50', 'Crossed Above RS 50', `${sector} moved above the 50 percentile threshold (${prev.toFixed(1)} → ${curr.toFixed(1)}).`, curr, 'green');
    } else if (prev >= 50 && curr < 50) {
      pushEvent(sector, 'CROSS_BELOW_50', 'Crossed Below RS 50', `${sector} slipped below the 50 percentile threshold (${prev.toFixed(1)} → ${curr.toFixed(1)}).`, curr, 'red');
    }

    // 3 & 4: Crossed 80
    if (prev < 80 && curr >= 80) {
      pushEvent(sector, 'CROSS_ABOVE_80', 'Entered Elite RS 80+', `${sector} crossed above RS 80 (${prev.toFixed(1)} → ${curr.toFixed(1)}), signaling top-quintile strength.`, curr, 'dark-green');
    } else if (prev >= 80 && curr < 80) {
      pushEvent(sector, 'CROSS_BELOW_80', 'Exited RS 80 Zone', `${sector} dropped below RS 80 (${prev.toFixed(1)} → ${curr.toFixed(1)}).`, curr, 'amber');
    }

    // 5D momentum & quadrant transitions
    const rs5 = prev5Date ? dateMap.get(prev5Date) : null;
    const rs6 = prev6Date ? dateMap.get(prev6Date) : null;
    if (typeof rs5 === 'number' && typeof rs6 === 'number') {
      const curr5D = curr - rs5;
      const prev5D = prev - rs6;

      if (prev5D <= 0 && curr5D > 0) {
        pushEvent(sector, 'MOM_5D_POS', 'Positive 5D Momentum Reversal', `5-session RS change turned positive (${prev5D.toFixed(2)} → +${curr5D.toFixed(2)}).`, curr, 'green');
      } else if (prev5D >= 0 && curr5D < 0) {
        pushEvent(sector, 'MOM_5D_NEG', 'Negative 5D Momentum Reversal', `5-session RS change turned negative (+${prev5D.toFixed(2)} → ${curr5D.toFixed(2)}).`, curr, 'red');
      }

      const currQuad = classifyRotationQuadrant(curr, curr5D).quadrant;
      const prevQuad = classifyRotationQuadrant(prev, prev5D).quadrant;
      if (prevQuad === 'Weakening' && currQuad === 'Leading') {
        pushEvent(sector, 'QUAD_LEADING', 'Entered Leading Quadrant', `RS is above 50 and 5-session momentum turned positive.`, curr, 'dark-green');
      } else if (prevQuad === 'Lagging' && currQuad === 'Improving') {
        pushEvent(sector, 'QUAD_IMPROVING', 'Entered Improving Quadrant', `RS remains below 50, but 5-session momentum turned positive (early recovery).`, curr, 'light-green');
      }

      // Acceleration transitions (requires 10/11 sessions prior)
      const rs10 = prev10Date ? dateMap.get(prev10Date) : null;
      const rs11 = prev11Date ? dateMap.get(prev11Date) : null;
      if (typeof rs10 === 'number' && typeof rs11 === 'number') {
        const currAccel = (curr - rs5) - (rs5 - rs10);
        const prevAccel = (prev - rs6) - (rs6 - rs11);
        if (prevAccel <= 0 && currAccel > 0) {
          pushEvent(sector, 'ACCEL_POS', 'RS Acceleration Turned Positive', `Recent 5-session RS momentum is now stronger than the preceding 5-session period.`, curr, 'green');
        } else if (prevAccel >= 0 && currAccel < 0) {
          pushEvent(sector, 'ACCEL_NEG', 'RS Acceleration Turned Negative', `Latest 5-session RS pace is slower than the preceding 5-session period.`, curr, 'amber');
        }
      }
    }

    // Monthly (21D) transitions
    const rs21 = prev21Date ? dateMap.get(prev21Date) : null;
    const rs22 = prev22Date ? dateMap.get(prev22Date) : null;
    if (typeof rs21 === 'number' && typeof rs22 === 'number') {
      const curr21D = curr - rs21;
      const prev21D = prev - rs22;
      if (prev21D <= 0 && curr21D > 0) {
        pushEvent(sector, 'MOM_21D_POS', 'Monthly RS Turned Positive', `21-session RS change moved from negative to positive (+${curr21D.toFixed(2)}).`, curr, 'dark-green');
      } else if (prev21D >= 0 && curr21D < 0) {
        pushEvent(sector, 'MOM_21D_NEG', 'Monthly RS Turned Negative', `21-session RS change turned negative (${curr21D.toFixed(2)}).`, curr, 'red');
      }
    }
  }

  if (eventOps.length > 0) {
    await eventsCol.bulkWrite(eventOps, { ordered: false });
  }
  return eventOps.length;
}

async function computeRsIntelligenceData(db, universeList) {
  const now = Date.now();
  if (cachedRsIntelligence && (now - cachedRsIntelligenceAt < RS_INTEL_CACHE_TTL_MS)) {
    return cachedRsIntelligence;
  }
  if (!db) {
    return { success: false, error: 'Database not connected' };
  }

  await ensureRsIntelligenceIndexes(db);

  const secCurCol = db.collection('sector_rs_current');
  const secHistCol = db.collection('sector_rs_history');
  const stockHistCol = db.collection(STOCK_RS_HISTORY_COL);
  const eventsCol = db.collection(SECTOR_RS_EVENTS_COL);

  const currentDocs = await secCurCol.find({}, { projection: { _id: 0 } }).sort({ rank: 1 }).toArray();
  const distinctSecDates = (await secHistCol.distinct('tradingDate')).filter(Boolean).sort();
  const sessionDates = distinctSecDates.slice(-MAX_INTELLIGENCE_SESSIONS);
  const latestDate = sessionDates[sessionDates.length - 1] || currentDocs[0]?.calculationDate || null;

  const histDocs = sessionDates.length > 0
    ? await secHistCol.find(
        { tradingDate: { $in: sessionDates } },
        { projection: { _id: 0, tradingDate: 1, sectorName: 1, sectorStrengthScore: 1, rank: 1 } }
      ).toArray()
    : [];

  const secDateMap = new Map();
  for (const h of histDocs) {
    if (!h.sectorName || !h.tradingDate) continue;
    if (!secDateMap.has(h.sectorName)) secDateMap.set(h.sectorName, new Map());
    secDateMap.get(h.sectorName).set(h.tradingDate, Number(h.sectorStrengthScore));
  }

  const nSess = sessionDates.length;
  const dCurr = latestDate;
  const dPrev1 = nSess >= 2 ? sessionDates[nSess - 2] : null;
  const dPrev5 = nSess >= 6 ? sessionDates[nSess - 6] : null;
  const dPrev6 = nSess >= 7 ? sessionDates[nSess - 7] : null;
  const dPrev10 = nSess >= 11 ? sessionDates[nSess - 11] : null;
  const dPrev21 = nSess >= 22 ? sessionDates[nSess - 22] : null;

  // Load stock-level RS history for participation (daily + 5D)
  const stockDates = (await stockHistCol.distinct('date')).filter(Boolean).sort();
  const stCurrDate = stockDates[stockDates.length - 1] || null;
  const stPrev1Date = stockDates.length >= 2 ? stockDates[stockDates.length - 2] : null;
  const stPrev5Date = stockDates.length >= 6 ? stockDates[stockDates.length - 6] : null;

  const stockCompareDates = [stCurrDate, stPrev1Date, stPrev5Date].filter(Boolean);
  const stockHistDocs = stockCompareDates.length >= 2
    ? await stockHistCol.find(
        { date: { $in: stockCompareDates } },
        { projection: { _id: 0, date: 1, symbol: 1, sector: 1, rs: 1 } }
      ).toArray()
    : [];

  // Map: sector -> symbol -> { curr, prev1, prev5 }
  const sectorStockChanges = new Map();
  for (const sd of stockHistDocs) {
    if (!sd.sector || !sd.symbol) continue;
    if (!sectorStockChanges.has(sd.sector)) sectorStockChanges.set(sd.sector, new Map());
    const symMap = sectorStockChanges.get(sd.sector);
    if (!symMap.has(sd.symbol)) symMap.set(sd.symbol, {});
    const rec = symMap.get(sd.symbol);
    if (sd.date === stCurrDate) rec.curr = Number(sd.rs);
    if (sd.date === stPrev1Date) rec.prev1 = Number(sd.rs);
    if (sd.date === stPrev5Date) rec.prev5 = Number(sd.rs);
  }

  const sectors = [];
  const accelCategories = { Accelerating: [], Decelerating: [], Recovering: [], Deteriorating: [] };
  const quadrantCounts = { Leading: 0, Improving: 0, Weakening: 0, Lagging: 0, Neutral: 0, 'Insufficient Data': 0 };
  const quadrantShifts = [];

  for (const cur of currentDocs) {
    const sectorName = cur.sectorName;
    const dMap = secDateMap.get(sectorName) || new Map();
    const currentRS = Number(cur.sectorStrengthScore ?? 0);
    const rsPrev1 = dPrev1 ? dMap.get(dPrev1) : null;
    const rsPrev5 = dPrev5 ? dMap.get(dPrev5) : null;
    const rsPrev6 = dPrev6 ? dMap.get(dPrev6) : null;
    const rsPrev10 = dPrev10 ? dMap.get(dPrev10) : null;
    const rsPrev21 = dPrev21 ? dMap.get(dPrev21) : null;

    const dailyDelta = typeof rsPrev1 === 'number' ? Number((currentRS - rsPrev1).toFixed(2)) : null;
    const weeklyDelta = typeof rsPrev5 === 'number' ? Number((currentRS - rsPrev5).toFixed(2)) : null;
    const monthlyDelta = typeof rsPrev21 === 'number' ? Number((currentRS - rsPrev21).toFixed(2)) : null;

    let latest5D = null;
    let prev5D = null;
    let acceleration = null;
    if (typeof rsPrev5 === 'number' && typeof rsPrev10 === 'number') {
      latest5D = Number((currentRS - rsPrev5).toFixed(2));
      prev5D = Number((rsPrev5 - rsPrev10).toFixed(2));
      acceleration = Number((latest5D - prev5D).toFixed(2));
    }

    const { quadrant, reason: quadrantReason } = classifyRotationQuadrant(currentRS, weeklyDelta);
    quadrantCounts[quadrant] = (quadrantCounts[quadrant] || 0) + 1;

    // Previous session quadrant shift detection
    if (typeof rsPrev1 === 'number' && typeof rsPrev6 === 'number') {
      const prev5Mom = Number((rsPrev1 - rsPrev6).toFixed(2));
      const prevQuad = classifyRotationQuadrant(rsPrev1, prev5Mom).quadrant;
      if (prevQuad !== quadrant && prevQuad !== 'Insufficient Data' && quadrant !== 'Insufficient Data') {
        quadrantShifts.push({ sectorName, from: prevQuad, to: quadrant, currentRS });
      }
    }

    const accelCat = classifyAccelerationCategory(weeklyDelta, acceleration);
    if (accelCat && accelCategories[accelCat]) {
      accelCategories[accelCat].push({
        sectorName,
        currentRS,
        latest5D,
        prev5D,
        acceleration,
        summary: accelCat === 'Accelerating'
          ? `${sectorName}: RS continues to improve (+${latest5D.toFixed(2)} vs +${prev5D.toFixed(2)} prior 5D). Positive acceleration.`
          : accelCat === 'Decelerating'
            ? `${sectorName}: RS remains positive over 5D (+${latest5D.toFixed(2)}), but pace slowed from +${prev5D.toFixed(2)}.`
            : accelCat === 'Recovering'
              ? `${sectorName}: Decline is slowing (${latest5D.toFixed(2)} vs ${prev5D.toFixed(2)} prior 5D), though 5D momentum is not yet positive.`
              : `${sectorName}: Weakness is accelerating (${latest5D.toFixed(2)} vs ${prev5D.toFixed(2)} prior 5D).`
      });
    }

    // Participation metrics from StockRSHistory
    let dailyParticipationPct = null;
    let weeklyParticipationPct = null;
    let dailyImprovingCount = 0;
    let dailyDecliningCount = 0;
    let dailyEligibleCount = 0;
    let weeklyImprovingCount = 0;
    let weeklyDecliningCount = 0;
    let weeklyEligibleCount = 0;

    const symMap = sectorStockChanges.get(sectorName);
    if (symMap) {
      for (const rec of symMap.values()) {
        if (typeof rec.curr === 'number' && typeof rec.prev1 === 'number') {
          dailyEligibleCount++;
          if (rec.curr > rec.prev1) dailyImprovingCount++;
          else if (rec.curr < rec.prev1) dailyDecliningCount++;
        }
        if (typeof rec.curr === 'number' && typeof rec.prev5 === 'number') {
          weeklyEligibleCount++;
          if (rec.curr > rec.prev5) weeklyImprovingCount++;
          else if (rec.curr < rec.prev5) weeklyDecliningCount++;
        }
      }
      if (dailyEligibleCount > 0) {
        dailyParticipationPct = Number(((dailyImprovingCount / dailyEligibleCount) * 100).toFixed(1));
      }
      if (weeklyEligibleCount > 0) {
        weeklyParticipationPct = Number(((weeklyImprovingCount / weeklyEligibleCount) * 100).toFixed(1));
      }
    }

    const totalStocks = Number(cur.totalStocks || cur.validStocks || 0);
    const dataCoveragePct = totalStocks > 0 && dailyEligibleCount > 0
      ? Number(((dailyEligibleCount / totalStocks) * 100).toFixed(1))
      : null;

    const interpretation = generateSectorInterpretation({
      sectorName,
      currentRS,
      dailyDelta,
      weeklyDelta,
      monthlyDelta,
      acceleration,
      weeklyParticipationPct,
      dailyParticipationPct
    });

    sectors.push({
      sectorName,
      rank: cur.rank,
      currentRS: Number(currentRS.toFixed(2)),
      averageRS: cur.averageRS,
      medianRS: cur.medianRS,
      rsBreadth80: cur.rsBreadth80,
      rsBreadth60: cur.rsBreadth60,
      totalStocks,
      validStocks: Number(cur.validStocks || 0),
      dailyDelta,
      weeklyDelta,
      monthlyDelta,
      latest5D,
      prev5D,
      acceleration,
      accelCategory: accelCat,
      quadrant,
      quadrantReason,
      dailyParticipationPct,
      weeklyParticipationPct,
      dailyImprovingCount,
      dailyDecliningCount,
      dailyEligibleCount,
      weeklyImprovingCount,
      weeklyDecliningCount,
      weeklyEligibleCount,
      dataCoveragePct,
      interpretation
    });
  }

  // Sort default: Monthly Δ desc -> Weekly Δ desc -> Daily Δ desc -> Current RS desc
  sectors.sort((a, b) => {
    const mA = typeof a.monthlyDelta === 'number' ? a.monthlyDelta : -9999;
    const mB = typeof b.monthlyDelta === 'number' ? b.monthlyDelta : -9999;
    if (mB !== mA) return mB - mA;
    const wA = typeof a.weeklyDelta === 'number' ? a.weeklyDelta : -9999;
    const wB = typeof b.weeklyDelta === 'number' ? b.weeklyDelta : -9999;
    if (wB !== wA) return wB - wA;
    const dA = typeof a.dailyDelta === 'number' ? a.dailyDelta : -9999;
    const dB = typeof b.dailyDelta === 'number' ? b.dailyDelta : -9999;
    if (dB !== dA) return dB - dA;
    return b.currentRS - a.currentRS;
  });

  // Sort acceleration buckets by magnitude
  accelCategories.Accelerating.sort((a, b) => b.acceleration - a.acceleration);
  accelCategories.Recovering.sort((a, b) => b.acceleration - a.acceleration);
  accelCategories.Decelerating.sort((a, b) => a.acceleration - b.acceleration);
  accelCategories.Deteriorating.sort((a, b) => a.acceleration - b.acceleration);

  // Market Pulse summary cards (exclude sectors with 0 valid rated stocks from strongest/weakest)
  const ratedSectors = sectors.filter(s => s.validStocks > 0);
  const byRank = [...(ratedSectors.length > 0 ? ratedSectors : sectors)].sort((a, b) => b.currentRS - a.currentRS);
  const strongest = byRank[0] || null;
  const weakest = byRank[byRank.length - 1] || null;
  const improvingDaily = sectors.filter(s => typeof s.dailyDelta === 'number' && s.dailyDelta > 0);
  const decliningDaily = sectors.filter(s => typeof s.dailyDelta === 'number' && s.dailyDelta < 0);
  const acceleratingSectors = sectors.filter(s => typeof s.acceleration === 'number' && s.acceleration > 0);
  const withPart = sectors
    .filter(s => typeof (s.weeklyParticipationPct ?? s.dailyParticipationPct) === 'number')
    .sort((a, b) => (b.weeklyParticipationPct ?? b.dailyParticipationPct) - (a.weeklyParticipationPct ?? a.dailyParticipationPct));
  const broadest = withPart[0] || null;

  const marketPulse = {
    totalSectors: sectors.length,
    improvingCount: nSess >= 2 ? improvingDaily.length : null,
    decliningCount: nSess >= 2 ? decliningDaily.length : null,
    strongestSector: strongest ? { sectorName: strongest.sectorName, rs: strongest.currentRS } : null,
    weakestSector: weakest ? { sectorName: weakest.sectorName, rs: weakest.currentRS } : null,
    acceleratingCount: nSess >= 11 ? acceleratingSectors.length : null,
    broadestSector: broadest
      ? {
          sectorName: broadest.sectorName,
          pct: broadest.weeklyParticipationPct ?? broadest.dailyParticipationPct,
          basis: typeof broadest.weeklyParticipationPct === 'number' ? '5D' : '1D'
        }
      : null
  };

  // Dynamic Rotation Summary
  const rotationSummary = (() => {
    if (nSess < 6) {
      return `Rotation quadrants require 6 trading sessions of history (currently ${nSess} session${nSess === 1 ? '' : 's'} recorded). Daily changes are shown where available.`;
    }
    const entries = Object.entries(quadrantCounts).filter(([k, v]) => v > 0 && k !== 'Insufficient Data' && k !== 'Neutral');
    entries.sort((a, b) => b[1] - a[1]);
    const topQ = entries[0]?.[0];
    if (topQ === 'Leading') {
      return `Most sectors (${quadrantCounts.Leading} of ${sectors.length}) are in the Leading quadrant. Relative strength is concentrated in already strong sectors.`;
    }
    if (topQ === 'Improving') {
      return `Many sectors (${quadrantCounts.Improving} of ${sectors.length}) sit in Improving. This points to early sector rotation among laggards.`;
    }
    if (topQ === 'Weakening') {
      return `A large share (${quadrantCounts.Weakening} of ${sectors.length}) are in Weakening. Previously strong sectors are losing short-term momentum.`;
    }
    if (topQ === 'Lagging') {
      return `Most sectors (${quadrantCounts.Lagging} of ${sectors.length}) remain in Lagging. Broad sector-level relative strength is weak.`;
    }
    return `Sector rotation is balanced across quadrants (Leading: ${quadrantCounts.Leading}, Improving: ${quadrantCounts.Improving}, Weakening: ${quadrantCounts.Weakening}, Lagging: ${quadrantCounts.Lagging}).`;
  })();

  // Fetch recent Sector RS Events (latest 60)
  let events = await eventsCol.find({}, { projection: { _id: 0 } }).sort({ date: -1, rs: -1 }).limit(60).toArray();
  if (events.length === 0 && nSess >= 2) {
    // Generate transitions for up to latest 5 sessions if empty
    const backfillDates = sessionDates.slice(-5);
    for (const dt of backfillDates) {
      await generateSectorTransitionEvents(db, dt);
    }
    events = await eventsCol.find({}, { projection: { _id: 0 } }).sort({ date: -1, rs: -1 }).limit(60).toArray();
  }

  const payload = {
    success: true,
    latestDate,
    sessionsCount: nSess,
    stockSessionsCount: stockDates.length,
    marketPulse,
    quadrantCounts,
    quadrantShifts,
    rotationSummary,
    accelCategories,
    sectors,
    events
  };

  cachedRsIntelligence = payload;
  cachedRsIntelligenceAt = now;
  return payload;
}

async function computeSectorDetailData(db, universeList, rawSectorName) {
  const sectorName = String(rawSectorName || '').trim();
  if (!sectorName) return { success: false, error: 'Sector name is required' };

  const intel = await computeRsIntelligenceData(db, universeList);
  const sectorSummary = (intel.sectors || []).find(s => s.sectorName.toLowerCase() === sectorName.toLowerCase());
  if (!sectorSummary) return { success: false, error: `Sector "${sectorName}" not found` };

  const secHistCol = db.collection('sector_rs_history');
  const stockHistCol = db.collection(STOCK_RS_HISTORY_COL);

  const histRows = await secHistCol
    .find({ sectorName: sectorSummary.sectorName }, { projection: { _id: 0, tradingDate: 1, sectorStrengthScore: 1, rank: 1 } })
    .sort({ tradingDate: 1 })
    .toArray();
  const series = histRows.slice(-MAX_INTELLIGENCE_SESSIONS);

  // Moving averages (5-session & 21-session)
  const history = series.map((pt, idx) => {
    const rs = Number(pt.sectorStrengthScore);
    let ma5 = null;
    if (idx >= 4) {
      const slice5 = series.slice(idx - 4, idx + 1);
      ma5 = Number((slice5.reduce((s, x) => s + Number(x.sectorStrengthScore), 0) / 5).toFixed(2));
    }
    let ma21 = null;
    if (idx >= 20) {
      const slice21 = series.slice(idx - 20, idx + 1);
      ma21 = Number((slice21.reduce((s, x) => s + Number(x.sectorStrengthScore), 0) / 21).toFixed(2));
    }
    return { date: pt.tradingDate, rs: Number(rs.toFixed(2)), rank: pt.rank, ma5, ma21 };
  });

  // Consistency / Persistence over 5, 10, 21 sessions
  const calcConsistency = (windowLen) => {
    if (history.length < 2) return null;
    const needed = Math.min(windowLen, history.length - 1);
    if (needed < 1) return null;
    let pos = 0;
    let neg = 0;
    const startIdx = history.length - needed;
    for (let i = startIdx; i < history.length; i++) {
      const diff = history[i].rs - history[i - 1].rs;
      if (diff > 0) pos++;
      else if (diff < 0) neg++;
    }
    return {
      sessions: needed,
      positive: pos,
      negative: neg,
      pct: Number(((pos / needed) * 100).toFixed(0))
    };
  };

  const consistency = {
    s5: calcConsistency(5),
    s10: calcConsistency(10),
    s21: calcConsistency(21)
  };

  // Chart narrative
  let chartNarrative = 'Insufficient historical sessions to describe a multi-week trend.';
  if (history.length >= 2) {
    const latest = history[history.length - 1].rs;
    const above80Count = history.slice(-10).filter(h => h.rs >= 80).length;
    if (above80Count >= Math.min(5, history.length)) {
      chartNarrative = `RS has remained above 80 for ${above80Count} of the last ${Math.min(10, history.length)} sessions, indicating sustained relative strength.`;
    } else if (typeof sectorSummary.monthlyDelta === 'number' && sectorSummary.monthlyDelta > 8) {
      chartNarrative = 'RS has been rising consistently over the last few weeks.';
    } else if (latest >= 50 && typeof sectorSummary.weeklyDelta === 'number' && sectorSummary.weeklyDelta < -3) {
      chartNarrative = 'RS recently peaked above 50 and has started pulling back.';
    } else if (latest < 50 && typeof sectorSummary.weeklyDelta === 'number' && sectorSummary.weeklyDelta > 2) {
      chartNarrative = 'RS is recovering from a period below 50.';
    } else if (typeof sectorSummary.dailyDelta === 'number') {
      chartNarrative = sectorSummary.dailyDelta >= 0
        ? `RS ticked up by +${sectorSummary.dailyDelta.toFixed(2)} in the latest session.`
        : `RS eased by ${sectorSummary.dailyDelta.toFixed(2)} in the latest session.`;
    }
  }

  // Constituent stocks from MasterUniverse + StockRSHistory
  const stockDates = (await stockHistCol.distinct('date')).filter(Boolean).sort();
  const dCurr = stockDates[stockDates.length - 1] || null;
  const dPrev1 = stockDates.length >= 2 ? stockDates[stockDates.length - 2] : null;
  const dPrev5 = stockDates.length >= 6 ? stockDates[stockDates.length - 6] : null;
  const dPrev21 = stockDates.length >= 22 ? stockDates[stockDates.length - 22] : null;
  const compareDates = [dCurr, dPrev1, dPrev5, dPrev21].filter(Boolean);

  const stDocs = compareDates.length > 0
    ? await stockHistCol.find(
        { sector: sectorSummary.sectorName, date: { $in: compareDates } },
        { projection: { _id: 0, date: 1, symbol: 1, rs: 1 } }
      ).toArray()
    : [];

  const stHistBySym = new Map();
  for (const sd of stDocs) {
    if (!stHistBySym.has(sd.symbol)) stHistBySym.set(sd.symbol, {});
    const rec = stHistBySym.get(sd.symbol);
    if (sd.date === dCurr) rec.curr = Number(sd.rs);
    if (sd.date === dPrev1) rec.prev1 = Number(sd.rs);
    if (sd.date === dPrev5) rec.prev5 = Number(sd.rs);
    if (sd.date === dPrev21) rec.prev21 = Number(sd.rs);
  }

  const constituents = [];
  for (const u of (universeList || [])) {
    if (!u || !u.symbol) continue;
    if (String(u.sector || '').trim() !== sectorSummary.sectorName) continue;
    const sym = String(u.symbol).toUpperCase().trim();
    const rs = Number(u.rsScore ?? u.rsRating);
    const validRs = Number.isFinite(rs) && rs >= 1 && rs <= 99 ? Number(rs.toFixed(2)) : null;
    const h = stHistBySym.get(sym) || {};
    const refCurr = validRs !== null ? validRs : (typeof h.curr === 'number' ? h.curr : null);

    constituents.push({
      symbol: sym,
      name: u.name || sym,
      rs: validRs,
      dailyDelta: refCurr !== null && typeof h.prev1 === 'number' ? Number((refCurr - h.prev1).toFixed(2)) : null,
      weeklyDelta: refCurr !== null && typeof h.prev5 === 'number' ? Number((refCurr - h.prev5).toFixed(2)) : null,
      monthlyDelta: refCurr !== null && typeof h.prev21 === 'number' ? Number((refCurr - h.prev21).toFixed(2)) : null,
      price: Number(u.price || u.ltp || 0) || null,
      changePercent: typeof u.changePercent === 'number' ? Number(u.changePercent.toFixed(2)) : null,
      rvol: typeof u.rvol === 'number' ? Number(u.rvol.toFixed(2)) : null
    });
  }

  constituents.sort((a, b) => (b.rs ?? -1) - (a.rs ?? -1));

  // Leadership Concentration (prefer weeklyDelta, fall back to dailyDelta)
  const deltaKey = dPrev5 ? 'weeklyDelta' : (dPrev1 ? 'dailyDelta' : null);
  let concentration = { available: false, text: 'At least 2 stock-RS sessions are required to evaluate leadership concentration.' };
  if (deltaKey) {
    const eligible = constituents.filter(c => typeof c[deltaKey] === 'number');
    if (eligible.length >= 3) {
      const improving = eligible.filter(c => c[deltaKey] > 0).sort((a, b) => b[deltaKey] - a[deltaKey]);
      const top5 = improving.slice(0, 5);
      const top5Syms = new Set(top5.map(t => t.symbol));
      const rest = eligible.filter(c => !top5Syms.has(c.symbol));
      const avgTop5 = top5.length > 0 ? Number((top5.reduce((s, x) => s + x[deltaKey], 0) / top5.length).toFixed(2)) : 0;
      const avgRest = rest.length > 0 ? Number((rest.reduce((s, x) => s + x[deltaKey], 0) / rest.length).toFixed(2)) : 0;
      const pctImproving = Number(((improving.length / eligible.length) * 100).toFixed(1));

      let label = 'Mixed leadership';
      let text = 'A few leading stocks are improving, while the remaining constituents show mixed behaviour.';
      if (pctImproving >= 65 && avgRest > 0) {
        label = 'Broad-based leadership';
        text = `Broad-based leadership: ${pctImproving}% of eligible constituents are improving across the sector.`;
      } else if (pctImproving < 45 && top5.length > 0 && avgTop5 > 2 && avgRest <= 0) {
        label = 'Concentrated leadership';
        text = `Concentrated leadership: Top ${top5.length} gainers average +${avgTop5.toFixed(2)} RS, while remaining constituents average ${avgRest.toFixed(2)}.`;
      }

      concentration = {
        available: true,
        basis: deltaKey === 'weeklyDelta' ? '5-Session' : '1-Session',
        label,
        text,
        top5: top5.map(t => ({ symbol: t.symbol, rs: t.rs, delta: t[deltaKey] })),
        avgTop5,
        avgRest,
        pctImproving,
        eligibleCount: eligible.length
      };
    }
  }

  return {
    success: true,
    sector: sectorSummary,
    history,
    chartNarrative,
    consistency,
    concentration,
    constituents
  };
}

module.exports = {
  ensureRsIntelligenceIndexes,
  persistRsIntelligenceSnapshots,
  computeRsIntelligenceData,
  computeSectorDetailData,
  invalidateRsIntelligenceCache
};
