// Pull request check. Reads the changed files (data only, never runs anything from the pull request) and applies the library rules.
// Environment: CHANGED_JSONL_FILE or CHANGED_JSONL (one JSON object per line: path, previous, status, as the GitHub files API reports them) or CHANGED_FILES (one path per line),
// PR_AUTHOR, PR_PERMISSION (the author's permission on this repository: admin, maintain, write, triage, read, none), LIBRARY_HEAD (folder with the pull request's files, default this folder).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isRegularFile, loadValidator, parsePath, readJson, readOptional, rulesOf, templateFiles } from './lib.mjs';

const MAX_FILES = 5;
const MAINTAINER = new Set(['admin', 'maintain', 'write']);
const lib = await loadValidator();
const { policy, categories } = rulesOf(lib, '.'); // the rules come from the base, never from the pull request
const head = process.env.LIBRARY_HEAD || '.';
const author = (process.env.PR_AUTHOR ?? '').toLowerCase();
const maintainer = MAINTAINER.has(process.env.PR_PERMISSION ?? '');
const jsonl = process.env.CHANGED_JSONL_FILE ? readFileSync(process.env.CHANGED_JSONL_FILE, 'utf8') : process.env.CHANGED_JSONL;
const changed = jsonl
  ? jsonl.split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l))
  : (process.env.CHANGED_FILES ?? '').split('\n').map((l) => l.trim()).filter(Boolean).map((path) => ({ path, status: 'unknown' }));
const problems = [];
const fail = (file, message) => problems.push({ file, message });

if (!maintainer && changed.length > MAX_FILES) fail('', `A pull request may change at most ${MAX_FILES} files (this one changes ${changed.length}).`);
const slugKey = (p) => {
  const parts = parsePath(p);
  return parts ? `${parts.owner.toLowerCase()}/${parts.slug}` : null;
};
const headFiles = templateFiles(head);
for (const { path: file, previous, status } of changed) {
  for (const name of [file, previous].filter(Boolean)) {
    const parts = parsePath(name);
    if (!parts) {
      if (!maintainer) fail(name, 'Only template files in <category>/<your GitHub name>/<id>.json may be changed here. The index and the other files are kept by the maintainers.');
    } else if (!maintainer && parts.owner.toLowerCase() !== author) fail(name, `This folder belongs to ${parts.owner}. You may only change files under ${parts.folder}/${process.env.PR_AUTHOR}/.`);
  }
  const parts = parsePath(file);
  if (!parts) continue;
  const full = join(head, file);
  if (status === 'removed' || (status === 'unknown' && !existsSync(full))) continue; // a deletion
  if (!existsSync(full) || !isRegularFile(full)) {
    fail(file, 'The file is missing or is not a plain file (a link, for example).');
    continue;
  }
  let bundle;
  try {
    bundle = readJson(full);
  } catch {
    fail(file, 'The file is not valid JSON.');
    continue;
  }
  const issues = lib.checkSubmission(bundle, policy, categories);
  for (const issue of issues) fail(file, `${issue.path} ${issue.message}`);
  if (issues.length > 0) continue; // the rest only means something for a valid template
  const expected = lib.submissionPath(bundle, parts.owner);
  if (expected !== file) fail(file, `The path should be ${expected} (the folder is the category and the file name is the template id).`);
  // One file per template and author: never in two categories, and never one id taking the file of another.
  const twin = headFiles.find((other) => other !== file && slugKey(other) === slugKey(file));
  if (twin) fail(file, `${twin} is the same template in another category. Delete one of them.`);
  const before = readOptional(join('.', file));
  if (before && before.definition && before.definition.id !== bundle.definition.id) fail(file, `This file already holds the template with the id ${before.definition.id}. A different id (${bundle.definition.id}) would replace it, choose an id with a different name.`);
}

const lines = problems.map((p) => `- ${p.file ? `\`${p.file.replace(/[\r\n]+/g, ' ')}\`: ` : ''}${p.message}`);
const report = problems.length === 0 ? `All ${changed.length} changed file(s) pass the library checks.\n` : `The library checks found problems:\n\n${lines.join('\n')}\n`;
writeFileSync('check-report.md', report);
for (const p of problems) console.log(`::error${p.file && !/[\r\n,:]/.test(p.file) ? ` file=${p.file}` : ''}::${p.message}`);
console.log(report);
process.exit(problems.length === 0 ? 0 : 1);
