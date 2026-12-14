export const PROVIDER_OPTIONS = ['AWS', 'Azure', 'GCP', 'Other'];
export const CATEGORY_OPTIONS = ['compute', 'database', 'storage', 'cache', 'network', 'general'];

/**
 * Illustrative sample presets using simulated INR pricing and user-scale
 * integer Capacity Units. Each row models an independent optional resource/node
 * selectable at most once (0/1 Knapsack).
 */
export const PRESETS = [
  {
    key: 'cloudwise-ec2',
    label: 'EC2 Sample (Greedy Fails)',
    description:
      'Illustrative ₹25,000 budget — Greedy picks Medium+Small (₹15,000, 40 CU); DP picks Small+Large (₹25,000, 50 CU).',
    budget: 25000,
    currentDeploymentCost: 28000,
    resources: [
      {
        id: 'ec2-small',
        name: 'EC2 Small Node',
        provider: 'AWS',
        category: 'compute',
        monthlyCost: 5000,
        capacity: 10,
      },
      {
        id: 'ec2-medium',
        name: 'EC2 Medium Node',
        provider: 'AWS',
        category: 'compute',
        monthlyCost: 10000,
        capacity: 30,
      },
      {
        id: 'ec2-large',
        name: 'EC2 Large Node',
        provider: 'AWS',
        category: 'compute',
        monthlyCost: 20000,
        capacity: 40,
      },
    ],
  },
  {
    key: 'multi-cloud',
    label: 'Multi-Cloud Stack',
    description:
      'Illustrative ₹18,000 budget across optional compute, database, cache, and storage add-ons.',
    budget: 18000,
    currentDeploymentCost: 22000,
    resources: [
      {
        id: 'app-worker',
        name: 'App Worker Pool',
        provider: 'AWS',
        category: 'compute',
        monthlyCost: 6000,
        capacity: 24,
      },
      {
        id: 'read-replica',
        name: 'SQL Read Replica',
        provider: 'Azure',
        category: 'database',
        monthlyCost: 8000,
        capacity: 30,
      },
      {
        id: 'redis-tier',
        name: 'Managed Redis Cache',
        provider: 'GCP',
        category: 'cache',
        monthlyCost: 4000,
        capacity: 18,
      },
      {
        id: 'batch-gpu',
        name: 'GPU Batch Worker',
        provider: 'AWS',
        category: 'compute',
        monthlyCost: 12000,
        capacity: 42,
      },
    ],
  },
  {
    key: 'cost-increase-case',
    label: 'Baseline Comparison',
    description:
      'Illustrative ₹12,000 budget vs. ₹10,000 current spend to demonstrate cost-increase reporting.',
    budget: 12000,
    currentDeploymentCost: 10000,
    resources: [
      {
        id: 'api-node',
        name: 'API Gateway Node',
        provider: 'AWS',
        category: 'network',
        monthlyCost: 4000,
        capacity: 16,
      },
      {
        id: 'cache-node',
        name: 'Edge Cache Node',
        provider: 'GCP',
        category: 'cache',
        monthlyCost: 5000,
        capacity: 22,
      },
      {
        id: 'backup-vol',
        name: 'Snapshot Storage',
        provider: 'Azure',
        category: 'storage',
        monthlyCost: 7000,
        capacity: 28,
      },
    ],
  },
];

export function generateRandomResources(count) {
  const resources = [];
  let totalCost = 0;

  for (let i = 1; i <= count; i += 1) {
    const monthlyCost = (Math.floor(Math.random() * 41) + 5) * 100; // ₹500..₹4500
    const capacity = Math.floor(Math.random() * 116) + 5; // 5..120 Capacity Units
    totalCost += monthlyCost;
    resources.push({
      id: `RES-${String(i).padStart(2, '0')}`,
      name: `Cloud Node ${i}`,
      provider: PROVIDER_OPTIONS[(i - 1) % 3],
      category: CATEGORY_OPTIONS[(i - 1) % 4],
      monthlyCost,
      capacity,
    });
  }

  const budget = Math.max(1000, Math.round((totalCost * 0.45) / 100) * 100);
  return { budget, currentDeploymentCost: '', resources };
}
