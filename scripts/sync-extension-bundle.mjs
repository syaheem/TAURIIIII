#!/usr/bin/env node
/**
 * Synchronizes root extension files (index.js, manifest.json, style.css, README.md)
 * into src/data/extensionBundle.ts and verifies zero drift in --check mode.
 *
 * Usage:
 *   node scripts/sync-extension-bundle.mjs           # Regenerate src/data/extensionBundle.ts
 *   node scripts/sync-extension-bundle.mjs --check   # Verify zero drift (exit 0 if synced, 1 if drifted)
 *   node scripts/sync-extension-bundle.mjs --base <ref> --prev <version>
 */

import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const EXTENSION_FILE_NAMES = ['index.js', 'manifest.json', 'style.css', 'README.md'];
const PATCH_ORDER = ['README.md', 'index.js', 'manifest.json', 'style.css'];
const BUNDLE_REL_PATH = 'src/data/extensionBundle.ts';
const DEFAULT_BASE_COMMIT = 'b629456';
const DEFAULT_PREVIOUS_VERSION = '3.16.0';
const REPO_SLUG = 'syaheem/comfy-ref-picker';
const REPO_URL = 'https://github.com/syaheem/comfy-ref-picker';

function normalizeLf(text) {
  return String(text ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
}

function parseArgs(argv) {
  const opts = {
    check: false,
    dryRun: false,
    help: false,
    baseRef: null,
    previousVersion: DEFAULT_PREVIOUS_VERSION,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') {
      opts.check = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--base') {
      if (i + 1 >= argv.length) throw new Error('--base requires a git ref argument');
      opts.baseRef = argv[++i];
    } else if (arg.startsWith('--base=')) {
      opts.baseRef = arg.slice('--base='.length);
    } else if (arg === '--prev') {
      if (i + 1 >= argv.length) throw new Error('--prev requires a version string');
      opts.previousVersion = argv[++i];
    } else if (arg.startsWith('--prev=')) {
      opts.previousVersion = arg.slice('--prev='.length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return opts;
}

function runGit(args, { allowFail = false, asBuffer = false } = {}) {
  try {
    return execFileSync('git', args, {
      cwd: ROOT_DIR,
      encoding: asBuffer ? null : 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (err) {
    if (allowFail) return null;
    const stderr = err?.stderr ? err.stderr.toString('utf8').trim() : '';
    throw new Error(`git ${args.join(' ')} failed: ${stderr || err.message}`);
  }
}

function gitRefExists(ref) {
  if (!ref) return false;
  const res = runGit(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`], { allowFail: true });
  return Boolean(res && String(res).trim());
}

function resolveBaseRef(explicitBase) {
  if (explicitBase !== null) {
    if (!explicitBase) return null;
    if (!gitRefExists(explicitBase)) {
      throw new Error(`Specified --base ref "${explicitBase}" does not resolve to a valid git commit`);
    }
    return explicitBase;
  }
  if (gitRefExists(DEFAULT_BASE_COMMIT)) return DEFAULT_BASE_COMMIT;
  if (gitRefExists('HEAD~1')) return 'HEAD~1';
  return null;
}

function readRootFileNormalized(relPath) {
  const fullPath = path.join(ROOT_DIR, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required root file: ${relPath}`);
  }
  const raw = fs.readFileSync(fullPath, 'utf8');
  return normalizeLf(raw);
}

function readGitFileNormalized(baseRef, relPath) {
  if (!baseRef) return null;
  const buf = runGit(['show', `${baseRef}:${relPath}`], { allowFail: true, asBuffer: true });
  if (!buf) return null;
  return normalizeLf(buf.toString('utf8'));
}

function buildNewFileUnifiedDiff(relPath, content) {
  const lines = content.length === 0 ? [] : content.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  if (lines.length === 0) return '';
  const header = [
    `diff --git a/${relPath} b/${relPath}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${relPath}`,
    `@@ -0,0 +1,${lines.length} @@`,
  ];
  const body = lines.map((line) => `+${line}`);
  return `${[...header, ...body].join('\n')}\n`;
}

function countDiffStats(diffText) {
  let added = 0;
  let removed = 0;
  if (!diffText) return { added, removed };
  let inHunk = false;
  for (const line of normalizeLf(diffText).split('\n')) {
    if (line.startsWith('@@ ')) {
      inHunk = true;
      continue;
    }
    if (line.startsWith('diff --git ')) {
      inHunk = false;
      continue;
    }
    if (!inHunk) continue;
    if (line.startsWith('+') && !line.startsWith('+++')) {
      added += 1;
    } else if (line.startsWith('-') && !line.startsWith('---')) {
      removed += 1;
    }
  }
  return { added, removed };
}

function computeFileDiff(baseRef, relPath, currentContent) {
  const origContent = readGitFileNormalized(baseRef, relPath);
  if (origContent === null) {
    const diff = buildNewFileUnifiedDiff(relPath, currentContent);
    const { added, removed } = countDiffStats(diff);
    return { origBytes: 0, added, removed, diff };
  }

  const origBytes = Buffer.byteLength(origContent, 'utf8');
  if (origContent === currentContent) {
    return { origBytes, added: 0, removed: 0, diff: '' };
  }

  const rawDiff = runGit(
    ['diff', '--no-color', '--unified=3', baseRef, '--', relPath],
    { allowFail: true },
  );
  const diff = rawDiff ? normalizeLf(rawDiff) : '';
  const { added, removed } = countDiffStats(diff);
  return { origBytes, added, removed, diff };
}

function loadExtensionBundleModule() {
  const bundlePath = path.join(ROOT_DIR, BUNDLE_REL_PATH);
  if (!fs.existsSync(bundlePath)) {
    throw new Error(`Missing bundle file: ${BUNDLE_REL_PATH}`);
  }
  const source = normalizeLf(fs.readFileSync(bundlePath, 'utf8'));
  const stripped = source
    .replace(/^export\s+interface\s+\w+\s*\{[\s\S]*?\n\}\n?/gm, '')
    .replace(/^export\s+type\s+\w+\s*=[^;]+;\n?/gm, '')
    .replace(/^export\s+const\s+(\w+)(?:\s*:\s*[^=\n]+)?\s*=/gm, 'exports.$1 =');

  const sandbox = { exports: {} };
  vm.runInNewContext(stripped, sandbox, { filename: BUNDLE_REL_PATH });
  return sandbox.exports;
}

function findFirstLineDiff(expected, actual) {
  const aLines = expected.split('\n');
  const bLines = actual.split('\n');
  const max = Math.max(aLines.length, bLines.length);
  for (let i = 0; i < max; i += 1) {
    if (aLines[i] !== bLines[i]) {
      return {
        line: i + 1,
        expectedPreview: (aLines[i] ?? '<EOF>').slice(0, 120),
        actualPreview: (bLines[i] ?? '<EOF>').slice(0, 120),
      };
    }
  }
  return null;
}

function runCheck() {
  const manifestContent = readRootFileNormalized('manifest.json');
  let manifestJson;
  try {
    manifestJson = JSON.parse(manifestContent);
  } catch (err) {
    throw new Error(`Failed to parse root manifest.json: ${err.message}`);
  }
  const manifestVersion = String(manifestJson?.version || '').trim();
  if (!manifestVersion) {
    throw new Error('Root manifest.json is missing a valid "version" field');
  }

  const bundle = loadExtensionBundleModule();
  const mismatches = [];

  if (String(bundle.TARGET_VERSION || '') !== manifestVersion) {
    mismatches.push(
      `TARGET_VERSION mismatch: bundle has "${bundle.TARGET_VERSION}", manifest.json has "${manifestVersion}"`,
    );
  }

  if (!Array.isArray(bundle.EXTENSION_FILES)) {
    mismatches.push('EXTENSION_FILES export is missing or not an array');
  } else {
    const byName = new Map(bundle.EXTENSION_FILES.map((entry) => [entry?.name, entry]));

    for (const fileName of EXTENSION_FILE_NAMES) {
      const diskContent = readRootFileNormalized(fileName);
      const diskBytes = Buffer.byteLength(diskContent, 'utf8');
      const entry = byName.get(fileName);

      if (!entry) {
        mismatches.push(`${fileName}: missing from EXTENSION_FILES in ${BUNDLE_REL_PATH}`);
        continue;
      }

      const bundleContent = normalizeLf(entry.content);
      const contentMatch =
        Buffer.compare(Buffer.from(bundleContent, 'utf8'), Buffer.from(diskContent, 'utf8')) === 0;
      if (!contentMatch) {
        const diffLoc = findFirstLineDiff(diskContent, bundleContent);
        const locNote = diffLoc
          ? ` (first difference at line ${diffLoc.line}: disk=${JSON.stringify(diffLoc.expectedPreview)} vs bundle=${JSON.stringify(diffLoc.actualPreview)})`
          : '';
        mismatches.push(
          `${fileName}: content drift (disk=${diskBytes} bytes, bundle=${Buffer.byteLength(bundleContent, 'utf8')} bytes)${locNote}`,
        );
      }

      if (entry.nextBytes !== diskBytes) {
        mismatches.push(
          `${fileName}: nextBytes mismatch (bundle=${entry.nextBytes}, actual=${diskBytes})`,
        );
      }
    }

    for (const entry of bundle.EXTENSION_FILES) {
      if (!EXTENSION_FILE_NAMES.includes(entry?.name)) {
        mismatches.push(`Unexpected extra entry in EXTENSION_FILES: ${entry?.name}`);
      }
    }
  }

  if (mismatches.length > 0) {
    console.error(`[check-bundle] Drift detected against ${BUNDLE_REL_PATH}:`);
    for (const item of mismatches) {
      console.error(`  - ${item}`);
    }
    console.error('Run `node scripts/sync-extension-bundle.mjs` to regenerate src/data/extensionBundle.ts.');
    return 1;
  }

  console.log(
    `[check-bundle] OK: ${BUNDLE_REL_PATH} matches root files (${EXTENSION_FILE_NAMES.join(', ')}) at v${manifestVersion}.`,
  );
  return 0;
}

function generateBundle(opts) {
  const manifestContent = readRootFileNormalized('manifest.json');
  const manifestJson = JSON.parse(manifestContent);
  const targetVersion = String(manifestJson?.version || '').trim();
  if (!targetVersion) {
    throw new Error('Root manifest.json is missing a valid "version" field');
  }

  const baseRef = resolveBaseRef(opts.baseRef);
  const fileEntries = [];
  const diffByName = new Map();

  for (const fileName of EXTENSION_FILE_NAMES) {
    const content = readRootFileNormalized(fileName);
    const nextBytes = Buffer.byteLength(content, 'utf8');
    const { origBytes, added, removed, diff } = computeFileDiff(baseRef, fileName, content);
    const entry = {
      name: fileName,
      content,
      origBytes,
      nextBytes,
      added,
      removed,
      diff,
    };
    fileEntries.push(entry);
    diffByName.set(fileName, diff);
  }

  const fullPatchParts = [];
  for (const fileName of PATCH_ORDER) {
    const d = diffByName.get(fileName);
    if (d) {
      fullPatchParts.push(d.endsWith('\n') ? d : `${d}\n`);
    }
  }
  const fullGitPatch = fullPatchParts.join('');

  const output = [
    'export interface ExtensionFileBundle {',
    '  name: string;',
    '  content: string;',
    '  origBytes: number;',
    '  nextBytes: number;',
    '  added: number;',
    '  removed: number;',
    '  diff: string;',
    '}',
    '',
    'export type ExtensionFilePatch = ExtensionFileBundle;',
    '',
    `export const REPO_SLUG = ${JSON.stringify(REPO_SLUG)};`,
    `export const REPO_URL = ${JSON.stringify(REPO_URL)};`,
    `export const TARGET_VERSION = ${JSON.stringify(targetVersion)};`,
    `export const PREVIOUS_VERSION = ${JSON.stringify(opts.previousVersion)};`,
    '',
    `export const FULL_GIT_PATCH: string = ${JSON.stringify(fullGitPatch)};`,
    '',
    `export const EXTENSION_FILES: ExtensionFileBundle[] = ${JSON.stringify(fileEntries, null, 2)};`,
    '',
  ].join('\n');

  if (!opts.dryRun) {
    const outPath = path.join(ROOT_DIR, BUNDLE_REL_PATH);
    fs.writeFileSync(outPath, output, 'utf8');
  }

  const summary = fileEntries
    .map((f) => `${f.name} (${f.nextBytes}B, +${f.added}/-${f.removed})`)
    .join(', ');
  console.log(
    `[sync-bundle] ${opts.dryRun ? 'Dry run' : 'Generated'} ${BUNDLE_REL_PATH} for v${targetVersion} (prev v${opts.previousVersion}, base=${baseRef || 'none'}): ${summary}`,
  );
  return 0;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(
      'Usage: node scripts/sync-extension-bundle.mjs [--check] [--base <ref>] [--prev <version>] [--dry-run]',
    );
    return 0;
  }
  if (opts.check) {
    return runCheck();
  }
  return generateBundle(opts);
}

try {
  process.exitCode = main();
} catch (err) {
  console.error(`[sync-extension-bundle] Error: ${err?.message || err}`);
  process.exitCode = 1;
}
