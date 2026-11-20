-- Read-only data-quality report for EVWRIT vocabulary (lookup) tables: tables with exactly (id, name).
-- Reports: literal 'null'/'NULL', empty/whitespace-only names, leading/trailing whitespace,
-- case/whitespace-insensitive duplicates. No writes.
--   docker exec -i evwrit-pg psql -U postgres -d evwrit -At < tools/sql/vocab-quality.sql
do $$
declare r record; q record; n int := 0;
begin
  -- only pure vocabularies: exactly two columns (<table>_id, name)
  for r in select c.table_name from information_schema.columns c
           where c.table_schema = 'public' and c.column_name = 'name'
             and (select count(*) from information_schema.columns x where x.table_schema = 'public' and x.table_name = c.table_name) = 2
           order by c.table_name loop
    for q in execute format($f$
      select 'null-literal' as issue, name from %1$I where lower(trim(name)) in ('null','none','n/a')
      union all select 'empty', coalesce(name,'<NULL>') from %1$I where name is null or trim(name) = ''
      union all select 'untrimmed', '"' || name || '"' from %1$I where name <> trim(name)
      union all select 'duplicate', string_agg(name, ' | ') from %1$I group by lower(regexp_replace(trim(name), '\s+', ' ', 'g')) having count(*) > 1
    $f$, r.table_name) loop
      raise notice '%	%	%', r.table_name, q.issue, q.name;
      n := n + 1;
    end loop;
  end loop;
  raise notice 'TOTAL	%	issues', n;
end $$;
