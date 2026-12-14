
const validateInput = require("./validateInput");

function bruteForce(resources, budget) {

    // Validate the input
    validateInput(resources, budget);

    let bestCapacity = 0;
    let bestCost = 0;
    let bestSelected = [];

    function findCombinations(index, currentCost, currentCapacity, selected) {

        // All resources have been considered
        if (index === resources.length) {

            if (currentCapacity > bestCapacity) {
                bestCapacity = currentCapacity;
                bestCost = currentCost;
                bestSelected = [...selected];
            }

            return;
        }

        const resource = resources[index];

        // Option 1: Exclude the resource
        findCombinations(
            index + 1,
            currentCost,
            currentCapacity,
            selected
        );

        // Option 2: Include the resource if it fits the budget
        if (currentCost + resource.monthlyCost <= budget) {

            selected.push(resource.id);

            findCombinations(
                index + 1,
                currentCost + resource.monthlyCost,
                currentCapacity + resource.capacity,
                selected
            );

            selected.pop();
        }
    }

    findCombinations(0, 0, 0, []);

    return {
        selectedResources: bestSelected,
        totalCost: bestCost,
        totalCapacity: bestCapacity,
        unusedBudget: budget - bestCost
    };
}

module.exports = bruteForce;
