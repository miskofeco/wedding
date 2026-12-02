-- Accommodation planned by the couple on /admin/ubytovanie: one row per decision
-- about one person (who sleeps where, who pays, removed from the list).
-- Rows are matched to guests by name at read time, so no foreign key to answers.
do $migration$
declare
  app_schema text;
  app_role text;
begin
  foreach app_schema in array array['wedding_public', 'wedding_test'] loop
    app_role := app_schema || '_app';
    execute format($sql$
      create table %1$I.lodging (
        id text primary key,
        created_at timestamptz(3) not null,
        updated_at timestamptz(3) not null,
        answer_id text,
        invite_id text,
        name text not null,
        household text not null,
        listed smallint not null default 1 check (listed in (0, 1)),
        place text not null default '' check (place in ('', 'hlinne', 'zlatnik', 'other')),
        place_note text not null default '',
        payer text not null default '' check (payer in ('', 'us', 'guest'))
      )
    $sql$, app_schema);
    execute format('alter table %I.lodging enable row level security', app_schema);
    execute format('grant select, insert, update, delete on %I.lodging to %I', app_schema, app_role);
    execute format('create policy wedding_app on %I.lodging to %I using (true) with check (true)', app_schema, app_role);
  end loop;
end
$migration$;
