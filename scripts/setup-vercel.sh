#!/usr/bin/env bash
# Sets TAIlored's environment variables on Vercel (Production) from the
# terminal, then offers to deploy and check the result.
#
#   bash scripts/setup-vercel.sh
#
# Needs Node.js. The Vercel CLI runs through npx, nothing to install. Secrets
# are generated here or typed without echo; none is written to disk.
set -euo pipefail
cd "$(dirname "$0")/.."

VC="npx -y vercel@latest"

say()  { printf '\n\033[1m%s\033[0m\n' "$*"; }
warn() { printf '  ! %s\n' "$*"; }
ok()   { printf '  \xe2\x9c\x93 %s\n' "$*"; }

gen() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -base64 48 | tr -d '\n=+/' | cut -c1-40
  else
    head -c 64 /dev/urandom | base64 | tr -d '\n=+/' | cut -c1-40
  fi
}

say "1/5  Vercel account"
if ! $VC whoami >/dev/null 2>&1; then
  echo "  Not logged in. Opening the login..."
  $VC login
fi
ok "logged in as $($VC whoami 2>/dev/null | tail -1)"

say "2/5  Project"
if [ ! -f .vercel/project.json ]; then
  echo "  Linking this folder to your Vercel project (choose the existing 'tailored' project)..."
  $VC link
fi
ok "linked to $(sed -n 's/.*"projectName": *"\([^"]*\)".*/\1/p' .vercel/project.json | head -1)"

existing="$($VC env ls --environment production 2>/dev/null || true)"
has() { grep -qw "$1" <<<"$existing"; }

# add NAME VALUE [secret|config]
add() {
  local name="$1" value="$2" kind="${3:-secret}" flag="--sensitive"
  [ "$kind" = config ] && flag="--no-sensitive"
  printf '%s' "$value" | $VC env add "$name" --environment production "$flag" >/dev/null
  ok "$name added"
}

say "3/5  Secrets (generated here)"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
generated_admin=""
for name in ADMIN_PASSWORD RATE_LIMIT_SALT CRON_SECRET; do
  if has "$name"; then ok "$name already exists, left as it is"; continue; fi
  value="${!name:-$(gen)}"
  add "$name" "$value" secret
  if [ "$name" = ADMIN_PASSWORD ]; then ADMIN_PASSWORD="$value"; generated_admin="$value"; fi
done

say "4/5  Gemini key and site settings"
if has GEMINI_API_KEY; then
  ok "GEMINI_API_KEY already exists, left as it is"
else
  echo "  Create the key at https://aistudio.google.com/apikey (no billing) and paste it."
  read -rsp "  GEMINI_API_KEY (hidden, Enter to skip): " key; echo
  if [ -n "$key" ]; then add GEMINI_API_KEY "$key" secret; else warn "skipped: the site stays in demo mode until you add it"; fi
fi
if ! has NEXT_PUBLIC_SITE_URL; then
  read -rp "  Public site URL, e.g. https://tailored.vercel.app (Enter to skip): " site
  site="${site%/}"
  if [ -n "$site" ]; then add NEXT_PUBLIC_SITE_URL "$site" config; else warn "NEXT_PUBLIC_SITE_URL skipped"; fi
else ok "NEXT_PUBLIC_SITE_URL already exists"; fi
if ! has NEXT_PUBLIC_CONTACT_EMAIL; then
  read -rp "  Contact email for the privacy page (Enter to skip): " mail
  if [ -n "$mail" ]; then add NEXT_PUBLIC_CONTACT_EMAIL "$mail" config; else warn "contact email skipped"; fi
else ok "NEXT_PUBLIC_CONTACT_EMAIL already exists"; fi
if ! has GEMINI_DAILY_BUDGET; then
  read -rp "  Daily Gemini request budget, a bit under your Flash-Lite quota [450]: " budget
  add GEMINI_DAILY_BUDGET "${budget:-450}" config
else ok "GEMINI_DAILY_BUDGET already exists"; fi

if [ -n "$generated_admin" ]; then
  say "Save this now: dashboard password"
  echo "  $generated_admin"
  echo "  (Vercel will not show it again. Put it in the team password manager.)"
fi

say "5/5  Deploy"
echo "  Variables only apply to new deployments."
if [ -n "$(git status --porcelain 2>/dev/null)" ]; then
  warn "You have uncommitted changes; the deployment would include them."
fi
read -rp "  Deploy to production now from this folder? [y/N] " go
if [[ "$go" =~ ^[YySs]$ ]]; then
  $VC deploy --prod --yes
  read -rp "  Site URL to check (e.g. https://tailored.vercel.app): " url
  if [ -n "$url" ]; then
    ADMIN_PASSWORD="$ADMIN_PASSWORD" node scripts/check-deploy.mjs "$url" || true
  fi
else
  echo "  Skipped. Redeploy later from the Vercel dashboard, or with: $VC deploy --prod"
  echo "  Then check it with: ADMIN_PASSWORD='...' npm run check:deploy -- https://your-site"
fi
