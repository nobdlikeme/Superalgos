'use strict';

const { computeSignals } = require('./indicators');

/**
 * EMA Crossover + RSI + Funding Rate Momentum Strategy for BloFin Perps.
 *
 * Entry rules (Long):
 *   1. Price is above EMA_TREND (bullish macro trend)
 *   2. EMA_FAST crosses above EMA_SLOW (momentum trigger)
 *   3. RSI is between 45–70 (momentum without being overbought)
 *   4. Volume is >= VOLUME_MULTIPLIER * 20-bar average (liquidity confirmation)
 *   5. Funding rate < +FUNDING_RATE_LIMIT (avoid expensive longs)
 *
 * Entry rules (Short):
 *   1. Price is below EMA_TREND (bearish macro trend)
 *   2. EMA_FAST crosses below EMA_SLOW (momentum trigger)
 *   3. RSI is between 30–55 (bearish momentum without being oversold)
 *   4. Volume >= VOLUME_MULTIPLIER * 20-bar average
 *   5. Funding rate > -FUNDING_RATE_LIMIT (avoid expensive shorts)
 *
 * Exit rules:
 *   - Hard stop loss: STOP_LOSS_ATR * ATR from entry
 *   - Take profit: TAKE_PROFIT_ATR * ATR from entry
 *   - Trailing stop activates after TRAILING_TRIGGER_ATR * ATR of profit
 */
class Strategy {
    constructor(config, logger) {
        this.config = config;
        this.logger = logger;
    }

    /**
     * Evaluate a market and return a signal.
     * @param {string} symbol
     * @param {Array}  ohlcv        - [[ts, o, h, l, c, vol], ...]
     * @param {number} fundingRate  - current funding rate (e.g. 0.0001 = 0.01%)
     * @returns {'long'|'short'|null}
     */
    evaluate(symbol, ohlcv, fundingRate) {
        const signals = computeSignals(ohlcv, this.config);
        if (!signals) {
            this.logger.debug(`${symbol}: insufficient candle data`);
            return null;
        }

        const { FUNDING_RATE_LIMIT } = this.config;
        const { close, rsi, atr, volumeOk, bullishCross, bearishCross, uptrend, downtrend } = signals;

        this.logger.debug(
            `${symbol}: close=${close.toFixed(4)}, RSI=${rsi.toFixed(1)}, ` +
            `ATR=${atr.toFixed(4)}, vol_ok=${volumeOk}, ` +
            `cross=+${bullishCross}/-${bearishCross}, funding=${(fundingRate * 100).toFixed(4)}%`
        );

        // Long signal
        if (
            uptrend &&
            bullishCross &&
            rsi > 45 && rsi < 70 &&
            volumeOk &&
            fundingRate < FUNDING_RATE_LIMIT
        ) {
            this.logger.info(`${symbol}: LONG signal — RSI=${rsi.toFixed(1)}, funding=${(fundingRate * 100).toFixed(4)}%`);
            return 'long';
        }

        // Short signal
        if (
            downtrend &&
            bearishCross &&
            rsi > 30 && rsi < 55 &&
            volumeOk &&
            fundingRate > -FUNDING_RATE_LIMIT
        ) {
            this.logger.info(`${symbol}: SHORT signal — RSI=${rsi.toFixed(1)}, funding=${(fundingRate * 100).toFixed(4)}%`);
            return 'short';
        }

        return null;
    }

    /**
     * Summarise current market state for logging / dashboard.
     */
    describe(symbol, ohlcv, fundingRate) {
        const s = computeSignals(ohlcv, this.config);
        if (!s) return `${symbol}: no data`;
        return (
            `${symbol} | price=${s.close.toFixed(4)} ` +
            `trend=${s.uptrend ? '▲' : '▼'} ` +
            `RSI=${s.rsi.toFixed(1)} ` +
            `ATR=${s.atr.toFixed(4)} ` +
            `funding=${(fundingRate * 100).toFixed(4)}%`
        );
    }
}

module.exports = Strategy;
