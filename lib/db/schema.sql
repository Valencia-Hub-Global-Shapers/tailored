-- TAIlored schema. Applied automatically on first connection
-- (every statement is idempotent), or paste it in the Neon SQL editor.

create table if not exists participants (
  id uuid primary key,
  locale text not null,
  country text not null,
  region text,
  age_band text not null,
  interests text[] not null default '{}',
  sources text[] not null default '{}',
  best_streak integer not null default 0,
  daily_streak integer not null default 0,
  best_daily integer not null default 0,
  last_daily date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists items (
  id uuid primary key,
  kind text not null check (kind in ('real', 'fake')),
  locale text not null,
  country text not null,
  topic text not null,
  age_band text,
  headline text not null,
  source_name text,
  source_url text,
  published_at timestamptz not null default now(),
  technique text,
  explanation text,
  appeal text,
  tells text[] not null default '{}',
  verify text,
  model text,
  created_at timestamptz not null default now()
);
create unique index if not exists items_real_url
  on items (source_url) where kind = 'real';
create index if not exists items_pool
  on items (locale, country, topic, kind, created_at desc);

create table if not exists daily_sets (
  day date not null,
  locale text not null,
  country text not null,
  item_ids uuid[] not null,
  created_at timestamptz not null default now(),
  primary key (day, locale, country)
);

create table if not exists runs (
  id uuid primary key,
  participant_id uuid not null references participants (id) on delete cascade,
  mode text not null,
  locale text not null,
  country text not null,
  day date,
  item_ids uuid[] not null default '{}',
  position integer not null default 0,
  score integer not null default 0,
  correct integer not null default 0,
  alive boolean not null default true,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create unique index if not exists runs_one_daily
  on runs (participant_id, day) where mode = 'daily';
create index if not exists runs_boards
  on runs (mode, day, finished_at);

create table if not exists answers (
  id bigserial primary key,
  run_id uuid not null references runs (id) on delete cascade,
  participant_id uuid not null references participants (id) on delete cascade,
  item_id uuid not null references items (id) on delete cascade,
  mode text not null,
  guess text not null,
  confidence smallint not null,
  correct boolean not null,
  points integer not null,
  ms integer,
  created_at timestamptz not null default now(),
  unique (run_id, item_id)
);
create index if not exists answers_item on answers (item_id);
create index if not exists answers_participant on answers (participant_id);

create table if not exists gen_locks (
  key text primary key,
  until timestamptz not null
);

-- One row per UTC day: how many Gemini calls were spent. Keeps usage under
-- the free-tier quota no matter how many people play.
create table if not exists ai_usage (
  day date primary key,
  calls integer not null default 0
);
