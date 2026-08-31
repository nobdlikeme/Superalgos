'use strict';

/**
 * BloFin Perpetuals Trading Agent
 * ================================
 * Strategy : EMA Crossover (9/21) + RSI(14) + ATR-based risk management
 *            filtered by macro EMA(50) trend and funding rate.
 *
 * Usage:
 *   node agent.js          – live trading (PAPER_TRADING=true in .env by default)
 *   node agent.js --paper  – force paper trading
 */

require('dotenv').config();

const Exchange = require('./src/exchange');
const Strategy = require('./src/strategy');
const RiskManager = require('./src/risk-manager');
const { createLogger } = require('./src/logger');

// ──────────────────────────────────────────────────────────────
// Configuration (sourced from environment / .env)
// ──────────────────────────────────────────────────────────────
const config = {
    BLOFIN_API_KEY:       process.env.BLOFIN_API_KEY,
    BLOFIN_API_SECRET:    process.env.BLOFIN_API_SECRET,
    BLOFIN_PASSPHRASE:    process.env.BLOFIN_PASSPHRASE,

    PAPER_TRADING:        process.argv.includes('--paper') || process.env.PAPER_TRADING === 'true',

    RISK_PER_TRADE:       parseFloat(process.env.RISK_PER_TRADE  || '0.015'),
    MAX_LEVERAGE:         parseInt(process.env.MAX_LEVERAGE       || '10', 10),
    MAX_OPEN_POSITIONS:   parseInt(process.env.MAX_OPEN_POSITIONS || '3', 10),

    TIMEFRAME:            process.env.TIMEFRAME          || '15m',
    EMA_FAST:             parseInt(process.env.EMA_FAST  || '9', 10),
    EMA_SLOW:             parseInt(process.env.EMA_SLOW  || '21', 10),
    EMA_TREND:            parseInt(process.env.EMA_TREND || '50', 10),
    RSI_PERIOD:           parseInt(process.env.RSI_PERIOD || '14', 10),
    ATR_PERIOD:           parseInt(process.env.ATR_PERIOD || '14', 10),

    STOP_LOSS_ATR:        parseFloat(process.env.STOP_LOSS_ATR        || '1.5'),
    TAKE_PROFIT_ATR:      parseFloat(process.env.TAKE_PROFIT_ATR      || '3.0'),
    TRAILING_TRIGGER_ATR: parseFloat(process.env.TRAILING_TRIGGER_ATR || '2.0'),
    FUNDING_RATE_LIMIT:   parseFloat(process.env.FUNDING_RATE_LIMIT   || '0.0005'),
    VOLUME_MULTIPLIER:    parseFloat(process.env.VOLUME_MULTIPLIER     || '1.5'),

    MARKETS: (process.env.MARKETS || 'BTC-USDT-SWAP,ETH-USDT-SWAP,SOL-USDT-SWAP')
        .split(',').map(s => s.trim()),

    POLL_INTERVAL_SECONDS: parseInt(process.env.POLL_INTERVAL_SECONDS || '60', 10),

    TELEGRAM_BOT_TOKEN: process.env.TELEGRAM_BOT_TOKEN,
    TELEGRAM_CHAT_ID:   process.env.TELEGRAM_CHAT_ID,
};

// ──────────────────────────────────────────────────────────────
// State
// ──────────────────────────────────────────────────────────────

/** Map<symbol, position> — tracks positions opened by this agent */
const openPositions = new Map();

/*
 * Position shape:
 * {
 *   symbol, side, entryPrice, contracts,
 *   stopLoss, takeProfit,
 *   slOrderId, tpOrderId,
 *   openedAt,
 * }
 */

// ──────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────

async function sendTelegram(logger, token, chatId, text) {
    if (!token || !chatId) return;
    try {
        const url = `https://api.telegram.org/bot${token}/sendMessage`;
        const body = JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' });
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
        });
        if (!res.ok) logger.warn(`Telegram: ${res.status} ${res.statusText}`);
    } catch (err) {
        logger.warn(`Telegram error: ${err.message}`);
    }
}

function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

// ──────────────────────────────────────────────────────────────
// Core loop
// ──────────────────────────────────────────────────────────────

