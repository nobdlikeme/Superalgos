'use strict';

/**
 * ONDO-USDT-SWAP signal scanner.
 * Fetches live candles from BloFin (no API key needed for public data)
 * and prints the current signal state.
 *
 * Usage:  node scan-ondo.js
 */

const ccxt = require('ccxt');
const { computeSignals } = require('./src/indicators');

const SYMBOL   = 'ONDO/USDT:USDT';
const TIMEFRAME = '15m';
const LIMIT     = 220;

const CONFIG = {
    EMA_FAST:          9,
    EMA_SLOW:          21,
    EMA_TREND:         50,
    RSI_PERIOD:        14,
    ATR_PERIOD:        14,
    VOLUME_MULTIPLIER: 1.3,
    STOP_LOSS_ATR:     2.0,
    TAKE_PROFIT_ATR:   4.0,
    FUNDING_RATE_LIMIT: 0.0008,
};

function bar(value, min, max, width = 30) {
    const pct   = Math.max(0, Math.min(1, (value - min) / (max - min)));
    const filled = Math.round(pct * width);
    return '[' + '█'.repeat(filled) + '░'.repeat(width - filled) + ']';
}

function trendLabel(up) {
    return up ? '▲ UPTREND  ' : '▼ DOWNTREND';
}

function signal(s, fundingRate) {
    const longOk  = s.uptrend   && s.bullishCross && s.rsi > 45 && s.rsi < 70 && s.volumeOk && fundingRate <  CONFIG.FUNDING_RATE_LIMIT;
    const shortOk = s.downtrend && s.bearishCross  && s.rsi > 30 && s.rsi < 55 && s.volumeOk && fundingRate > -CONFIG.FUNDING_RATE_LIMIT;
    if (longOk)  return '🟢 LONG  SIGNAL';
    if (shortOk) return '🔴 SHORT SIGNAL';
    return '⬜ NO SIGNAL   ';
}

async function main() {
    const exchange = new ccxt.blofin({ enableRateLimit: true });

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('  ONDO-USDT-SWAP  |  BloFin Perps  |  15m');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
    process.stdout.write('Fetching data…');

    let ohlcv, fundingRate;
    try {
        [ohlcv, fundingRate] = await Promise.all([
            exchange.fetchOHLCV(SYMBOL, TIMEFRAME, undefined, LIMIT),
            exchange.fetchFundingRate(SYMBOL).then(r => r.fundingRate || 0).catch(() => 0),
        ]);
    } catch (err) {
        console.error('\nFailed to fetch data:', err.message);
        process.exit(1);
    }

    process.stdout.write(' done.\n\n');

    const s = computeSignals(ohlcv, CONFIG);
    if (!s) {
        console.log('Not enough candle data yet.');
        return;
    }

    const latestCandle  = ohlcv[ohlcv.length - 1];
    const candleTime    = new Date(latestCandle[0]).toUTCString();
    const slPrice       = s.uptrend
        ? (s.close - s.atr * CONFIG.STOP_LOSS_ATR).toFixed(4)
        : (s.close + s.atr * CONFIG.STOP_LOSS_ATR).toFixed(4);
    const tpPrice       = s.uptrend
        ? (s.close + s.atr * CONFIG.TAKE_PROFIT_ATR).toFixed(4)
        : (s.close - s.atr * CONFIG.TAKE_PROFIT_ATR).toFixed(4);

    const sig = signal(s, fundingRate);

    // Why no signal breakdown
    const reasons = [];
    if (!s.uptrend && !s.downtrend) reasons.push('price between EMAs (no clear trend)');
    if (!s.bullishCross && !s.bearishCross) reasons.push('no EMA 9/21 crossover this candle');
    if (s.rsi >= 70)   reasons.push(`RSI overbought (${s.rsi.toFixed(1)})`);
    if (s.rsi <= 30)   reasons.push(`RSI oversold (${s.rsi.toFixed(1)})`);
    if (!s.volumeOk)   reasons.push('volume below 1.3× average');
    if (Math.abs(fundingRate) >= CONFIG.FUNDING_RATE_LIMIT)
        reasons.push(`funding rate too high (${(fundingRate*100).toFixed(4)}%)`);

    console.log(`  Last candle : ${candleTime}`);
    console.log(`  Price       : $${s.close.toFixed(4)}`);
    console.log(`  Trend       : ${trendLabel(s.uptrend)}`);
    console.log(`  EMA 9/21    : ${s.emaFast.toFixed(4)} / ${s.emaSlow.toFixed(4)}`);
    console.log(`  EMA 50      : ${s.emaTrend.toFixed(4)}`);
    console.log('');
    console.log(`  RSI (14)    : ${s.rsi.toFixed(1).padStart(5)}  ${bar(s.rsi, 0, 100)}`);
    console.log(`  ATR (14)    : $${s.atr.toFixed(4)}`);
    console.log(`  Volume ok   : ${s.volumeOk ? '✓ yes' : '✗ no (below 1.3× avg)'}`);
    console.log(`  Funding     : ${(fundingRate * 100).toFixed(4)}%`);
    console.log('');
    console.log(`  EMA cross   : bull=${s.bullishCross} | bear=${s.bearishCross}`);
    console.log('');
    console.log('  ┌─────────────────────────────────┐');
    console.log(`  │  SIGNAL: ${sig}  │`);
    console.log('  └─────────────────────────────────┘');
    console.log('');

    if (sig !== '⬜ NO SIGNAL   ') {
        const side = sig.includes('LONG') ? 'long' : 'short';
        console.log(`  If ${side} entry taken at $${s.close.toFixed(4)}:`);
        console.log(`    Stop loss   → $${slPrice}  (${CONFIG.STOP_LOSS_ATR}× ATR)`);
        console.log(`    Take profit → $${tpPrice}  (${CONFIG.TAKE_PROFIT_ATR}× ATR)`);
        console.log(`    R : R ratio    1 : ${(CONFIG.TAKE_PROFIT_ATR / CONFIG.STOP_LOSS_ATR).toFixed(1)}`);
    } else {
        console.log('  Waiting for signal. Blockers:');
        reasons.forEach(r => console.log(`    • ${r}`));
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

main().catch(err => { console.error(err.message); process.exit(1); });
