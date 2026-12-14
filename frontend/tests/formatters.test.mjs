import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCurrencyINR,
  formatEstimatedSavings,
  formatImprovementPercent,
} from '../src/formatters.js';

test('formatCurrencyINR formats zero, positive, negative, and missing values in INR', () => {
  assert.equal(formatCurrencyINR(0), '₹0');
  assert.equal(formatCurrencyINR(25000), '₹25,000');
  assert.equal(formatCurrencyINR(-3000), '-₹3,000');
  assert.equal(formatCurrencyINR(null), 'N/A');
  assert.equal(formatCurrencyINR(undefined), 'N/A');
  assert.equal(formatCurrencyINR(''), 'N/A');
  assert.equal(formatCurrencyINR(Number.NaN), 'N/A');
  assert.equal(formatCurrencyINR(Number.POSITIVE_INFINITY), 'N/A');
  assert.equal(formatCurrencyINR(Number.NEGATIVE_INFINITY), 'N/A');
  assert.equal(formatCurrencyINR('abc'), 'N/A');
  assert.equal(formatCurrencyINR(true), 'N/A');
});

test('formatImprovementPercent returns N/A when greedy capacity is zero (null/undefined/NaN)', () => {
  assert.equal(formatImprovementPercent(null), 'N/A');
  assert.equal(formatImprovementPercent(undefined), 'N/A');
  assert.equal(formatImprovementPercent(Number.NaN), 'N/A');
  assert.equal(
    formatImprovementPercent(null, { prefix: '+', suffix: 'vs Greedy' }),
    'N/A vs Greedy'
  );
  assert.equal(formatImprovementPercent(25, { prefix: '+', suffix: 'vs Greedy' }), '+25% vs Greedy');
  assert.equal(formatImprovementPercent(0), '0%');
});

test('formatEstimatedSavings shows baseline notice when omitted, savings when positive, and cost increase when negative', () => {
  const missing = formatEstimatedSavings(null);
  assert.equal(missing.value, 'N/A');
  assert.equal(missing.tone, 'neutral');

  const positive = formatEstimatedSavings(5000);
  assert.equal(positive.label, 'Estimated Monthly Savings');
  assert.equal(positive.value, '₹5,000');
  assert.equal(positive.tone, 'positive');

  const zero = formatEstimatedSavings(0);
  assert.equal(zero.value, '₹0 (No Change)');
  assert.equal(zero.tone, 'neutral');

  const increase = formatEstimatedSavings(-3000);
  assert.equal(increase.label, 'Potential Cost Increase');
  assert.equal(increase.value, '+₹3,000/mo');
  assert.equal(increase.tone, 'negative');
});
