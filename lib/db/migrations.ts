/*
 * Versioned database migrations.
 *
 * Each migration runs once, in order, inside a transaction, and is recorded
 * in schema_migrations. They run automatically on the first connection of
 * each server instance (an advisory lock stops two instances from migrating
 * at the same time). Never edit a migration that has shipped: add a new one.
 */

export interface Migration {
  version: number;
  name: string;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial schema',
    sql: `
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
create unique index if not exists items_real_url on items (source_url) where kind = 'real';
create index if not exists items_pool on items (locale, country, topic, kind, created_at desc);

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
create unique index if not exists runs_one_daily on runs (participant_id, day) where mode = 'daily';
create index if not exists runs_boards on runs (mode, day, finished_at);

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

create table if not exists ai_usage (
  day date primary key,
  calls integer not null default 0
);
`,
  },
  {
    version: 2,
    name: 'indexes for percentiles, dashboard and selection',
    sql: `
create index if not exists answers_created on answers (created_at);
create index if not exists answers_participant_created on answers (participant_id, created_at);
create index if not exists runs_participant_mode on runs (participant_id, mode, started_at);
create index if not exists runs_mode_finished on runs (mode, finished_at) where finished_at is not null;
create index if not exists items_fake_technique on items (technique) where kind = 'fake';
create index if not exists items_created on items (created_at);
create index if not exists participants_country on participants (country);
create index if not exists participants_age on participants (age_band);
`,
  },
  {
    version: 3,
    name: 'rate limits',
    sql: `
create table if not exists rate_limits (
  key text not null,
  bucket bigint not null,
  hits integer not null default 0,
  primary key (key, bucket)
);
create index if not exists rate_limits_bucket on rate_limits (bucket);
`,
  },
  {
    version: 4,
    name: 'youngest age band is 14 to 17',
    sql: `
update participants set age_band = '14-17' where age_band = 'u18';
update items set age_band = '14-17' where age_band = 'u18';
`,
  },
  {
    version: 5,
    name: 'let a participant identifier change (start over without losing statistics)',
    sql: `
alter table runs drop constraint runs_participant_id_fkey,
  add constraint runs_participant_id_fkey
    foreign key (participant_id) references participants (id) on delete cascade on update cascade;
alter table answers drop constraint answers_participant_id_fkey,
  add constraint answers_participant_id_fkey
    foreign key (participant_id) references participants (id) on delete cascade on update cascade;
`,
  },
  {
    version: 6,
    name: 'generation problems, so a round without fakes can be explained',
    sql: `
create table if not exists gen_problems (
  id bigserial primary key,
  at timestamptz not null default now(),
  segment text not null,
  stage text not null,
  detail text not null
);
create index if not exists gen_problems_at on gen_problems (at);
`,
  },
  {
    version: 7,
    name: 'retry list for failed fake generation',
    sql: `
create table if not exists gen_retries (
  key text primary key,
  opts jsonb not null,
  attempts integer not null default 1,
  next_at timestamptz not null,
  first_failed_at timestamptz not null default now(),
  last_error text
);
create index if not exists gen_retries_next on gen_retries (next_at);
`,
  },
];
