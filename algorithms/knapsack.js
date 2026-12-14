
const validateInput = require("./validateInput");

function knapsack(resources, budget) {

    // Validate the input
    validateInput(resources, budget);

    const n = resources.length;

    // Create a DP table with (n+1) rows and (budget+1) columns
    const dp = Array.from(
        { length: n + 1 },
        () => Array(budget + 1).fill(0)
    );

    // Fill the DP table
    for (let i = 1; i <= n; i++) {

        const resource = resources[i - 1];

        for (let w = 0; w <= budget; w++) {

            // Option 1: Do not select the resource
            dp[i][w] = dp[i - 1][w];

            // Option 2: Select the resource if it fits
            if (resource.monthlyCost <= w) {

                const includeCapacity =
                    resource.capacity +
                    dp[i - 1][w - resource.monthlyCost];

                dp[i][w] = Math.max(
                    dp[i][w],
                    includeCapacity
                );
            }
        }
    }

    // Maximum possible capacity
    const totalCapacity = dp[n][budget];

    // Reconstruct the selected resources
    const selected = [];
    let remainingBudget = budget;

    for (let i = n; i > 0; i--) {

        if (dp[i][remainingBudget] !== dp[i - 1][remainingBudget]) {

            const resource = resources[i - 1];

            selected.push(resource.id);
            remainingBudget -= resource.monthlyCost;
        }
    }

    selected.reverse();

    const selectedIds = new Set(selected);

    const totalCost = resources
        .filter(resource => selectedIds.has(resource.id))
        .reduce((sum, resource) => sum + resource.monthlyCost, 0);

    return {
        selectedResources: selected,
        totalCost,
        totalCapacity,
        unusedBudget: budget - totalCost
    };
}

module.exports = knapsack;
