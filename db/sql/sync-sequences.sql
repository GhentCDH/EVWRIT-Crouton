-- Re-sync every serial/identity sequence to max(id) of its column.
-- Needed because the EVWRIT dump loads rows with explicit ids but leaves the
-- sequences at 1, so every INSERT that relies on the default hits a duplicate key.
-- Idempotent and non-destructive (only moves sequences forward). Re-run after each dump:
--   docker exec -i evwrit-pg psql -U postgres -d evwrit < db/sql/sync-sequences.sql
do $$
declare r record; mx bigint; n int := 0;
begin
  for r in
    select s.relname seq, t.relname tbl, a.attname col
    from pg_class s
    join pg_depend d on d.objid = s.oid and d.deptype in ('a','i')
    join pg_class t on t.oid = d.refobjid
    join pg_attribute a on a.attrelid = t.oid and a.attnum = d.refobjsubid
    where s.relkind = 'S'
  loop
    execute format('select max(%I) from %I', r.col, r.tbl) into mx;
    if mx is not null then
      perform setval(r.seq::regclass, greatest(mx, (select last_value from pg_sequences where sequencename = r.seq)), true);
      n := n + 1;
    end if;
  end loop;
  raise notice 'synced % sequences', n;
end $$;
