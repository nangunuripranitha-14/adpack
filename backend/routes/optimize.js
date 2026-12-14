'use strict';

const express = require('express');
const { runAllOptimizations } = require('../services/algorithmRunner');
const { ValidationError } = require('../services/validation');

const router = express.Router();

/**
 * POST /api/optimize
 * Executes Greedy, 0/1 Knapsack DP, and bounded Brute Force on identical
 * validated cloud resource inputs and returns consistent allocation + comparison metrics.
 */
router.post('/', (req, res, next) => {
  try {
    const contentType = req.headers['content-type'];
    if (contentType !== undefined && !req.is('application/json')) {
      return res.status(415).json({
        error: {
          code: 'UNSUPPORTED_MEDIA_TYPE',
          message: 'Content-Type must be application/json when sending a request body.',
        },
      });
    }

    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new ValidationError('Request body must be a JSON object with budget and resources.');
    }

    if (body.budget === undefined) {
      throw new ValidationError('Missing required field: budget.');
    }
    if (body.resources === undefined) {
      throw new ValidationError('Missing required field: resources.');
    }

    const result = runAllOptimizations(body.budget, body.resources, {
      currentDeploymentCost: body.currentDeploymentCost,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
