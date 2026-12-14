
function validateInput(resources, budget) {

    // Check whether resources is an array
    if (!Array.isArray(resources)) {
        throw new Error("Resources must be an array");
    }

    // Check whether budget is a non-negative safe integer
    if (!Number.isSafeInteger(budget) || budget < 0) {
        throw new Error("Budget must be a non-negative integer");
    }

    const ids = new Set();

    // Validate every resource
    for (const resource of resources) {

        if (!resource.id || typeof resource.id !== "string") {
            throw new Error("Every resource must have a valid ID");
        }

        if (ids.has(resource.id)) {
            throw new Error("Resource IDs must be unique");
        }

        ids.add(resource.id);

        if (!Number.isSafeInteger(resource.monthlyCost) ||
            resource.monthlyCost <= 0) {
            throw new Error("Monthly cost must be a positive integer");
        }

        if (!Number.isSafeInteger(resource.capacity) ||
            resource.capacity < 0) {
            throw new Error("Capacity must be a non-negative integer");
        }
    }

    return true;
}

module.exports = validateInput;
