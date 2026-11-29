#!/usr/bin/env node
// Sets TAIlored's environment variables on Vercel (Production) from the
// terminal, then offers to deploy and check the result. Works on Windows
// (PowerShell), macOS and Linux: it only needs Node.js.
//
//   npm run setup:vercel
//
// Options:  --deploy | --no-deploy   skip the deploy question
// Optional environment variables to skip prompts (useful in scripts):
//   GEMINI_API_KEY, SITE_URL, CONTACT_EMAIL, DAILY_BUDGET
//
// The Vercel CLI runs through npx, nothing to install. Secrets are generated
// here or typed without echo, and are never written to disk.
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { Writable } from 'node:stream';
import readline from 'node:readline';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);

// VERCEL_CMD exists so the script can be tested against a stub.
const VC = process.env.VERCEL_CMD ?? 'npx -y vercel@latest';
const flags = new Set(process.argv.slice(2));

const say = (m) => console.log(`\n\x1b[1m${m}\x1b[0m`);
const ok = (m) => console.log(`  ✓ ${m}`);
const warn = (m) => console.log(`  ! ${m}`);

function run(args, { input, inherit = false } = {}) {
  const res = spawnSync(`${VC} ${args}`, {
    shell: true, cwd: root, input,
    encoding: 'utf8',
    stdio: inherit ? 'inherit' : ['pipe', 'pipe', 'pipe'],
  });
  return { code: res.status ?? 1, out: `${res.stdout ?? ''}${res.stderr ?? ''}`, stdout: res.stdout ?? '' };
}

function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    let muted = false;
    const output = new Writable({
      write(chunk, enc, cb) { if (!muted) process.stdout.write(chunk, enc); cb(); },
    });
    const rl = readline.createInterface({ input: process.stdin, output, terminal: true });
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write('\n');
      resolve(answer.trim());
    });
    muted = hidden;
  });
}

const secret = () => randomBytes(36).toString('base64url').slice(0, 40);

say('1/5  Vercel account');
let who = run('whoami');
if (who.code !== 0) {
  console.log('  Not logged in. Opening the login...');
  run('login', { inherit: true });
  who = run('whoami');
  if (who.code !== 0) { console.error('  Login failed.'); process.exit(1); }
}
// The CLI prints its version banner on stderr; the username is on stdout.
ok(`logged in as ${who.stdout.trim().split('\n').pop() || 'your Vercel account'}`);

say('2/5  Project');
// "vercel link" writes project.json, or repo.json when it links by Git.
const linkFile = ['project.json', 'repo.json'].map((f) => path.join(root, '.vercel', f)).find(existsSync);
if (!linkFile) {
  console.log("  Linking this folder to your Vercel project (choose the existing 'tailored' project)...");
  run('link', { inherit: true });
}
const linked = ['project.json', 'repo.json'].map((f) => path.join(root, '.vercel', f)).find(existsSync);
if (linked) {
  const link = JSON.parse(readFileSync(linked, 'utf8'));
  const name = link.projectName ?? link.projects?.[0]?.name ?? link.projectId;
  ok(`linked to Vercel project${name ? ` ${name}` : ''}`);
} else {
  warn('could not confirm the link; continuing with the default project');
}

const listed = run('env ls --environment production').out;
const has = (name) => new RegExp(`(^|[^A-Z0-9_])${name}([^A-Z0-9_]|$)`).test(listed);

function add(name, value, kind = 'secret') {
  const flag = kind === 'config' ? '--no-sensitive' : '--sensitive';
  const res = run(`env add ${name} --environment production ${flag}`, { input: value });
  if (res.code !== 0) {
    console.error(`  ✗ could not add ${name}:\n${res.out}`);
    process.exit(1);
  }
  ok(`${name} added`);
}

say('3/5  Secrets (generated here)');
let adminPassword = process.env.ADMIN_PASSWORD ?? '';
let generatedAdmin = '';
for (const name of ['ADMIN_PASSWORD', 'RATE_LIMIT_SALT', 'CRON_SECRET']) {
  if (has(name)) { ok(`${name} already exists, left as it is`); continue; }
  const value = (name === 'ADMIN_PASSWORD' && adminPassword) || secret();
  add(name, value, 'secret');
  if (name === 'ADMIN_PASSWORD') { adminPassword = value; generatedAdmin = value; }
}

say('4/5  Gemini key and site settings');
if (has('GEMINI_API_KEY')) {
  ok('GEMINI_API_KEY already exists, left as it is');
} else {
  console.log('  Create the key at https://aistudio.google.com/apikey (no billing) and paste it.');
  const key = process.env.GEMINI_API_KEY ?? await ask('  GEMINI_API_KEY (hidden, Enter to skip): ', { hidden: true });
  if (key) add('GEMINI_API_KEY', key, 'secret');
  else warn('skipped: the site stays in demo mode until you add it');
}
if (has('NEXT_PUBLIC_SITE_URL')) {
  ok('NEXT_PUBLIC_SITE_URL already exists');
} else {
  const site = (process.env.SITE_URL ?? await ask('  Public site URL, e.g. https://tailored.vercel.app (Enter to skip): ')).replace(/\/$/, '');
  if (site) add('NEXT_PUBLIC_SITE_URL', site, 'config'); else warn('NEXT_PUBLIC_SITE_URL skipped');
}
if (has('NEXT_PUBLIC_CONTACT_EMAIL')) {
  ok('NEXT_PUBLIC_CONTACT_EMAIL already exists');
} else {
  const mail = process.env.CONTACT_EMAIL ?? await ask('  Contact email for the privacy page (Enter to skip): ');
  if (mail) add('NEXT_PUBLIC_CONTACT_EMAIL', mail, 'config'); else warn('contact email skipped');
}
if (has('GEMINI_DAILY_BUDGET')) {
  ok('GEMINI_DAILY_BUDGET already exists');
} else {
  const budget = process.env.DAILY_BUDGET ?? await ask('  Daily Gemini request budget, a bit under your Flash-Lite quota [450]: ');
  add('GEMINI_DAILY_BUDGET', budget || '450', 'config');
}

if (generatedAdmin) {
  say('Save this now: dashboard password');
  console.log(`  ${generatedAdmin}`);
  console.log('  (Vercel will not show it again. Put it in the team password manager.)');
}

say('5/5  Deploy');
console.log('  Variables only apply to new deployments.');
const dirty = spawnSync('git', ['status', '--porcelain'], { encoding: 'utf8', cwd: root }).stdout?.trim();
if (dirty) warn('You have uncommitted changes; a deployment from this folder would include them.');
let go = flags.has('--deploy');
if (!flags.has('--deploy') && !flags.has('--no-deploy')) {
  go = /^[yYsS]/.test(await ask('  Deploy to production now from this folder? [y/N] '));
}
if (go) {
  run('deploy --prod --yes', { inherit: true });
  const url = await ask('  Site URL to check (e.g. https://tailored.vercel.app): ');
  if (url) {
    spawnSync(process.execPath, ['scripts/check-deploy.mjs', url], {
      stdio: 'inherit', cwd: root, env: { ...process.env, ADMIN_PASSWORD: adminPassword },
    });
  }
} else {
  console.log('  Skipped. Redeploy from the Vercel dashboard, or with: npx vercel deploy --prod');
  console.log('  Then check it with: npm run check:deploy -- https://your-site');
}
