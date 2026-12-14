'use strict';

const express = require('express');
const { runBenchmarkSuite } = require('../benchmarks/benchmark');
const { ValidationError } = require('../services/validation');

const router = express.Router();

/**
 * POST /api/benchmark
 * Runs controlled, seeded benchmarks on the CloudWise algorithms within safe bounds.
 * Accepts an empty body for default configuration or an application/json body.
 */
router.post('/', (req, res, next) => {
  try {
    const contentType = req.headers['content-type'];
    const hasBody =
      req.headers['transfer-encoding'] !== undefined ||
      Number(req.headers['content-length'] || 0) > 0;

    if (contentType !== undefined && !req.is('application/json')) {
      return res.status(415).json({
        error: {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Content-Type must be application/json when sending a request body.',
        },
      });
    }

    if (hasBody && req.body === undefined) {
      throw new ValidationError('Request body must be valid JSON.');
    }

    const rawConfig = req.body === undefined ? {} : req.body;
    const results = runBenchmarkSuite(rawConfig);
    return res.status(200).json(results);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
