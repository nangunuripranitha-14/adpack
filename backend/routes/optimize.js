'use strict';

const express = require('express');
const { runAllOptimizations } = require('../services/algorithmRunner');
const { ValidationError } = require('../services/validation');

const router = express.Router();

/**
 * POST /api/optimize
 * Executes Greedy, 0/1 Knapsack DP, and bounded Brute Force on identical
 * validated inputs and returns consistent allocation + comparison metrics.
 */
router.post('/', (req, res, next) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new ValidationError('Request body must be a JSON object with budget and campaigns.');
    }

    if (body.budget === undefined) {
      throw new ValidationError('Missing required field: budget.');
    }
    if (body.campaigns === undefined) {
      throw new ValidationError('Missing required field: campaigns.');
    }

    const result = runAllOptimizations(body.budget, body.campaigns);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
