
const validateInput = require("./validateInput");

function greedy(resources, budget) {

    // Validate the input
    validateInput(resources, budget);

    // Create a copy so the original array is not modified
    const sortedResources = [...resources];

    // Sort resources by capacity-to-cost ratio (highest first)
    sortedResources.sort((a, b) => {
        return (b.capacity * a.monthlyCost) -
               (a.capacity * b.monthlyCost);
    });

    let totalCost = 0;
    let totalCapacity = 0;
    const selected = [];

    // Select resources while staying within the budget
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
