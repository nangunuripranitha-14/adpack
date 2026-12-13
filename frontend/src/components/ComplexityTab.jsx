import React from 'react';

export default function ComplexityTab() {
  return (
    <div className="tab-content">
      <section className="panel">
        <h2>Algorithm Complexity &amp; Trade-offs</h2>
        <p className="muted-text">
          Core engineering reference for why 0/1 Knapsack DP outperforms Greedy on indivisible campaign slots, and how its runtime scales.
        </p>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Approach</th>
                <th>Time Complexity</th>
                <th>Space Complexity</th>
                <th>Optimality</th>
                <th>Trade-off</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Greedy (Ratio-Based)</strong></td>
                <td className="mono">O(n log n)</td>
                <td className="mono">O(n)</td>
                <td>Not guaranteed</td>
                <td>Fast sorting heuristic, but can leave budget unused on indivisible items.</td>
              </tr>
              <tr>
                <td><strong>0/1 Knapsack DP</strong></td>
                <td className="mono">O(n · W)</td>
                <td className="mono">O(n · W) full table / O(W) 1D</td>
                <td>Always optimal (exact)</td>
                <td>Pseudo-polynomial in integer budget W; bounded in API to prevent memory exhaustion.</td>
              </tr>
              <tr>
                <td><strong>Brute Force</strong></td>
                <td className="mono">O(2ⁿ)</td>
                <td className="mono">O(n) recursion</td>
                <td>Always optimal (exact)</td>
                <td>Exponential blowup; capped at n &le; 20 in /api/optimize and n &le; 15 in benchmarks.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel two-col">
        <div>
          <h3>Why Greedy Falls Short</h3>
          <p>
            Greedy sorts campaigns by <code>revenue / cost</code> ratio and picks from the top down. Because campaigns are indivisible (0/1), picking a high-ratio campaign can block two slightly lower-ratio campaigns that together fill the budget and earn more total revenue (e.g., Sample Example 2: <code>A(6,10)</code> leaves 4 unused vs. <code>&#123;B(5,6), C(5,6)&#125;</code> = 12).
          </p>
        </div>
        <div>
          <h3>Why DP Depends on Budget W</h3>
          <p>
            DP builds a table over <code>n</code> campaigns and every integer budget state <code>0..W</code>. If <code>W</code> grows very large (e.g., millions), both runtime and memory grow linearly with <code>W</code>—making it <em>pseudo-polynomial</em>. With a 1D array, space drops to <code>O(W)</code>, though reconstructing the selected items requires either storing the 2D table, parent pointers, or divide-and-conquer (Hirschberg-style).
          </p>
        </div>
      </section>
    </div>
  );
}
