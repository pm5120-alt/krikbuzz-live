set search_path to krik;
create table if not exists users(
 id serial primary key, email text unique not null, name text not null,
 password_hash text not null, role text not null default 'fan' check(role in ('fan','admin'))
);
create table if not exists balls(
 match_id text default 'demo', seq integer not null, cycle integer not null,
 innings integer not null, over_no integer not null, delivery jsonb not null,
 created_at timestamptz default now(), primary key(match_id,seq)
);
create table if not exists predictions(
 user_id integer references users, match_id text default 'demo',
 cycle integer, innings integer, over_no integer, bucket text not null, points integer,
 primary key(user_id,match_id,cycle,innings,over_no)
);
create index if not exists predictions_cycle on predictions(cycle,innings,over_no);
create table if not exists chat_messages(
 id serial primary key, match_id text default 'demo', user_id integer references users,
 body text not null, created_at timestamptz default now()
);
create table if not exists styles(position integer primary key, style integer not null);
create index if not exists balls_cycle on balls(cycle,innings,over_no);
create index if not exists balls_seq on balls(seq);
