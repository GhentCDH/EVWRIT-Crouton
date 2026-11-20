// Read-only: classify every text_selection with the anchor locator.
//   docker exec evwrit-pg psql -U postgres -d evwrit -At -f - < tools/sql/anchor-export.sql > /tmp/anchors.json
//   npx tsx tools/anchor-report.ts /tmp/anchors.json
import fs from 'node:fs';
import { locate } from '../apps/backend/src/app/shared/anchor';

type Row = { id: number; textId: number; text: string; sel: string | null; s: number | null; e: number | null; ls: number | null; le: number | null };
const { texts, sels } = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) as { texts: Record<string, string>; sels: Row[] };
const counts: Record<string, number> = {};
const perText: Record<string, Record<string, number>> = {};
const examples: Record<string, number[]> = {};
for (const r of sels) {
  const res = locate(texts[r.textId] ?? '', { text: r.sel, selectionStart: r.s, selectionEnd: r.e, lineNumberStart: r.ls, lineNumberEnd: r.le });
  counts[res.status] = (counts[res.status] ?? 0) + 1;
  (perText[r.textId] ??= {})[res.status] = (perText[r.textId][res.status] ?? 0) + 1;
  if ((examples[res.status] ??= []).length < 5) examples[res.status].push(r.id);
}
console.log(JSON.stringify({ total: sels.length, counts, examples }, null, 1));
console.log('per text (non-exact only):');
for (const [t, c] of Object.entries(perText)) if (Object.keys(c).some((k) => k !== 'exact')) console.log(' ', t, JSON.stringify(c));
