/**
 * Validates CloudWise 0/1 Knapsack inputs.
 * Each entry in `resources` represents an independent optional cloud resource
 * selectable at most once (0/1). `capacity` is a user-supplied, provider-agnostic
 * non-negative safe-integer Capacity Units score.
 */
function validateInput(resources, budget) {
    if (!Array.isArray(resources)) {
        throw new Error("Resources must be an array");
    }

    if (!Number.isSafeInteger(budget) || budget < 0) {
        throw new Error("Budget must be a non-negative integer");
    }

    const ids = new Set();
    let maxPossibleCost = 0n;
    let maxPossibleCapacity = 0n;

    for (const resource of resources) {
        if (!resource || typeof resource !== "object" || Array.isArray(resource)) {
            throw new Error("Every resource must be an object");
        }

        if (typeof resource.id !== "string" || resource.id.trim().length === 0) {
            throw new Error("Every resource must have a valid ID");
        }

        const normalizedId = resource.id.trim();
        if (ids.has(normalizedId)) {
            throw new Error("Resource IDs must be unique");
        }

        ids.add(normalizedId);

        if (!Number.isSafeInteger(resource.monthlyCost) || resource.monthlyCost <= 0) {
            throw new Error("Monthly cost must be a positive integer");
        }

        if (!Number.isSafeInteger(resource.capacity) || resource.capacity < 0) {
            throw new Error("Capacity must be a non-negative integer");
        }

        maxPossibleCost += BigInt(resource.monthlyCost);
        maxPossibleCapacity += BigInt(resource.capacity);
    }

    if (maxPossibleCost > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error("Total monthly cost across resources must not exceed Number.MAX_SAFE_INTEGER");
    }

    if (maxPossibleCapacity > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error("Total capacity across resources must not exceed Number.MAX_SAFE_INTEGER");
    }

    return true;
}

module.exports = validateInput;
