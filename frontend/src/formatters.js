/**
 * Formats an integer/numeric monthly cost in Indian Rupees (INR).
 *
 * @param {number | null | undefined} value
 * @returns {string}
 */
export function formatCurrencyINR(value) {
  if (
    value === null ||
    value === undefined ||
    value === '' ||
    typeof value === 'boolean'
  ) {
    return 'N/A';
  }
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return 'N/A';
  }
  const absFormatted = Math.abs(num).toLocaleString('en-IN');
  return num < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

/**
 * Formats percentage metrics safely for UI display.
 * Returns "N/A" when the denominator is zero (`null` / `undefined`),
 * avoiding literal "null%" or misleading "0%".
 *
 * @param {number | null | undefined} value
 * @param {{ prefix?: string, suffix?: string }} [options]
 * @returns {string}
 */
export function formatImprovementPercent(value, { prefix = '', suffix = '' } = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return suffix ? `N/A ${suffix}` : 'N/A';
  }
  return `${prefix}${value}%${suffix ? ` ${suffix}` : ''}`;
}

/**
 * Formats estimated monthly savings strictly from `currentDeploymentCost - totalCost`.
 * Never treats unused budget as savings, and displays negative differences clearly
 * as a potential monthly cost increase.
 *
 * @param {number | null | undefined} savings
 * @returns {{ label: string, value: string, tone: 'positive' | 'negative' | 'neutral', detail: string }}
 */
export function formatEstimatedSavings(savings) {
  if (savings === null || savings === undefined || Number.isNaN(Number(savings))) {
    return {
      label: 'Baseline Not Set',
      value: 'N/A',
      tone: 'neutral',
      detail: 'Enter Current Monthly Spend to compute estimated savings (unused budget is not savings).',
    };
  }

  const numeric = Number(savings);
  if (numeric > 0) {
    return {
      label: 'Estimated Monthly Savings',
      value: formatCurrencyINR(numeric),
      tone: 'positive',
      detail: 'Below your current monthly deployment spend.',
    };
  }

  if (numeric < 0) {
    return {
      label: 'Potential Cost Increase',
      value: `+${formatCurrencyINR(Math.abs(numeric))}/mo`,
      tone: 'negative',
      detail: 'Recommended allocation exceeds your current monthly deployment spend.',
    };
  }

  return {
    label: 'Monthly Cost Impact',
    value: '₹0 (No Change)',
    tone: 'neutral',
    detail: 'Matches your current monthly deployment spend.',
  };
}
