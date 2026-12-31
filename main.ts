// Boost X daily 20261230-2000: check the quote-post manifest for make.fun.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const sourceDir = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const targetDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const manifestPath = join(sourceDir, "POSTS.json");

function reject(reason: string): never {
  throw new Error(`POSTS.json rejected: ${reason}`);
}

let rawManifest: string;
try {
  rawManifest = readFileSync(manifestPath, "utf8");
} catch {
  reject(`cannot read ${manifestPath}`);
}

let parsed: unknown;
try {
  parsed = JSON.parse(rawManifest!);
} catch {
  reject("manifest is not valid JSON");
}

if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
  reject("top level must be an object");
}

const fields = Object.keys(parsed as Record<string, unknown>);
const stray = fields.filter((field) => field !== "posts");
if (stray.length !== 0) {
  reject(`only the posts field is allowed, found ${stray.join(", ")}`);
}

const entries = (parsed as Record<string, unknown>).posts;
if (!Array.isArray(entries)) {
  reject("posts must be an array");
}
if (entries.length < 1 || entries.length > 4) {
  reject(`expected between 1 and 4 posts, got ${entries.length}`);
}

const statusPattern = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([1-9][0-9]*)$/;
const checkedUrls: string[] = [];
const checkedIds = new Set<string>();
const checkedExact = new Set<string>();
let owner: string | undefined;

for (const entry of entries) {
  if (typeof entry !== "string" || entry !== entry.trim()) {
    reject("every post must be a trimmed string URL");
  }
  const found = statusPattern.exec(entry);
  if (found === null) {
    reject(`not a canonical X status URL: ${entry}`);
  }
  const [, handle, statusId] = found;
  const lowered = handle.toLowerCase();
  if (lowered === "makefunai") {
    reject("posts must not come from @makefunai itself");
  }
  if (owner === undefined) {
    owner = lowered;
  } else if (owner !== lowered) {
    reject(`posts span two accounts: @${owner} and @${handle}`);
  }
  if (checkedIds.has(statusId) || checkedExact.has(entry)) {
    reject(`status id ${statusId} appears twice`);
  }
  checkedIds.add(statusId);
  checkedExact.add(entry);
  checkedUrls.push(entry);
}

mkdirSync(targetDir, { recursive: true });
const staged = JSON.stringify({ posts: checkedUrls }, null, 2) + "\n";
writeFileSync(join(targetDir, "POSTS.json"), staged, "utf8");
console.log(`ok: ${checkedUrls.length} post(s) by @${owner} staged for grading`);