async function runLoop(exchange, strategy, riskMgr, logger) {
    logger.info('=== Starting trading loop ===');

    while (true) {
        try {
            await tick(exchange, strategy, riskMgr, logger);
        } catch (err) {
            logger.error(`Tick error: ${err.message}`);
            logger.debug(err.stack);
        }
        await sleep(config.POLL_INTERVAL_SECONDS * 1000);
    }
}

async function tick(exchange, strategy, riskMgr, logger) {
    const balance = await exchange.fetchBalance();
    logger.info(`Account balance: ${balance.toFixed(2)} USDT | open positions: ${openPositions.size}/${config.MAX_OPEN_POSITIONS}`);

    for (const rawSymbol of config.MARKETS) {
        const symbol = exchange.normaliseSymbol(rawSymbol);

        try {
            await processMarket(symbol, balance, exchange, strategy, riskMgr, logger);
        } catch (err) {
            logger.error(`${symbol}: ${err.message}`);
        }
    }
}

async function processMarket(symbol, balance, exchange, strategy, riskMgr, logger) {
    // Fetch data
    const [ohlcv, fundingRate] = await Promise.all([
        exchange.fetchOHLCV(symbol, config.TIMEFRAME, 220),
        exchange.fetchFundingRate(symbol),
    ]);

    logger.debug(strategy.describe(symbol, ohlcv, fundingRate));

    // ── Manage existing position ──────────────────────────────
    if (openPositions.has(symbol)) {
        await managePosition(symbol, ohlcv, fundingRate, exchange, riskMgr, logger);
        return;  // don't enter a new position while one is open on this symbol
    }

    // ── Check for new entry ───────────────────────────────────
    if (openPositions.size >= config.MAX_OPEN_POSITIONS) {
        logger.debug(`${symbol}: max positions reached, skipping`);
        return;
    }

    const signal = strategy.evaluate(symbol, ohlcv, fundingRate);
    if (!signal) return;

    await enterPosition(signal, symbol, ohlcv, balance, exchange, riskMgr, logger);
}

async function enterPosition(side, symbol, ohlcv, balance, exchange, riskMgr, logger) {
    const latestClose = ohlcv[ohlcv.length - 1][4];
    const signals = require('./src/indicators').computeSignals(ohlcv, config);
    const { atr } = signals;

    const { stopLoss, takeProfit } = riskMgr.calculateLevels(latestClose, side, atr);
    const { contracts } = riskMgr.sizePosition(balance, latestClose, stopLoss);

    if (contracts <= 0) {
        logger.warn(`${symbol}: position size is 0, skipping`);
        return;
    }

    // Set leverage
    await exchange.setLeverage(symbol, config.MAX_LEVERAGE);

    // Place entry order
    const orderSide = side === 'long' ? 'buy' : 'sell';
    const entryOrder = await exchange.marketOrder(symbol, orderSide, contracts);
    const entryPrice = entryOrder.price || latestClose;

    // Place SL / TP
    const slSide = side === 'long' ? 'sell' : 'buy';
    const [slOrder, tpOrder] = await Promise.all([
        exchange.stopLossOrder(symbol, slSide, contracts, stopLoss).catch(e => {
            logger.warn(`${symbol}: SL order failed — ${e.message}`);
            return null;
        }),
        exchange.takeProfitOrder(symbol, slSide, contracts, takeProfit).catch(e => {
            logger.warn(`${symbol}: TP order failed — ${e.message}`);
            return null;
        }),
    ]);

    const position = {
        symbol,
        side,
        entryPrice,
        contracts,
        stopLoss,
        takeProfit,
        slOrderId: slOrder?.id,
        tpOrderId: tpOrder?.id,
        openedAt: Date.now(),
    };
    openPositions.set(symbol, position);

    const msg = (
        `🚀 <b>${side.toUpperCase()} ${symbol}</b>\n` +
        `Entry: ${entryPrice.toFixed(4)}\n` +
        `SL: ${stopLoss.toFixed(4)} | TP: ${takeProfit.toFixed(4)}\n` +
        `Size: ${contracts} contracts | ATR: ${atr.toFixed(4)}`
    );
    logger.info(msg.replace(/<[^>]+>/g, ''));
    await sendTelegram(logger, config.TELEGRAM_BOT_TOKEN, config.TELEGRAM_CHAT_ID, msg);
}

