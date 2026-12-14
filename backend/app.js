'use strict';

const express = require('express');
const cors = require('cors');

const optimizeRouter = require('./routes/optimize');
const benchmarkRouter = require('./routes/benchmark');
const {
  ValidationError,
  DEFAULT_MAX_BUDGET,
  DEFAULT_MAX_DP_CELLS,
  DEFAULT_MAX_BRUTE_FORCE_RESOURCES,
  MODEL_ASSUMPTIONS,
} = require('./services/validation');

/**
 * Builds CORS options from FRONTEND_ORIGIN (or CORS_ORIGIN) environment variable.
 * Supports comma-separated origins; defaults to '*' when unset for local dev.
 *
 * @param {string | undefined} originEnv
 * @returns {import('cors').CorsOptions}
 */
function buildCorsOptions(originEnv) {
  if (!originEnv || originEnv.trim() === '' || originEnv.trim() === '*') {
    return { origin: '*' };
  }

  const allowedOrigins = originEnv
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    origin(requestOrigin, callback) {
      if (!requestOrigin || allowedOrigins.includes(requestOrigin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  };
}

/**
 * Creates the Express application without binding to a port.
 *
 * @param {{ frontendOrigin?: string }} [options]
 * @returns {import('express').Express}
 */
function createApp(options = {}) {
  const app = express();
  const originSetting =
    options.frontendOrigin ?? process.env.FRONTEND_ORIGIN ?? process.env.CORS_ORIGIN;

  app.use(cors(buildCorsOptions(originSetting)));
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'CloudWise Backend API',
      model: MODEL_ASSUMPTIONS.model,
      currency: MODEL_ASSUMPTIONS.currency,
      capacityUnit: MODEL_ASSUMPTIONS.capacityUnit,
      algorithms: ['brute-force', 'greedy', 'dp'],
      bruteForceMaxResources: DEFAULT_MAX_BRUTE_FORCE_RESOURCES,
      dpMaxBudget: DEFAULT_MAX_BUDGET,
      dpMaxCells: DEFAULT_MAX_DP_CELLS,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Number(process.uptime().toFixed(2)),
    });
  });

  app.use('/api/optimize', optimizeRouter);
  app.use('/api/benchmark', benchmarkRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Requested endpoint was not found.',
      },
    });
  });

  app.use((err, _req, res, _next) => {
    if (err && (err.type === 'entity.too.large' || err.status === 413)) {
      return res.status(413).json({
        error: {
          code: 'PAYLOAD_TOO_LARGE',
          message: 'Request body exceeds the 1mb size limit.',
        },
      });
    }

    if (err && err.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Request body must be valid JSON.',
        },
      });
    }

    if (err instanceof ValidationError) {
      return res.status(err.statusCode).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: err.message,
        },
      });
    }

    return res.status(500).json({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'An unexpected internal server error occurred.',
      },
    });
  });

  return app;
}

module.exports = {
  createApp,
  buildCorsOptions,
};
