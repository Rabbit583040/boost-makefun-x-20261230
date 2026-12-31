// Boost X daily 20261230-2000 entry: validate POSTS.json for make.fun.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const botDirectory = process.env.MAKEFUN_BOT_DIR ?? "/bot";
const outputDirectory = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
const manifestLocation = join(botDirectory, "POSTS.json");

function fail(message: string): never {
  throw new Error(message);
}

let manifestText: string;
try {
  manifestText = readFileSync(manifestLocation, "utf8");
} catch {
  fail(`POSTS.json could not be read from ${manifestLocation}`);
}

let manifest: unknown;
try {
  manifest = JSON.parse(manifestText!);
} catch {
  fail("POSTS.json is not valid JSON");
}

if (typeof manifest !== "object" || manifest === null || Array.isArray(manifest)) {
  fail("POSTS.json must be a JSON object");
}

const record = manifest as Record<string, unknown>;
const unexpected = Object.keys(record).filter((key) => key !== "posts");
if (unexpected.length > 0) {
  fail(`POSTS.json may only contain "posts"; found: ${unexpected.join(", ")}`);
}

const posts = record.posts;
if (!Array.isArray(posts)) {
  fail('POSTS.json must contain a "posts" array');
}
if (posts.length < 1 || posts.length > 4) {
  fail(`POSTS.json must contain 1 to 4 posts, found ${posts.length}`);
}

const pattern = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/([0-9]+)$/;
const seen = new Set<string>();
const seenIds = new Set<string>();
let account: string | null = null;
const validated: string[] = [];

for (const post of posts) {
  if (typeof post !== "string") {
    fail('Every entry in "posts" must be a string URL');
  }
  if (post !== post.trim()) {
    fail("Post URLs must not have surrounding whitespace");
  }
  const match = pattern.exec(post);
  if (!match) {
    fail(`Not a canonical X status URL: ${post}`);
  }
  if (match[2].startsWith("0")) {
    fail(`Post status id must not have a leading zero: ${post}`);
  }
  const canonical = `https://x.com/${match[1]}/status/${match[2]}`;
  if (canonical !== post) {
    fail(`Post URL is not canonical: ${post}`);
  }
  const handle = match[1].toLowerCase();
  if (handle === "makefunai") {
    fail("Boost posts must come from an account other than @makefunai");
  }
  if (account === null) {
    account = handle;
  } else if (account !== handle) {
    fail(`All posts must be from one account; found @${account} and @${match[1]}`);
  }
  if (seen.has(post)) {
    fail(`Duplicate post URL: ${post}`);
  }
  if (seenIds.has(match[2])) {
    fail(`Duplicate post status id: ${match[2]}`);
  }
  seen.add(post);
  seenIds.add(match[2]);
  validated.push(post);
}

mkdirSync(outputDirectory, { recursive: true });
writeFileSync(join(outputDirectory, "POSTS.json"), JSON.stringify({ posts: validated }, null, 2) + "\n", "utf8");
console.log(`Validated ${validated.length} post(s) from @${account}; manifest staged`);
