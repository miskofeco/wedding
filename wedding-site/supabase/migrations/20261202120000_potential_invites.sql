-- Potential invitations and people: kept on the guest list, left out of the
-- counts until the couple confirms them. Existing rows read as not potential.
do $migration$
declare
  app_schema text;
begin
  foreach app_schema in array array['wedding_public', 'wedding_test'] loop
    execute format($sql$
      alter table %1$I.invites
        add column potential smallint not null default 0 check (potential in (0, 1)),
        add column potential_members jsonb not null default '[]' check (jsonb_typeof(potential_members) = 'array'),
        add column potential_slots integer not null default 0 check (potential_slots >= 0)
    $sql$, app_schema);
  end loop;
end
$migration$;
