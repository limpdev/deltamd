#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseChangelog } from "./parse.js";

const usage = `deltamd [file]         print releases as JSON
deltamd check [file]   report format problems, exit 1 if there are any

file defaults to CHANGELOG.md`;

const args = process.argv.slice(2);
if (args.includes("-h") || args.includes("--help")) {
  console.log(usage);
  process.exit(0);
}

const isCheck = args[0] === "check";
const file = args[isCheck ? 1 : 0] ?? "CHANGELOG.md";

let markdown = "";
try {
  markdown = readFileSync(file, "utf8");
} catch {
  console.error(`deltamd: cannot read ${file}`);
  process.exit(2);
}

const { releases, warnings } = parseChangelog(markdown);
for (const { line, message } of warnings) console.error(`${file}:${line} ${message}`);

if (!isCheck) {
  console.log(JSON.stringify(releases, null, 2));
} else if (warnings.length) {
  process.exitCode = 1;
} else {
  console.log(`${file}: ${releases.length} releases, no problems`);
}
