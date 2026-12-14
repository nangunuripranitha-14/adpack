import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BENCHMARK_LIMITS,
  buildOptimizationSignature,
  parseStrictSafeInteger,
  validateBenchmarkForm,
  validateOptimizationForm,
} from '../src/validation.js';

test('validateOptimizationForm rejects zero, negative, decimal, non-numeric, and unsafe monthlyCost', () => {
  const invalidCosts = [
    0,
    '0',
    -1,
    '-500',
    1.5,
    '2.75',
    '1.0',
    '1e3',
    '',
    '   ',
    'abc',
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    null,
    undefined,
    true,
    false,
    {},
    [],
    Number.MAX_SAFE_INTEGER + 1,
    '9007199254740992',
    1e20,
  ];

  for (const badCost of invalidCosts) {
    const res = validateOptimizationForm(10000, [
      { id: 'ec2-small', name: 'EC2 Small', provider: 'AWS', category: 'compute', monthlyCost: badCost, capacity: 10 },
    ]);
    assert.equal(res.ok, false, `Expected monthlyCost=${String(badCost)} to be rejected`);
    assert.match(res.error, /positive safe-integer monthlyCost/i);
  }
});

test('validateOptimizationForm validates budget, currentDeploymentCost, capacity, IDs, and overflow', () => {
  for (const badBudget of ['', '   ', -1, 5.5, 'abc', null, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(validateOptimizationForm(badBudget, []).ok, false);
  }

  for (const badBaseline of [-1, '5.5', 'abc', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(validateOptimizationForm(1000, [], badBaseline).ok, false);
  }

  for (const badCap of ['', '   ', -1, 1.5, 'abc', null, Number.MAX_SAFE_INTEGER + 1]) {
    const res = validateOptimizationForm(1000, [
      { id: 'R1', monthlyCost: 500, capacity: badCap },
    ]);
    assert.equal(res.ok, false);
  }

  const dup = validateOptimizationForm(1000, [
    { id: 'ec2-small', monthlyCost: 500, capacity: 10 },
    { id: ' ec2-small ', monthlyCost: 600, capacity: 12 },
  ]);
  assert.equal(dup.ok, false);
  assert.match(dup.error, /Duplicate resource ID/i);

  const emptyId = validateOptimizationForm(1000, [
    { id: '   ', monthlyCost: 500, capacity: 10 },
  ]);
  assert.equal(emptyId.ok, false);

  const costOverflow = validateOptimizationForm(1000, [
    { id: 'R1', monthlyCost: Number.MAX_SAFE_INTEGER, capacity: 1 },
    { id: 'R2', monthlyCost: 1, capacity: 1 },
  ]);
  assert.equal(costOverflow.ok, false);
  assert.match(costOverflow.error, /monthlyCost/i);

  const capOverflow = validateOptimizationForm(1000, [
    { id: 'R1', monthlyCost: 10, capacity: Number.MAX_SAFE_INTEGER },
    { id: 'R2', monthlyCost: 10, capacity: 1 },
  ]);
  assert.equal(capOverflow.ok, false);
  assert.match(capOverflow.error, /capacity/i);
});

test('validateOptimizationForm accepts empty resources, zero budget, zero capacity, and optional baseline', () => {
  assert.deepEqual(validateOptimizationForm('0', [], ''), {
    ok: true,
    budget: 0,
    currentDeploymentCost: null,
    resources: [],
  });

  const validWithBaseline = validateOptimizationForm(
    '25000',
    [{ id: ' ec2-small ', name: ' ', provider: '', category: '', monthlyCost: '5000', capacity: '0' }],
    '30000'
  );
  assert.deepEqual(validWithBaseline, {
    ok: true,
    budget: 25000,
    currentDeploymentCost: 30000,
    resources: [
      {
        id: 'ec2-small',
        name: 'ec2-small',
        provider: 'Unspecified',
        category: 'general',
        monthlyCost: 5000,
        capacity: 0,
      },
    ],
  });

  assert.equal(parseStrictSafeInteger('0x10'), null);
});

test('validateBenchmarkForm accepts valid defaults and enforces backend benchmark limits', () => {
  const valid = validateBenchmarkForm({
    resourceCountsText: '10, 20, 30',
    scalingBudget: '5000',
    budgetsText: '2500, 5000, 10000, 20000, 30000',
  });
  assert.deepEqual(valid, {
    ok: true,
    config: {
      resourceCounts: [10, 20, 30],
      scalingBudget: 5000,
      budgetScalingBudgets: [2500, 5000, 10000, 20000, 30000],
    },
  });

  // Empty, trailing comma, non-numeric, decimal, zero, and > 100 resource counts
  for (const badCounts of ['', '   ', '10,', '10, abc', '10, 15.5', '0, 10', '101']) {
    const res = validateBenchmarkForm({
      resourceCountsText: badCounts,
      scalingBudget: '5000',
      budgetsText: '2500',
    });
    assert.equal(res.ok, false, `Expected resourceCounts="${badCounts}" to fail`);
    assert.match(res.error, /resource count/i);
  }

  // Scaling budget bounds: 1..50,000
  for (const badScalingBudget of ['', '0', '-100', '50001', '250.5', 'abc']) {
    const res = validateBenchmarkForm({
      resourceCountsText: '10, 20',
      scalingBudget: badScalingBudget,
      budgetsText: '2500',
    });
    assert.equal(res.ok, false, `Expected scalingBudget="${badScalingBudget}" to fail`);
    assert.match(res.error, /Dataset scaling budget/i);
  }

  // Budget scaling list bounds: 1..50,000
  for (const badBudgets of ['', '2500,', '2500, abc', '0, 2500', '50001']) {
    const res = validateBenchmarkForm({
      resourceCountsText: '10',
      scalingBudget: '5000',
      budgetsText: badBudgets,
    });
    assert.equal(res.ok, false, `Expected budgetsText="${badBudgets}" to fail`);
    assert.match(res.error, /budget scaling/i);
  }

  // Total scenario cap (resourceCounts + budgetScalingBudgets + 1 <= 15)
  const tooManyScenarios = validateBenchmarkForm({
    resourceCountsText: '5, 6, 7, 8, 9, 10, 11, 12',
    scalingBudget: '1000',
    budgetsText: '100, 200, 300, 400, 500, 600, 700',
  });
  assert.equal(tooManyScenarios.ok, false);
  assert.match(tooManyScenarios.error, /exceeds the limit of 15/);

  // Aggregate DP workload limit (50,000,000 total cell evaluations)
  assert.equal(BENCHMARK_LIMITS.maxTotalWorkCells, 50000000);
  const excessiveWorkload = validateBenchmarkForm({
    resourceCountsText: '100, 100, 100',
    scalingBudget: '50000',
    budgetsText: '50000',
  });
  assert.equal(excessiveWorkload.ok, false);
  assert.match(excessiveWorkload.error, /safety limit of 50000000/);
});

test('buildOptimizationSignature detects preset switches and input changes while ignoring internal row keys', () => {
  const baseResources = [
    {
      _uid: 'row-1',
      id: 'ec2-small',
      name: 'EC2 Small Node',
      provider: 'AWS',
      category: 'compute',
      monthlyCost: 5000,
      capacity: 10,
    },
    {
      _uid: 'row-2',
      id: 'ec2-large',
      name: 'EC2 Large Node',
      provider: 'AWS',
      category: 'compute',
      monthlyCost: 20000,
      capacity: 40,
    },
  ];

  const baseSig = buildOptimizationSignature('25000', '28000', baseResources);
  const rekeyedSig = buildOptimizationSignature(
    25000,
    28000,
    baseResources.map((r, i) => ({ ...r, _uid: `row-rekey-${i}` }))
  );
  assert.equal(rekeyedSig, baseSig);

  // Changing budget, baseline spend, resource field, adding, or removing invalidates signature
  assert.notEqual(buildOptimizationSignature('26000', '28000', baseResources), baseSig);
  assert.notEqual(buildOptimizationSignature('25000', '', baseResources), baseSig);
  assert.notEqual(
    buildOptimizationSignature('25000', '28000', [
      { ...baseResources[0], capacity: 12 },
      baseResources[1],
    ]),
    baseSig
  );
  assert.notEqual(
    buildOptimizationSignature('25000', '28000', [baseResources[0]]),
    baseSig
  );
  // Preset switch yields a distinct signature
  assert.notEqual(
    buildOptimizationSignature('12000', '10000', [
      { id: 'api-node', name: 'API Gateway Node', provider: 'AWS', category: 'network', monthlyCost: 4000, capacity: 16 },
    ]),
    baseSig
  );
});
