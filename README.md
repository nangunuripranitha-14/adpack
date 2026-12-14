# ☁️ Smart Cloud Resource Cost Optimizer

## 1. Project Overview

The **Smart Cloud Resource Cost Optimizer** is an algorithm-based application designed to help users optimize cloud resource allocation while staying within a specified budget.

The application uses optimization algorithms to select the most suitable combination of cloud resources based on their monthly cost and capacity.

The main objective is to maximize total resource capacity without exceeding the user's budget.

This project currently uses simulated AWS-style cloud resources with sample pricing data.

## 2. Problem Statement

Cloud users often need to select different computing resources while managing limited budgets.

Choosing resources manually can result in:
- Unnecessary cloud expenditure.
- Underutilized resources.
- Poor resource allocation.
- Difficulty identifying the best combination of resources.

Our application addresses this problem using algorithmic optimization techniques.

## 3. Objectives

- Optimize cloud resource allocation within a given budget.
- Maximize total resource capacity.
- Compare different optimization algorithms.
- Identify cost-effective resource combinations.
- Provide a foundation for intelligent cloud cost optimization.

## 4. Key Features

- Budget-based cloud resource optimization.
- Resource selection using optimization algorithms.
- Comparison of Greedy, Dynamic Programming and Brute Force.
- Calculation of total cost and total capacity.
- Calculation of unused budget.
- Simulated AWS-style resource catalog.

## 5. Algorithms Used

### 5.1 Greedy Algorithm

The Greedy algorithm selects resources based on their capacity-to-cost ratio.

It prioritizes resources that provide more capacity per unit of cost.

- Time Complexity: O(n log n)
- Space Complexity: O(n)
- Produces a fast approximate solution.
- Does not guarantee an optimal solution.

### 5.2 Dynamic Programming (0/1 Knapsack)

Dynamic Programming finds the optimal combination of resources within the given budget.

Each resource can either be selected or not selected.

- Time Complexity: O(n × B)
- Space Complexity: O(n × B)

Here, `n` represents the number of resources and `B` represents the integer budget.

### 5.3 Brute Force Algorithm

Brute Force explores all possible combinations of resources to find the optimal solution.

- Time Complexity: O(2ⁿ)
- Auxiliary Space Complexity: O(n)

It guarantees an optimal solution but is suitable only for small datasets.

## 6. Optimization Approach

The problem is modeled as a 0/1 Knapsack problem.

**Objective:**

Maximize total capacity.

**Constraint:**

Total resource cost must not exceed the user's budget.

Mathematically:

Maximize:

`Σ (capacity[i] × x[i])`

Subject to:

`Σ (monthlyCost[i] × x[i]) ≤ Budget`

Where:

- `x[i] = 1` if a resource is selected.
- `x[i] = 0` if a resource is not selected.

## 7. Sample Input

```javascript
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
```

## 8. Sample Algorithm Results

| Algorithm | Selected Resources | Total Cost | Capacity |
|---|---|---:|---:|
| Greedy | Medium + Small | ₹15,000 | 40 |
| Dynamic Programming | Small + Large | ₹25,000 | 50 |
| Brute Force | Small + Large | ₹25,000 | 50 |

The results demonstrate that Greedy may produce a suboptimal solution, while Dynamic Programming and Brute Force find the optimal solution for this example.

## 9. Project Structure

```text
adpack/
│
├── algorithms/
│   ├── greedy.js
│   ├── knapsack.js
│   ├── bruteForce.js
│   └── validateInput.js
│
├── tests/
│   ├── cloud-greedy-test.js
│   ├── cloud-dp-test.js
│   └── cloud-bruteforce-test.js
│
├── backend/
│
├── frontend/
│
├── package.json
└── README.md
```

*Note: The backend and frontend folders should be updated to match the actual repository structure.*

## 10. Installation and Execution

### Prerequisites

- Node.js
- npm
- Git

### Clone the Repository

```bash
git clone https://github.com/nangunuripranitha-14/adpack.git
```

### Navigate to the Project

```bash
cd adpack
```

### Install Dependencies

```bash
npm install
```

### Run Individual Algorithm Tests

```bash
node tests/cloud-greedy-test.js
```

```bash
node tests/cloud-dp-test.js
```

```bash
node tests/cloud-bruteforce-test.js
```

## 11. Technologies Used

- JavaScript
- Node.js
- Express.js (backend)
- HTML, CSS and JavaScript / frontend framework used by the project
- Git and GitHub

## 12. Future Enhancements

- Intelligent automatic algorithm selection based on input size and computational limits.
- Interactive cloud resource dashboard.
- Cost-saving recommendations.
- Visual comparison of algorithm performance.
- Integration with real cloud provider APIs.
- Support for additional cloud providers.
- Application deployment for public access.

## 13. Team Contributions

The project is developed collaboratively.

- **Teammate 1:** Optimization algorithms and input validation.
- **Teammate 2:** Backend development and API integration.
- **Teammate 3:** Frontend development and dashboard.

## 14. Conclusion

The Smart Cloud Resource Cost Optimizer demonstrates how algorithmic techniques can improve cloud resource allocation under budget constraints.

By comparing Greedy, Dynamic Programming and Brute Force approaches, the project highlights the trade-offs between execution efficiency and optimization accuracy.

The application aims to make cloud resource allocation more efficient, cost-conscious and intelligent.

---

**GitHub Repository:**  
https://github.com/nangunuripranitha-14/adpack