// Shared helpers of the library scripts. Plain Node 20, no packages.
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/**
 * The checks come from the Evalo site that serves this library: <EVALO_SITE_URL>/v1/validate.mjs.
 * EVALO_VALIDATOR names a local copy instead (tests, or a site that is offline).
 * EVALO_VALIDATOR_SHA256 (optional) pins the file: a different file is refused.
 */
export async function loadValidator() {
  let file = process.env.EVALO_VALIDATOR;
  if (!file) {
    const site = (process.env.EVALO_SITE_URL ?? '').replace(/\/$/, '');
    if (!/^https:\/\//.test(site)) throw new Error('Set the repository variable EVALO_SITE_URL to the https address of the Evalo site, for example https://evalo.example.com');
    const response = await fetch(`${site}/v1/validate.mjs`);
    if (!response.ok) throw new Error(`Could not download ${site}/v1/validate.mjs (HTTP ${response.status})`);
    const bytes = Buffer.from(await response.arrayBuffer());
    const pin = process.env.EVALO_VALIDATOR_SHA256;
    if (pin && createHash('sha256').update(bytes).digest('hex') !== pin.toLowerCase()) throw new Error('The downloaded validate.mjs does not match EVALO_VALIDATOR_SHA256');
    file = join(mkdtempSync(join(tmpdir(), 'evalo-')), 'validate.mjs');
    writeFileSync(file, bytes);
  }
  return import(pathToFileURL(file).href);
}

export const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
export const readOptional = (path) => {
  try {
    return readJson(path);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
};

/** The policy and the categories of the library at `root` (defaults when a file is absent). */
export function rulesOf(lib, root) {
  const policy = readOptional(join(root, 'policy.json'));
  const categories = readOptional(join(root, 'categories.json'));
  return { policy: lib.parseLibraryPolicy(policy ?? { schema: 1 }), categories: categories === null ? null : lib.parseCategories(categories) };
}

/** Every template file as `<folder>/<owner>/<name>.json`, relative to root, sorted. */
export function templateFiles(root) {
  const out = [];
  const dirs = (dir) => readdirSync(dir).filter((n) => !n.startsWith('.') && n !== 'node_modules' && statSync(join(dir, n)).isDirectory());
  for (const folder of dirs(root)) for (const owner of dirs(join(root, folder))) for (const name of readdirSync(join(root, folder, owner))) if (name.endsWith('.json')) out.push(`${folder}/${owner}/${name}`);
  return out.sort();
}

/** `<folder>/<owner>/<name>.json` → its parts, or null when the path has another shape. */
export const parsePath = (path) => {
  const m = /^([a-z0-9][a-z0-9-]{0,59})\/([A-Za-z0-9_-]{1,39})\/([a-z0-9][a-z0-9_-]{0,79})\.json$/.exec(path);
  return m ? { folder: m[1], owner: m[2], slug: m[3] } : null;
};

/** True when `path` is a plain file (not a link, not a folder). */
export const isRegularFile = (path) => {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
};
