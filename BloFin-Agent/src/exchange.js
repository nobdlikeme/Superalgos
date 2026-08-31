'use strict';

const ccxt = require('ccxt');

/**
 * Thin wrapper around the CCXT BloFin connector.
 * Handles initialisation, market data fetching, order placement, and position management.
 */
class Exchange {
    constructor(config, logger) {
        this.config = config;
        this.logger = logger;
        this.exchange = null;
        this.markets = null;
    }

    async init() {
        const { BLOFIN_API_KEY, BLOFIN_API_SECRET, BLOFIN_PASSPHRASE, PAPER_TRADING } = this.config;

        this.exchange = new ccxt.blofin({
            apiKey: BLOFIN_API_KEY,
            secret: BLOFIN_API_SECRET,
            password: BLOFIN_PASSPHRASE,
            enableRateLimit: true,
            options: {
                defaultType: 'swap',   // perpetual swaps
            },
        });

        if (PAPER_TRADING) {
            this.logger.info('Paper trading mode — no real orders will be placed');
        }

        this.logger.info('Loading BloFin markets…');
        this.markets = await this.exchange.loadMarkets();
        this.logger.info(`Loaded ${Object.keys(this.markets).length} markets`);
    }

    /**
     * Fetch OHLCV candles.
     * @param {string} symbol   - e.g. 'BTC/USDT:USDT'
     * @param {string} timeframe
     * @param {number} limit    - number of candles
     * @returns {Array} [[ts, o, h, l, c, vol], ...]
     */
    async fetchOHLCV(symbol, timeframe, limit = 200) {
        return this.exchange.fetchOHLCV(symbol, timeframe, undefined, limit);
    }

    /**
     * Fetch current funding rate for a symbol.
     * @returns {number} funding rate (e.g. 0.0001)
     */
    async fetchFundingRate(symbol) {
        try {
            const fr = await this.exchange.fetchFundingRate(symbol);
            return fr.fundingRate || 0;
        } catch {
            return 0;
        }
    }

    /**
     * Get available USDT balance (in the swap/futures account).
     */
    async fetchBalance() {
        const bal = await this.exchange.fetchBalance({ type: 'swap' });
        return bal.USDT?.free || bal.total?.USDT || 0;
    }

    /**
     * Get current open positions.
     * @returns {Array} CCXT position objects
     */
    async fetchOpenPositions() {
        const positions = await this.exchange.fetchPositions();
        return positions.filter(p => p.contracts && Math.abs(p.contracts) > 0);
    }

    /**
     * Set leverage for a symbol.
     */
    async setLeverage(symbol, leverage) {
        try {
            await this.exchange.setLeverage(leverage, symbol);
            this.logger.info(`${symbol}: leverage set to ${leverage}x`);
        } catch (err) {
            this.logger.warn(`${symbol}: setLeverage failed — ${err.message}`);
        }
    }

    /**
     * Place a market order.
     * @param {string} symbol
     * @param {'buy'|'sell'} side
     * @param {number} amount  - contracts
     * @param {Object} params  - extra CCXT params (e.g. reduceOnly, stopLoss, takeProfit)
     * @returns {Object} order
     */
    async marketOrder(symbol, side, amount, params = {}) {
        if (this.config.PAPER_TRADING) {
            const ticker = await this.exchange.fetchTicker(symbol);
            const fakeOrder = {
                id: `paper_${Date.now()}`,
                symbol,
                side,
                type: 'market',
                amount,
                price: ticker.last,
                status: 'closed',
                timestamp: Date.now(),
                paper: true,
            };
            this.logger.info(`[PAPER] ${side.toUpperCase()} ${amount} ${symbol} @ ~${ticker.last}`);
            return fakeOrder;
        }
        return this.exchange.createOrder(symbol, 'market', side, amount, undefined, params);
    }

    /**
     * Place a stop-loss order (one-cancels-other style via params).
     */
    async stopLossOrder(symbol, side, amount, stopPrice) {
        if (this.config.PAPER_TRADING) {
            this.logger.info(`[PAPER] SL ${side} ${amount} ${symbol} @ ${stopPrice}`);
            return { id: `paper_sl_${Date.now()}`, paper: true };
        }
        return this.exchange.createOrder(symbol, 'stop', side, amount, stopPrice, {
            stopLossPrice: stopPrice,
            reduceOnly: true,
        });
    }

    /**
     * Place a take-profit order.
     */
    async takeProfitOrder(symbol, side, amount, tpPrice) {
        if (this.config.PAPER_TRADING) {
            this.logger.info(`[PAPER] TP ${side} ${amount} ${symbol} @ ${tpPrice}`);
            return { id: `paper_tp_${Date.now()}`, paper: true };
        }
        return this.exchange.createOrder(symbol, 'takeProfitMarket', side, amount, tpPrice, {
            takeProfitPrice: tpPrice,
            reduceOnly: true,
        });
    }

    /**
     * Cancel an open order by id.
     */
    async cancelOrder(orderId, symbol) {
        if (this.config.PAPER_TRADING) return;
        try {
            await this.exchange.cancelOrder(orderId, symbol);
        } catch (err) {
            this.logger.warn(`cancelOrder ${orderId}: ${err.message}`);
        }
    }

    /**
     * Close a position at market.
     */
    async closePosition(symbol, side, amount) {
        const closeSide = side === 'long' ? 'sell' : 'buy';
        return this.marketOrder(symbol, closeSide, amount, { reduceOnly: true });
    }

    /**
     * Normalise a BloFin swap symbol to CCXT format if needed.
     * BloFin uses BTC-USDT-SWAP; CCXT maps it to BTC/USDT:USDT
     */
    normaliseSymbol(raw) {
        // If already in CCXT format, return as-is
        if (raw.includes('/')) return raw;
        // BTC-USDT-SWAP → BTC/USDT:USDT
        const parts = raw.split('-');
        if (parts.length === 3 && parts[2] === 'SWAP') {
            return `${parts[0]}/${parts[1]}:${parts[1]}`;
        }
        return raw;
    }
}

module.exports = Exchange;
