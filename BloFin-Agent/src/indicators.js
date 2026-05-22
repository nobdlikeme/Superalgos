'use strict';

/**
 * Technical indicators computed from OHLCV arrays.
 * All functions expect closes/highs/lows as plain number arrays (oldest first).
 */

function ema(values, period) {
    if (values.length < period) return [];
    const k = 2 / (period + 1);
    const result = [];
    let prev = values.slice(0, period).reduce((a, b) => a + b, 0) / period;
    result.push(prev);
    for (let i = period; i < values.length; i++) {
        prev = values[i] * k + prev * (1 - k);
        result.push(prev);
    }
    return result;
}

function rsi(closes, period = 14) {
    if (closes.length <= period) return [];
    let gains = 0, losses = 0;
    for (let i = 1; i <= period; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff >= 0) gains += diff; else losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    const result = [];
    for (let i = period + 1; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
        avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        result.push(100 - 100 / (1 + rs));
    }
    return result;
}

function atr(highs, lows, closes, period = 14) {
    if (closes.length < 2) return [];
    const trs = [];
    for (let i = 1; i < closes.length; i++) {
        const hl = highs[i] - lows[i];
        const hc = Math.abs(highs[i] - closes[i - 1]);
        const lc = Math.abs(lows[i] - closes[i - 1]);
        trs.push(Math.max(hl, hc, lc));
    }
    if (trs.length < period) return [];
    let prev = trs.slice(0, period).reduce((a, b) => a + b, 0) / period;
    const result = [prev];
    for (let i = period; i < trs.length; i++) {
        prev = (prev * (period - 1) + trs[i]) / period;
        result.push(prev);
    }
    return result;
}

function sma(values, period) {
    if (values.length < period) return [];
    const result = [];
    for (let i = period - 1; i < values.length; i++) {
        const sum = values.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
        result.push(sum / period);
    }
    return result;
}

/**
 * Compute all signals needed by the strategy from an OHLCV array.
 * ohlcv: [[timestamp, open, high, low, close, volume], ...]
 * Returns the computed values at the current (last) candle, or null if insufficient data.
 */
function computeSignals(ohlcv, config) {
    const { EMA_FAST, EMA_SLOW, EMA_TREND, RSI_PERIOD, ATR_PERIOD, VOLUME_MULTIPLIER } = config;
    const minLen = Math.max(EMA_TREND, RSI_PERIOD, ATR_PERIOD) + 10;
    if (ohlcv.length < minLen) return null;

    const closes = ohlcv.map(c => c[4]);
    const highs = ohlcv.map(c => c[2]);
    const lows = ohlcv.map(c => c[3]);
    const volumes = ohlcv.map(c => c[5]);

    const emaFastArr = ema(closes, EMA_FAST);
    const emaSlowArr = ema(closes, EMA_SLOW);
    const emaTrendArr = ema(closes, EMA_TREND);
    const rsiArr = rsi(closes, RSI_PERIOD);
    const atrArr = atr(highs, lows, closes, ATR_PERIOD);

    // Last two values for crossover detection
    const last = (arr) => arr[arr.length - 1];
    const prev = (arr) => arr[arr.length - 2];

    const curFast = last(emaFastArr);
    const prvFast = prev(emaFastArr);
    const curSlow = last(emaSlowArr);
    const prvSlow = prev(emaSlowArr);
    const curTrend = last(emaTrendArr);
    const curRsi = last(rsiArr);
    const curAtr = last(atrArr);
    const curClose = last(closes);

    // Volume: last bar vs 20-bar average
    const recentVols = volumes.slice(-21, -1);
    const avgVolume = recentVols.reduce((a, b) => a + b, 0) / recentVols.length;
    const curVolume = last(volumes);
    const volumeOk = curVolume >= avgVolume * VOLUME_MULTIPLIER;

    // EMA crossover
    const bullishCross = prvFast <= prvSlow && curFast > curSlow;
    const bearishCross = prvFast >= prvSlow && curFast < curSlow;

    // Trend filter
    const uptrend = curClose > curTrend;
    const downtrend = curClose < curTrend;

    return {
        close: curClose,
        emaFast: curFast,
        emaSlow: curSlow,
        emaTrend: curTrend,
        rsi: curRsi,
        atr: curAtr,
        volumeOk,
        bullishCross,
        bearishCross,
        uptrend,
        downtrend,
    };
}

module.exports = { ema, rsi, atr, sma, computeSignals };
