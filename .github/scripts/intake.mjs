// Issue intake. The issue body is data from a stranger: it is only parsed as JSON here, never run, and never put into a shell command.
// Environment: ISSUE_BODY, ISSUE_AUTHOR, SUBMISSIONS_TODAY (how many submissions the author sent in the last day, this one included).
// Writes the template file when it passes, and intake-result.json for the workflow.
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { loadValidator, readOptional, rulesOf } from './lib.mjs';

const root = process.env.LIBRARY_ROOT || '.';
const lib = await loadValidator();
const { policy, categories } = rulesOf(lib, root);
const author = process.env.ISSUE_AUTHOR ?? '';
const result = { ok: false, path: null, issues: [], updated: false, moved: [], autoPublish: policy.autoPublish };
const refuse = (message, path = '') => {
  result.issues.push({ path, message });
};

/** The text under a "### <heading>" of an issue form body, or null. */
function section(body, heading) {
  const m = new RegExp(`^### ${heading}[ \\t]*\\n([\\s\\S]*?)(?=^### |(?![\\s\\S]))`, 'm').exec(body ?? '');
  return m ? m[1].trim() : null;
}
/** The pasted template without its code fence, or null when the box is empty. */
function templateText(body) {
  const raw = section(body, 'Template');
  if (raw === null) return null;
  const text = raw.replace(/^```(?:json)?\s*\n?/, '').replace(/\n?```\s*$/, '').trim();
  return text === '' || text === '_No response_' ? null : text;
}

const today = Number(process.env.SUBMISSIONS_TODAY ?? '1');
const text = templateText(process.env.ISSUE_BODY);
if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(author)) refuse('Your GitHub name cannot be used as a folder name.');
else if (today > policy.limits.maxPerDay) refuse(`You have sent ${today} submissions today and the limit is ${policy.limits.maxPerDay} a day. Try again tomorrow.`);
else if (!/^- \[[xX]\]/m.test(section(process.env.ISSUE_BODY, 'License') ?? '')) refuse('Tick the License box: it says you may share the template and that others may use it under its license.');
else if (text === null) refuse('The Template box is empty. Paste the text you copied from the builder.');
else {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    refuse('The Template box does not hold valid JSON. Paste the whole text again, from the first { to the last }.');
  }
  if (parsed !== undefined) {
    const bundle = { definition: parsed?.definition, locales: parsed?.locales }; // nothing else in the pasted text is kept
    for (const issue of lib.checkSubmission(bundle, policy, categories)) refuse(issue.message, issue.path);
    if (result.issues.length === 0) {
      const path = lib.submissionPath(bundle, author); // the folder is the author's own login: only they can update it
      const [folder, , name] = path.split('/');
      const before = readOptional(join(root, path));
      if (before?.definition && before.definition.id !== bundle.definition.id) refuse(`The file ${path} already holds your template with the id ${before.definition.id}. A different id (${bundle.definition.id}) would replace it, choose an id with a different name.`);
      else {
        // a changed category moves the template: remove the same template from the author's other category folders
        for (const other of readdirSync(root, { withFileTypes: true })) {
          const old = `${other.name}/${author}/${name}`;
          if (other.isDirectory() && other.name !== folder && !other.name.startsWith('.') && existsSync(join(root, old))) {
            rmSync(join(root, old));
            result.moved.push(old);
          }
        }
        result.path = path;
        result.updated = before !== null || result.moved.length > 0;
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), `${JSON.stringify(bundle, null, 2)}\n`);
        result.ok = true;
      }
    }
  }
}
writeFileSync('intake-result.json', JSON.stringify(result));
console.log(JSON.stringify(result));
