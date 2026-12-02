-- How the couple settles answers: who in an answer isn't counted („Nepočítať“),
-- how an answer stands against newer ones (records.ts `Standing`), and reviews
-- marked as settled (settled.ts). Existing answers read as counted as usual.
do $migration$
declare
  app_schema text;
  app_role text;
begin
  foreach app_schema in array array['wedding_public', 'wedding_test'] loop
    app_role := app_schema || '_app';
    execute format($sql$
      alter table %1$I.answers
        add column excluded jsonb not null default '[]' check (jsonb_typeof(excluded) = 'array'),
        add column standing text not null default '' check (standing in ('', 'keep', 'replaced'))
    $sql$, app_schema);

    execute format($sql$
      create table %1$I.settled (
        key text primary key check (length(key) <= 400),
        stamp text not null check (length(stamp) <= 2000),
        settled_at timestamptz(3) not null
      )
    $sql$, app_schema);
    execute format('alter table %I.settled enable row level security', app_schema);
    execute format('grant select, insert, update, delete on %I.settled to %I', app_schema, app_role);
    execute format('create policy wedding_app on %I.settled to %I using (true) with check (true)', app_schema, app_role);
  end loop;
end
$migration$;
