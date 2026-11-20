// One-off: derive tools/sidebar-map.json from the current resource.json sidebar groups.
// Afterwards edit sidebar-map.json by hand; `crouton-codemod.mjs --sidebar` applies it.
import fs from 'node:fs';
import path from 'node:path';
const dir = 'apps/backend/src/app/resources';
const concept = {
  text: ['texts', 1, 'Texts'], annotatedText: ['texts', 2, 'Annotation workbench'], level: ['texts', 3, 'Levels'],
  ancientPerson: ['people', 1, 'Ancient persons'], attestation: ['people', 2, 'Attestations'],
  location: ['places', 1, 'Locations'], region: ['places', 2, 'Regions'],
  archive: ['archives', 1, 'Archives'], project: ['archives', 2, 'Projects'], collaborator: ['archives', 3, 'Collaborators'],
  typographyAnnotation: ['annotations', 1, 'Typography'], orthographyAnnotation: ['annotations', 2, 'Orthography'],
  morphoSyntacticalAnnotation: ['annotations', 3, 'Syntax'], lexisAnnotation: ['annotations', 4, 'Lexis'],
  morphologyAnnotation: ['annotations', 5, 'Morphology'], languageAnnotation: ['annotations', 6, 'Language'],
  handshiftAnnotation: ['annotations', 7, 'Handwriting (handshifts)'],
  genericTextStructure: ['textStructure', 1, 'Generic structure'], genericTextStructureAnnotation: ['textStructure', 2, 'Generic structure annotations'],
  layoutTextStructure: ['textStructure', 3, 'Layout structure'], layoutTextStructureAnnotation: ['textStructure', 4, 'Layout structure annotations'],
};
const fromOld = {
  texts: 'vocabText', description: 'vocabText', places: 'vocabText', customized: 'records',
  people: 'vocabPeople', levels: 'vocabPeople',
  annotations: 'records', links: 'links', textStructure: 'vocabAnnotation',
};
const records = new Set(['textSelection', 'textFlags', 'textTranslation', 'image', 'url', 'annotationOverride']);
const out = {};
for (const name of fs.readdirSync(dir).sort()) {
  const f = path.join(dir, name, 'resource.json');
  if (!fs.existsSync(f)) continue;
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (concept[j.name]) { const [group, position, label] = concept[j.name]; out[j.name] = { group, position, label }; continue; }
  const old = j.sidebar?.group ?? '';
  let group = records.has(j.name) ? 'records' : /^(text|level|attestation|location)[A-Z]/.test(j.name) && old === 'links' ? 'links' : fromOld[old] ?? (old.startsWith('vocab') ? 'vocabAnnotation' : 'records');
  out[j.name] = { group, label: j.sidebar?.label ?? j.title };
}
fs.writeFileSync('tools/sidebar-map.json', JSON.stringify(out, null, 2) + '\n');
console.log(Object.entries(Object.groupBy(Object.values(out), (v) => v.group)).map(([g, v]) => `${g}: ${v.length}`).join('\n'));
