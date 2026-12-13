export const PRESETS = [
  {
    key: 'example2',
    label: 'Example 2 (Greedy Fails)',
    description: 'Budget 10 — Greedy picks A(6,10) and leaves 4 unused; DP picks {B, C} for 12 (+20%).',
    budget: 10,
    campaigns: [
      { id: 'A', name: 'Campaign A', cost: 6, revenue: 10 },
      { id: 'B', name: 'Campaign B', cost: 5, revenue: 6 },
      { id: 'C', name: 'Campaign C', cost: 5, revenue: 6 },
    ],
  },
  {
    key: 'example1',
    label: 'Example 1 (Optimal DP)',
    description: 'Budget 5 — Optimal subset {P, Q} uses 5/5 budget for 7 revenue.',
    budget: 5,
    campaigns: [
      { id: 'P', name: 'Campaign P', cost: 2, revenue: 3 },
      { id: 'Q', name: 'Campaign Q', cost: 3, revenue: 4 },
      { id: 'R', name: 'Campaign R', cost: 4, revenue: 5 },
    ],
  },
  {
    key: 'exercise',
    label: 'Exercise (Budget 8)',
    description: 'Budget 8 — Compare Greedy vs. DP on M(3,5), N(4,6), O(5,8).',
    budget: 8,
    campaigns: [
      { id: 'M', name: 'Campaign M', cost: 3, revenue: 5 },
      { id: 'N', name: 'Campaign N', cost: 4, revenue: 6 },
      { id: 'O', name: 'Campaign O', cost: 5, revenue: 8 },
    ],
  },
];

export function generateRandomPack(count) {
  const campaigns = [];
  let totalCost = 0;

  for (let i = 1; i <= count; i += 1) {
    const cost = Math.floor(Math.random() * 45) + 10;
    const multiplier = 1.1 + Math.random() * 1.4;
    const revenue = Math.round(cost * multiplier);
    totalCost += cost;
    campaigns.push({
      id: `C${String(i).padStart(2, '0')}`,
      name: `Sponsored Slot ${i}`,
      cost,
      revenue,
    });
  }

  const budget = Math.max(25, Math.round(totalCost * 0.45));
  return { budget, campaigns };
}
