const validateInput = require("./validateInput");

/**
 * Greedy heuristic baseline for independent optional cloud resources (0/1).
 * Sorts by exact capacity-to-cost ratio using BigInt cross-multiplication to
 * avoid floating-point precision loss for large safe integers.
 * Note: Greedy is O(n log n) and does not guarantee optimal total capacity.
 */
function greedy(resources, budget) {
    validateInput(resources, budget);

    const sortedResources = [...resources];

    sortedResources.sort((a, b) => {
        const left = BigInt(b.capacity) * BigInt(a.monthlyCost);
        const right = BigInt(a.capacity) * BigInt(b.monthlyCost);
        if (left > right) return 1;
        if (left < right) return -1;
        return 0;
    });

    let totalCost = 0;
    let totalCapacity = 0;
    const selected = [];

    for (const resource of sortedResources) {
        if (totalCost + resource.monthlyCost <= budget) {
            selected.push(resource.id);
            totalCost += resource.monthlyCost;
            totalCapacity += resource.capacity;
        }
    }

    return {
        selectedResources: selected,
        totalCost,
        totalCapacity,
        unusedBudget: budget - totalCost
    };
}

module.exports = greedy;
