-- Read-only export for tools/anchor-report.ts
select json_build_object(
  'texts', (select json_object_agg(text_id, text) from text),
  'sels', (select json_agg(json_build_object('id', text_selection_id, 'textId', text_id, 'sel', text, 's', selection_start,
           'e', selection_end, 'ls', line_number_start, 'le', line_number_end)) from text_selection));
