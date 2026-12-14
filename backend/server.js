'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createApp } = require('./app');

/**
 * Loads key=value pairs from backend/.env into process.env when present,
 * without overriding variables already set by the host environment.
 *
 * @param {string} [envPath]
 */
function loadLocalEnv(envPath = path.join(__dirname, '.env')) {
  if (!fs.existsSync(envPath)) return;

  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (key && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

loadLocalEnv();

const PORT = Number(process.env.PORT) || 5000;
const app = createApp();

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`CloudWise backend server listening on port ${PORT}`);
  });
}

module.exports = {
  loadLocalEnv,
};
