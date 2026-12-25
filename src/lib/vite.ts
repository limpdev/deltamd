import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import { parseChangelog } from "./parse.js";

export interface ChangelogOptions {
  /** Looked up from the Vite root, then from the working directory. Default `CHANGELOG.md`. */
  file?: string;
  /** Include the Unreleased section. Default: only in dev. */
  unreleased?: boolean;
}

const moduleId = "virtual:changelog";
const resolvedId = `\0${moduleId}`;

/** Serves the parsed changelog as `import releases from 'virtual:changelog'`. */
export function changelog(options: ChangelogOptions = {}): Plugin {
  const file = options.file ?? "CHANGELOG.md";
  let path = "";
  let includeUnreleased = false;

  return {
    name: "deltamd",
    configResolved(config) {
      const candidates = [resolve(config.root, file), resolve(file)];
      path = (candidates.find((candidate) => existsSync(candidate)) ?? candidates[0]!).replaceAll("\\", "/");
      includeUnreleased = options.unreleased ?? config.command === "serve";
    },
    resolveId(id) {
      if (id === moduleId) return resolvedId;
    },
    load(id) {
      if (id !== resolvedId) return;
      if (!existsSync(path)) this.error(`No changelog at ${path}. Create it, or pass { file } to changelog().`);

      this.addWatchFile(path);
      const { releases, warnings } = parseChangelog(readFileSync(path, "utf8"));
      for (const { line, message } of warnings) this.warn(`${file}:${line} ${message}`);

      const included = includeUnreleased ? releases : releases.filter((release) => !release.unreleased);
      return { code: `export default ${JSON.stringify(included)};`, map: null };
    },
  };
}