async function managePosition(symbol, ohlcv, fundingRate, exchange, riskMgr, logger) {
    const pos = openPositions.get(symbol);
    const currentPrice = ohlcv[ohlcv.length - 1][4];
    const signals = require('./src/indicators').computeSignals(ohlcv, config);
    const { atr } = signals;

    // Update trailing stop
    const newStop = riskMgr.trailingStop(pos.entryPrice, currentPrice, pos.side, atr, pos.stopLoss);
    if (newStop !== pos.stopLoss) {
        logger.info(`${symbol}: trailing SL moved ${pos.stopLoss.toFixed(4)} → ${newStop.toFixed(4)}`);
        pos.stopLoss = newStop;
        // Cancel old SL and replace (best-effort)
        if (pos.slOrderId) {
            await exchange.cancelOrder(pos.slOrderId, symbol);
        }
        const slSide = pos.side === 'long' ? 'sell' : 'buy';
        const newSlOrder = await exchange.stopLossOrder(symbol, slSide, pos.contracts, newStop).catch(e => {
            logger.warn(`${symbol}: new SL order failed — ${e.message}`);
            return null;
        });
        pos.slOrderId = newSlOrder?.id;
    }

    // Check if stop or TP was hit
    const exitReason = riskMgr.checkExit(pos, currentPrice);
    if (exitReason) {
        await closePosition(pos, exitReason, currentPrice, exchange, logger);
    }
}

async function closePosition(pos, reason, currentPrice, exchange, logger) {
    const { symbol, side, entryPrice, contracts } = pos;

    logger.info(`${symbol}: closing ${side} — reason: ${reason}`);

    // Cancel pending orders
    if (pos.slOrderId) await exchange.cancelOrder(pos.slOrderId, symbol);
    if (pos.tpOrderId) await exchange.cancelOrder(pos.tpOrderId, symbol);

    await exchange.closePosition(symbol, side, contracts);

    const pnlPct = side === 'long'
        ? ((currentPrice - entryPrice) / entryPrice * 100).toFixed(2)
        : ((entryPrice - currentPrice) / entryPrice * 100).toFixed(2);

    const emoji = parseFloat(pnlPct) >= 0 ? '✅' : '❌';
    const msg = (
        `${emoji} <b>CLOSE ${side.toUpperCase()} ${symbol}</b> [${reason}]\n` +
        `Entry: ${entryPrice.toFixed(4)} → Exit: ${currentPrice.toFixed(4)}\n` +
        `PnL: ${pnlPct}%`
    );
    logger.info(msg.replace(/<[^>]+>/g, ''));
    await sendTelegram(logger, config.TELEGRAM_BOT_TOKEN, config.TELEGRAM_CHAT_ID, msg);

    openPositions.delete(symbol);
}

// ──────────────────────────────────────────────────────────────
// Startup
// ──────────────────────────────────────────────────────────────

async function main() {
    const logger = createLogger(process.env.LOG_LEVEL || 'info');
    logger.info('BloFin Perpetuals Agent starting…');
    logger.info(`Mode: ${config.PAPER_TRADING ? 'PAPER TRADING' : '🔴 LIVE TRADING'}`);
    logger.info(`Markets: ${config.MARKETS.join(', ')}`);
    logger.info(`Timeframe: ${config.TIMEFRAME} | Risk/trade: ${(config.RISK_PER_TRADE * 100).toFixed(1)}%`);

    if (!config.PAPER_TRADING && (!config.BLOFIN_API_KEY || !config.BLOFIN_API_SECRET)) {
        logger.error('Missing BLOFIN_API_KEY / BLOFIN_API_SECRET. Set them in .env or use PAPER_TRADING=true');
        process.exit(1);
    }

    const exchange = new Exchange(config, logger);
    const strategy = new Strategy(config, logger);
    const riskMgr = new RiskManager(config, logger);

    await exchange.init();

    // Graceful shutdown
    process.on('SIGINT', () => {
        logger.info('Caught SIGINT — shutting down gracefully');
        process.exit(0);
    });
    process.on('SIGTERM', () => {
        logger.info('Caught SIGTERM — shutting down gracefully');
        process.exit(0);
    });

    await runLoop(exchange, strategy, riskMgr, logger);
}

main().catch(err => {
    console.error('Fatal error:', err);
    process.exit(1);
});
