-- Each Vercel project has its own schema and login. The roles have no LOGIN
-- until their passwords are provisioned outside version control.
do $migration$
declare
  app_schema text;
  app_role text;
  table_name text;
begin
  foreach app_schema in array array['wedding_public', 'wedding_test'] loop
    app_role := app_schema || '_app';
    execute format('create role %I nologin', app_role);
    execute format('create schema %I', app_schema);
    execute format('revoke all on schema %I from public', app_schema);
    execute format('grant usage on schema %I to %I', app_schema, app_role);

    execute format($sql$
      create table %1$I.invites (
        id text primary key,
        created_at timestamptz(3) not null,
        updated_at timestamptz(3) not null,
        household text not null,
        members jsonb not null check (jsonb_typeof(members) = 'array'),
        expected integer not null check (expected > 0),
        side text not null check (side in ('bride', 'groom', 'both')),
        grp text not null,
        contact text not null,
        note text not null,
        reminded_at timestamptz(3),
        deleted_at timestamptz(3),
        sheet_pending smallint not null default 0 check (sheet_pending = 0)
      )
    $sql$, app_schema);

    execute format($sql$
      create table %1$I.answers (
        id text primary key,
        submitted_at timestamptz(3) not null,
        updated_at timestamptz(3) not null,
        source text not null check (source in ('web', 'admin')),
        submission text,
        name text not null,
        attending smallint not null check (attending in (0, 1)),
        guests integer not null check (guests >= 0),
        party jsonb not null check (jsonb_typeof(party) = 'array'),
        kids jsonb not null check (jsonb_typeof(kids) = 'array'),
        dietary text not null,
        message text not null,
        invite_id text references %1$I.invites (id) on delete set null,
        deleted_at timestamptz(3),
        sheet_pending smallint not null default 0 check (sheet_pending = 0),
        diets jsonb not null default '[]' check (jsonb_typeof(diets) = 'array'),
        stay text not null default '' check (stay in ('', 'yes', 'no'))
      )
    $sql$, app_schema);

    execute format('create unique index answers_submission on %I.answers (submission) where submission is not null', app_schema);
    execute format('create index answers_invite_id on %I.answers (invite_id)', app_schema);

    execute format($sql$
      create table %1$I.content (
        key text primary key,
        value text not null,
        updated_at timestamptz(3) not null
      );
      create table %1$I.login_attempts (
        key text primary key,
        count integer not null check (count > 0),
        since bigint not null
      );
      create index login_attempts_since on %1$I.login_attempts (since)
    $sql$, app_schema);

    foreach table_name in array array['invites', 'answers', 'content', 'login_attempts'] loop
      execute format('alter table %I.%I enable row level security', app_schema, table_name);
      execute format('grant select, insert, update, delete on %I.%I to %I', app_schema, table_name, app_role);
      execute format('create policy wedding_app on %I.%I to %I using (true) with check (true)', app_schema, table_name, app_role);
    end loop;
  end loop;
end
$migration$;
