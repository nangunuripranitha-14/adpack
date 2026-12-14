import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PRESETS, generateRandomResources } from '../src/presets.js';
import { validateOptimizationForm } from '../src/validation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(__dirname, '..', 'src');

function collectFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectFiles(full));
    else out.push(full);
  }
  return out;
}

test('CloudWise presets pass strict form validation and include illustrative pricing notices', () => {
  assert.ok(PRESETS.length >= 3);
  for (const preset of PRESETS) {
    const check = validateOptimizationForm(
      preset.budget,
      preset.resources,
      preset.currentDeploymentCost
    );
    assert.equal(check.ok, true, `Preset ${preset.key} failed validation`);
    assert.match(preset.description, /Illustrative/i);
  }

  const randomPack = generateRandomResources(12);
  assert.equal(randomPack.resources.length, 12);
  assert.equal(validateOptimizationForm(randomPack.budget, randomPack.resources).ok, true);
});

test('Frontend source removes stale AdPack campaign/revenue fields and keeps noValidate + disclaimers', () => {
  const files = collectFiles(srcDir);
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.equal(
      /\b(campaigns|selectedCampaigns|selectedCampaignIds|totalRevenue|expectedRevenue|AdPack)\b/.test(content),
      false,
      `Found stale AdPack identifier in ${path.basename(file)}`
    );
  }

  const optimizerSource = fs.readFileSync(path.join(srcDir, 'components', 'OptimizerTab.jsx'), 'utf8');
  const apiSource = fs.readFileSync(path.join(srcDir, 'api.js'), 'utf8');
  const benchmarkSource = fs.readFileSync(path.join(srcDir, 'components', 'BenchmarkTab.jsx'), 'utf8');
  const appSource = fs.readFileSync(path.join(srcDir, 'App.jsx'), 'utf8');
  const mainSource = fs.readFileSync(path.join(srcDir, 'main.jsx'), 'utf8');
  const errorBoundarySource = fs.readFileSync(
    path.join(srcDir, 'components', 'ErrorBoundary.jsx'),
    'utf8'
  );
  const stylesSource = fs.readFileSync(path.join(srcDir, 'styles.css'), 'utf8');

  assert.equal(optimizerSource.includes('noValidate'), true);
  assert.equal(optimizerSource.includes('formatImprovementPercent'), true);
  assert.equal(optimizerSource.includes('formatEstimatedSavings'), true);
  assert.equal(optimizerSource.includes('illustrative sample INR pricing'), true);

  assert.equal(apiSource.includes('currentDeploymentCost'), true);
  assert.equal(apiSource.includes('resources'), true);
  assert.equal(benchmarkSource.includes('resourceCounts'), true);
  assert.equal(benchmarkSource.includes('dpCapacity'), true);
  assert.equal(benchmarkSource.includes('noValidate'), true);
  assert.equal(benchmarkSource.includes('validateBenchmarkForm'), true);

  assert.equal(appSource.includes('aria-label="Cloud Resource Optimizer"'), true);
  assert.equal(appSource.includes('aria-label="Benchmark & Scaling"'), true);
  assert.equal(appSource.includes('aria-label="Complexity & Trade-offs"'), true);
  assert.equal(appSource.includes('aria-current={'), true);
  assert.equal(appSource.includes('<ErrorBoundary'), true);
  assert.equal(mainSource.includes('<ErrorBoundary'), true);
  assert.equal(errorBoundarySource.includes('getDerivedStateFromError'), true);
  assert.equal(errorBoundarySource.includes('role="alert"'), true);
  assert.equal(errorBoundarySource.includes('Recover Dashboard'), true);
  assert.equal(stylesSource.includes(':focus-visible'), true);
});
