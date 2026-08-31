'use strict';

/**
 * Position sizing and risk management for BloFin perps.
 */
class RiskManager {
    constructor(config, logger) {
        this.config = config;
        this.logger = logger;
    }

    /**
     * Calculate position size in contracts given account balance and ATR stop.
     * Sizes so that the worst-case stop loss equals RISK_PER_TRADE * balance.
     *
     * @param {number} balance     - USDT account balance
     * @param {number} entryPrice  - Expected entry price
     * @param {number} stopPrice   - Stop loss price
     * @param {number} contractSize - Contract size in base asset (1 for linear USDT perps)
     * @returns {{ contracts: number, notional: number, leverage: number }}
     */
    sizePosition(balance, entryPrice, stopPrice, contractSize = 1) {
        const { RISK_PER_TRADE, MAX_LEVERAGE } = this.config;
        const riskUSD = balance * RISK_PER_TRADE;
        const stopDistancePct = Math.abs(entryPrice - stopPrice) / entryPrice;

        // Contracts = risk $ / (entry * stop_distance_pct * contract_size)
        let contracts = riskUSD / (entryPrice * stopDistancePct * contractSize);
        const notional = contracts * entryPrice * contractSize;
        let leverage = notional / balance;

        if (leverage > MAX_LEVERAGE) {
            leverage = MAX_LEVERAGE;
            contracts = (balance * MAX_LEVERAGE) / (entryPrice * contractSize);
            this.logger.warn(`Position capped at ${MAX_LEVERAGE}x leverage`);
        }

        // Floor to 3 decimal places (BloFin minimum)
        contracts = Math.floor(contracts * 1000) / 1000;

        this.logger.info(`Sizing: balance=${balance.toFixed(2)} USDT, risk=${riskUSD.toFixed(2)} USDT, ` +
            `stop=${stopDistancePct.toFixed(4) * 100}%, contracts=${contracts}, leverage=${leverage.toFixed(1)}x`);

        return { contracts, notional: contracts * entryPrice * contractSize, leverage };
    }

    /**
     * Calculate stop-loss and take-profit prices.
     */
    calculateLevels(entryPrice, side, atr) {
        const { STOP_LOSS_ATR, TAKE_PROFIT_ATR } = this.config;
        const slDist = atr * STOP_LOSS_ATR;
        const tpDist = atr * TAKE_PROFIT_ATR;

        if (side === 'long') {
            return {
                stopLoss: entryPrice - slDist,
                takeProfit: entryPrice + tpDist,
            };
        } else {
            return {
                stopLoss: entryPrice + slDist,
                takeProfit: entryPrice - tpDist,
            };
        }
    }

    /**
     * Calculate trailing stop price once in profit.
     */
    trailingStop(entryPrice, currentPrice, side, atr, existingStop) {
        const { TRAILING_TRIGGER_ATR, STOP_LOSS_ATR } = this.config;
        const inProfitDist = Math.abs(currentPrice - entryPrice);
        const triggerDist = atr * TRAILING_TRIGGER_ATR;

        if (inProfitDist < triggerDist) return existingStop;

        const trailDist = atr * STOP_LOSS_ATR;
        if (side === 'long') {
            const newStop = currentPrice - trailDist;
            return Math.max(newStop, existingStop);
        } else {
            const newStop = currentPrice + trailDist;
            return existingStop === null ? newStop : Math.min(newStop, existingStop);
        }
    }

    /**
     * Check if an open position's stop or take-profit has been hit.
     * Returns 'stop', 'tp', or null.
     */
    checkExit(position, currentPrice) {
        const { side, stopLoss, takeProfit } = position;
        if (side === 'long') {
            if (currentPrice <= stopLoss) return 'stop';
            if (currentPrice >= takeProfit) return 'tp';
        } else {
            if (currentPrice >= stopLoss) return 'stop';
            if (currentPrice <= takeProfit) return 'tp';
        }
        return null;
    }
}

module.exports = RiskManager;
