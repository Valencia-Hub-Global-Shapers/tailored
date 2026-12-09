#!/usr/bin/env node
// Checks a deployed TAIlored site and says what is still missing.
//
//   node scripts/check-deploy.mjs https://your-site.vercel.app
//   ADMIN_PASSWORD=... node scripts/check-deploy.mjs https://your-site.vercel.app
//
// Without the dashboard password it checks what is public. With it, the
// site also reports which settings are present (never their values).
// Exit code is 1 if any check fails. Use --allow-demo to accept demo mode.

const args = process.argv.slice(2);
const base = (args.find((a) => /^https?:\/\//.test(a)) ?? '').replace(/\/$/, '');
const allowDemo = args.includes('--allow-demo');
const password = process.env.ADMIN_PASSWORD ?? '';

if (!base) {
  console.error('Usage: node scripts/check-deploy.mjs https://your-site.vercel.app [--allow-demo]');
  process.exit(2);
}

let failures = 0;
const ok = (m) => console.log(`  ✓ ${m}`);
const warn = (m) => console.log(`  ! ${m}`);
const bad = (m) => { failures += 1; console.log(`  ✗ ${m}`); };

async function get(path, headers = {}) {
  try {
    const res = await fetch(base + path, { headers, redirect: 'manual', signal: AbortSignal.timeout(30_000) });
    return res;
  } catch (error) {
    return { status: 0, error: String(error), headers: new Headers() };
  }
}

const FIX = {
  AI_API_KEY: 'The CompactifAI API key (https://docs.compactif.ai)',
  ADMIN_PASSWORD: 'Any long random password for the team dashboard',
  RATE_LIMIT_SALT: 'Any long random string (hashes IPs for rate limiting)',
  CRON_SECRET: 'Any long random string (protects the daily job)',
  NEXT_PUBLIC_SITE_URL: 'The public URL, no trailing slash',
  NEXT_PUBLIC_CONTACT_EMAIL: 'Contact email shown on the privacy page',
  AI_DAILY_BUDGET: 'Optional, defaults to 450 AI requests a day; tune it to the CompactifAI plan',
};
const OPTIONAL = new Set(['AI_DAILY_BUDGET', 'NEXT_PUBLIC_CONTACT_EMAIL']);

console.log(`\nChecking ${base}\n`);

console.log('Site');
for (const path of ['/es', '/en', '/es/guide', '/es/privacy']) {
  const res = await get(path);
  if (res.status === 200 || (res.status >= 300 && res.status < 400)) ok(`${path} responds (${res.status})`);
  else bad(`${path} did not respond (${res.status || res.error})`);
}
const og = await get('/api/og?l=es');
if (og.status === 200 && String(og.headers.get('content-type')).includes('image/png')) ok('share images render');
else bad(`share images failed (${og.status})`);

console.log('\nDatabase and mode');
const health = await get('/api/health', password ? { 'x-admin-password': password } : {});
let info = null;
if (health.status === 0) {
  bad(`health endpoint unreachable: ${health.error}`);
} else {
  try { info = await health.json(); } catch { /* not json */ }
  if (!info) bad(`health endpoint returned ${health.status} without data`);
}
if (info) {
  if (info.db) ok('database answers');
  else bad('database is not reachable: check DATABASE_URL / the Neon integration');
  if (info.mode === 'live') ok('live mode: real news and AI-written fakes');
  else if (allowDemo) warn('demo mode (allowed)');
  else bad('demo mode: AI_API_KEY is missing or the site was not redeployed after adding it');
}

console.log('\nSettings');
const session = await get('/api/admin/session');
let enabled = null;
try { enabled = (await session.json()).enabled; } catch { /* ignore */ }
if (enabled === true) ok('team dashboard is enabled');
else if (enabled === false) bad('team dashboard is off: ADMIN_PASSWORD is missing');

if (info?.config) {
  if (info.databaseVariable) ok(`database connection read from ${info.databaseVariable}`);
  if (info.migrations !== undefined) {
    if (info.migrations >= 1) ok(`${info.migrations} database migrations applied`);
    else bad('no migrations recorded');
  }
  for (const [name, present] of Object.entries(info.config)) {
    if (present) ok(`${name} is set`);
    else if (OPTIONAL.has(name)) warn(`${name} is not set (optional). ${FIX[name] ?? ''}`);
    else bad(`${name} is not set. ${FIX[name] ?? ''}`);
  }
  if (info.ai) {
    if (info.ai.models) ok(`AI models, in order: ${info.ai.models.join(', ')}`);
    ok(`AI requests today: ${info.ai.callsToday} of a ${info.ai.dailyBudget} budget`);
  }
  if (info.problems?.length) {
    warn(`content problems in the last two days (newest first):`);
    for (const p of info.problems) {
      console.log(`    ${new Date(p.at).toISOString().slice(0, 16)}  ${p.segment}  ${p.stage}: ${p.detail}`);
    }
  } else if (info.problems) {
    ok('no content problems in the last two days');
  }
} else {
  warn('Set ADMIN_PASSWORD in your shell to also check which settings are present.');
}

console.log(failures ? `\n${failures} problem${failures > 1 ? 's' : ''} found.\n` : '\nAll good.\n');
process.exit(failures ? 1 : 0);
