// COIN CATCH — "The agent builds a game from one prompt" (make.fun, $100).
//
// The entry is an X post carrying the video: one prompt, an agent building a
// tiny browser game, the finished game running. This program is the entry's
// grader entrypoint: it copies POST.json — the post's address on X — from the
// repository to the output directory. That is all it has to do; the house
// reads the post itself and scores its views and interactions.
//
// Node 22, standard library only, no network, deterministic: the same
// repository always produces the same bytes in /output.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoDir = process.env.MAKEFUN_BOT_DIR
  ? process.env.MAKEFUN_BOT_DIR
  : dirname(fileURLToPath(import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR
  ? process.env.MAKEFUN_OUTPUT_DIR
  : join(repoDir, 'out');

// Fail fast on a malformed POST.json instead of copying a bad file: the
// house refuses an entry whose POST.json does not read, so a bad file must
// never reach /output silently.
const postPath = join(repoDir, 'POST.json');
const post = JSON.parse(readFileSync(postPath, 'utf8'));
if (typeof post !== 'object' || post === null || typeof post.url !== 'string') {
  throw new Error('POST.json must be an object with a string "url"');
}

mkdirSync(outDir, { recursive: true });
copyFileSync(postPath, join(outDir, 'POST.json'));
console.log('POST.json copied to ' + join(outDir, 'POST.json'));
