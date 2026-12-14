
const bruteForce = require("../algorithms/bruteForce");

const resources = [
    {
        id: "ec2-small",
        name: "EC2 Small",
        provider: "AWS",
        category: "compute",
        monthlyCost: 5000,
        capacity: 10
    },
    {
        id: "ec2-medium",
        name: "EC2 Medium",
        provider: "AWS",
        category: "compute",
        monthlyCost: 10000,
        capacity: 30
    },
    {
        id: "ec2-large",
        name: "EC2 Large",
        provider: "AWS",
        category: "compute",
        monthlyCost: 20000,
        capacity: 40
    }
];

const budget = 25000;

const result = bruteForce(resources, budget);

console.log("Brute Force Algorithm Result:");
console.log(result);
