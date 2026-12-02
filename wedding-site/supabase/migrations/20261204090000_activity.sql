-- The admin's activity log (/admin/aktivita, activity.ts): who did what and when.
-- Holds no personal data of guests: the actor is 'baska', 'misko', 'guest' or 'unknown'
-- (a failed login), the target only a record id, resolved to a name while it exists.
do $migration$
declare
  app_schema text;
  app_role text;
begin
  foreach app_schema in array array['wedding_public', 'wedding_test'] loop
    app_role := app_schema || '_app';
    execute format($sql$
      create table %1$I.activity (
        id text primary key,
        at timestamptz(3) not null,
        actor text not null check (actor in ('baska', 'misko', 'guest', 'unknown')),
        action text not null check (length(action) <= 40),
        target text not null default '' check (length(target) <= 80),
        detail text not null default '' check (length(detail) <= 200)
      )
    $sql$, app_schema);
    execute format('create index activity_at on %I.activity (at desc)', app_schema);
    execute format('alter table %I.activity enable row level security', app_schema);
    execute format('grant select, insert on %I.activity to %I', app_schema, app_role);
    execute format('create policy wedding_app on %I.activity to %I using (true) with check (true)', app_schema, app_role);
  end loop;
end
$migration$;
