// Rebuilds index.json from the template files. Broken files are skipped with a warning, so one bad file never empties the index.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadValidator, parsePath, readJson, rulesOf, templateFiles } from './lib.mjs';

const root = process.env.LIBRARY_ROOT || '.';
const lib = await loadValidator();
const { policy, categories } = rulesOf(lib, root);
const templates = [];
for (const path of templateFiles(root)) {
  const parts = parsePath(path);
  try {
    const bundle = readJson(join(root, path));
    const issues = parts ? lib.checkSubmission(bundle, policy, categories) : [{ path: '', message: 'wrong place' }];
    if (issues.length > 0) throw new Error(`${issues[0].path} ${issues[0].message}`.trim());
    templates.push(lib.indexEntryOf(bundle, path, parts.owner));
  } catch (error) {
    console.log(`::warning file=${path}::left out of the index: ${error.message}`);
  }
}
const index = lib.libraryIndexSchema.parse({ schema: 1, templates: templates.slice(0, 5000) });
writeFileSync(join(root, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
console.log(`index.json lists ${index.templates.length} template(s)`);
