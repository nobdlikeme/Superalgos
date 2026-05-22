'use strict';

const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const path = require('path');

function createLogger(level = 'info') {
    const logDir = path.join(__dirname, '..', 'logs');

    const fmt = winston.format.combine(
        winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
        winston.format.printf(({ timestamp, level, message }) =>
            `${timestamp} [${level.toUpperCase().padEnd(5)}] ${message}`)
    );

    return winston.createLogger({
        level,
        format: fmt,
        transports: [
            new winston.transports.Console({ format: fmt }),
            new DailyRotateFile({
                dirname: logDir,
                filename: 'blofin-agent-%DATE%.log',
                datePattern: 'YYYY-MM-DD',
                maxFiles: '14d',
                maxSize: '20m',
            }),
        ],
    });
}

module.exports = { createLogger };
