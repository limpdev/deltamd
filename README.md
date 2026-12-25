# `deltamd`

Write `CHANGELOG.md`. Get typed release data and a "what's new" view inside your Svelte app.

Parsing happens at build time, so the app only ships JSON and the component.

## Setup

```sh
npm i -D github:<you>/deltamd   # or `deltamd` once published
```

```ts
// vite.config.ts
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { changelog } from 'deltamd/vite';

export default { plugins: [svelte(), changelog()] };
```

```svelte
<script lang="ts">
	import releases from 'virtual:changelog';
	import { Changelog } from 'deltamd';
</script>

<Changelog {releases} />
```

Saving the changelog hot reloads the view. The Unreleased section shows in dev and is left out of builds.

How to write the file: [FORMAT.md](./FORMAT.md).

## Plugin Options

| Option | Default | |
| --- | --- | --- |
| `file` | `CHANGELOG.md` | Looked up from the Vite root, then the working directory |
| `unreleased` | dev only | Include the Unreleased section |

If you import `virtual:changelog` without importing `deltamd` anywhere, add `/// <reference types="deltamd/client" />` to a `.d.ts` file to get its types.

## Component Props

| Prop | Default | |
| --- | --- | --- |
| `releases` | required | |
| `expanded` | `1` | How many releases start open |
| `filters` | `true` | Show the kind filter |
| `labels` | | Rename kinds, e.g. `{ added: 'New' }` |
| `locale` | `en-US` | Date format |
| `class` | | Added to the root |

Font and colors come from the surrounding page. To theme it, set any of these on a parent:

`--changelog-muted`, `--changelog-border`, `--changelog-hover`, `--changelog-link`, `--changelog-radius`, `--changelog-speed`, and one per kind such as `--changelog-added`.

## Data

```ts
interface Release {
	id: string;
	version?: string;
	date?: string; // YYYY-MM-DD
	title?: string;
	summary?: { text: string; html: string };
	unreleased?: true;
	changes: {
		kind: 'added' | 'changed' | 'deprecated' | 'removed' | 'fixed' | 'security';
		text: string;
		html: string; // escaped, safe for {@html}
		area?: string;
		breaking?: true;
		notes?: { text: string; html: string }[];
	}[];
}
```

## Baby UI

```svelte
<script lang="ts">
	import releases from 'virtual:changelog';
	import { toFeedEntries } from 'deltamd';

	const entries = toFeedEntries(releases);
</script>

<ChangelogFeed {entries}>...</ChangelogFeed>
```

Its entries hold a single kind, so each release becomes up to three entries: new (added), improved (changed, deprecated, removed) and fixed (fixed, security). Undated releases are left out because `date` is required there.

## Without Vite

```sh
npx deltamd > releases.json   # JSON for any other build
npx deltamd check             # exits 1 on problems, for CI
```

Or call it directly: `import { parseChangelog } from 'deltamd/parse'`.

## Development

```sh
npm install
npm run dev     # demo
npm test
npm run check
npm run build
```
