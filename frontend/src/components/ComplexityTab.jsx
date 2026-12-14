import React from 'react';

export default function ComplexityTab() {
  return (
    <div className="tab-content">
      <section className="panel">
        <h2 id="complexity-table-heading">Algorithm Complexity &amp; CloudWise Model Trade-offs</h2>
        <p className="muted-text">
          Engineering reference for why 0/1 Knapsack Dynamic Programming outperforms Greedy on indivisible optional cloud resources, and how execution time and memory scale.
        </p>

        <div tabIndex={0} role="region" aria-labelledby="complexity-table-heading" className="table-wrap">
          <table className="data-table">
            <caption className="visually-hidden">
              Time complexity, space complexity, optimality, and trade-offs for Greedy, 0/1 Knapsack DP, and Brute Force
            </caption>
            <thead>
              <tr>
                <th scope="col">Approach</th>
                <th scope="col">Time Complexity</th>
                <th scope="col">Space Complexity</th>
                <th scope="col">Optimality</th>
                <th scope="col">Trade-off</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Greedy (Capacity / Cost Ratio)</th>
                <td className="mono">O(n log n)</td>
                <td className="mono">O(n)</td>
                <td>Not guaranteed</td>
                <td>Fast sorting heuristic using exact BigInt ratio comparison, but can leave budget unused on indivisible cloud nodes.</td>
              </tr>
              <tr>
                <th scope="row">0/1 Knapsack DP</th>
                <td className="mono">O(n · B)</td>
                <td className="mono">O(n · B)</td>
                <td>Always optimal (exact)</td>
                <td>Pseudo-polynomial in integer monthly budget B (INR); guarded at B &le; ₹1,000,000 and 6,000,000 DP cells in the API.</td>
              </tr>
              <tr>
                <th scope="row">Brute Force</th>
                <td className="mono">O(2&#x207F;)</td>
                <td className="mono">O(n) recursion</td>
                <td>Always optimal (exact)</td>
                <td>Exponential blowup; safely capped at n &le; 20 in /api/optimize and n &le; 15 in benchmarks.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Practical Interpretation: Choosing an Algorithm</h2>
        <div className="complexity-guide-grid">
          <article className="guide-card">
            <h3>Greedy Heuristic</h3>
            <p className="muted-text">
              Best for instant prioritization when approximate capacity is acceptable. Deterministic exact <code>BigInt</code> cross-multiplication breaks ratio ties without floating-point drift, but greedy commitment skips combinations that fill remaining INR budget better.
            </p>
          </article>
          <article className="guide-card guide-card-accent">
            <h3>0/1 Knapsack DP</h3>
            <p className="muted-text">
              Default optimal solver for CloudWise when monthly budget <code>B</code> and <code>(n + 1) × (B + 1)</code> cells fit API safety limits. Reconstructs the exact maximum-capacity subset under indivisible 0/1 constraints.
            </p>
          </article>
          <article className="guide-card">
            <h3>Brute Force Baseline</h3>
            <p className="muted-text">
              Enumerates all <code>2&#x207F;</code> subsets to independently verify DP optimality on small portfolios. Automatically skipped above <code>n = 20</code> in optimization requests and above <code>n = 15</code> in repeated benchmarks.
            </p>
          </article>
        </div>
      </section>

      <section className="panel two-col">
        <div>
          <h3>Why Greedy Falls Short</h3>
          <p>
            Greedy sorts optional resources by descending <code>capacity / monthlyCost</code> ratio and commits irrevocably. On indivisible 0/1 allocations, a high-ratio node can block larger combinations that utilize the budget better—for example, with Budget <code>₹25,000</code>, Greedy picks <code>ec2-medium (₹10,000, 30 CU) + ec2-small (₹5,000, 10 CU)</code> for <code>40 CU</code> (<code>₹10,000</code> unused), whereas DP selects <code>ec2-small + ec2-large</code> for <code>50 CU</code> at full <code>₹25,000</code> utilization.
          </p>
        </div>
        <div>
          <h3>Model Assumptions &amp; Pseudo-Polynomial Scaling</h3>
          <p>
            CloudWise models each row as an <strong>independent optional 0/1 resource</strong> and treats <code>capacity</code> as a <strong>user-supplied, provider-agnostic integer Capacity Units score</strong> (CPU and RAM are never merged heuristically). Because DP allocates an <code>(n + 1) × (B + 1)</code> table, runtime and memory grow linearly with integer INR budget <code>B</code>—a classic pseudo-polynomial trade-off bounded by backend resource limits.
          </p>
        </div>
      </section>
    </div>
  );
}
