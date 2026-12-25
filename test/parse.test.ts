import { describe, expect, it } from 'vitest';
import { toFeedEntries } from '../src/lib/feed.js';
import { parseChangelog } from '../src/lib/parse.js';

const parse = (markdown: string) => parseChangelog(markdown);
const only = (markdown: string) => parse(`## 1.0.0 - 2026-01-01\n\n${markdown}`).releases[0]!;

describe('standard format', () => {
	const { releases, warnings } = parse(`# Changelog

Some preamble.

## [Unreleased]

### Added
- Pending thing

## [1.2.0] - 2026-02-03 - Faster search

Search is **much** faster.

### Added
- **Search:** fuzzy \`matching\`
  - Works offline
- Plain addition

### Fixed
- Crash on empty query

## [1.1.0] - 2026-01-31

### Security
- Bump dependency

[1.2.0]: https://example.com/compare/1.1.0...1.2.0
`);

	it('has no warnings', () => expect(warnings).toEqual([]));

	it('reads releases', () => {
		expect(releases.map(({ id, version, date, title, unreleased }) => ({ id, version, date, title, unreleased }))).toEqual([
			{ id: 'unreleased', version: undefined, date: undefined, title: undefined, unreleased: true },
			{ id: '1.2.0', version: '1.2.0', date: '2026-02-03', title: 'Faster search', unreleased: undefined },
			{ id: '1.1.0', version: '1.1.0', date: '2026-01-31', title: undefined, unreleased: undefined }
		]);
	});

	it('reads summary, kinds, areas and notes', () => {
		expect(releases[1]!.summary).toEqual({ text: 'Search is much faster.', html: 'Search is <strong>much</strong> faster.' });
		expect(releases[1]!.changes).toEqual([
			{ kind: 'added', area: 'Search', text: 'fuzzy matching', html: 'fuzzy <code>matching</code>', notes: [{ text: 'Works offline', html: 'Works offline' }] },
			{ kind: 'added', text: 'Plain addition', html: 'Plain addition' },
			{ kind: 'fixed', text: 'Crash on empty query', html: 'Crash on empty query' }
		]);
	});
});

describe('release headings', () => {
	it.each([
		['## 1.2.3', '1.2.3', undefined, undefined],
		['## v1.2.3 (2026-01-02)', '1.2.3', '2026-01-02', undefined],
		['## [v1.2.3-beta.1] - 2026/1/2', '1.2.3-beta.1', '2026-01-02', undefined],
		['## Version 1.2 \u2014 Jan 2, 2026', '1.2', '2026-01-02', undefined],
		['## 1.2.3 | 2nd January 2026 | Big one', '1.2.3', '2026-01-02', 'Big one'],
		['## 1.2.3: Big one (2026-01-02)', '1.2.3', '2026-01-02', 'Big one'],
		['## @scope/pkg@1.2.3', '1.2.3', undefined, undefined],
		['## v2', '2', undefined, undefined],
		['## 2026-01-02', undefined, '2026-01-02', undefined],
		['## 2026-01-02 - Cleanup', undefined, '2026-01-02', 'Cleanup'],
		['# [1.2.3](https://x.dev/a...b) (2026-01-02)', '1.2.3', '2026-01-02', undefined]
	])('%s', (heading, version, date, title) => {
		const { releases } = parse(`${heading}\n- Added x`);
		expect(releases).toHaveLength(1);
		expect(releases[0]).toMatchObject({ changes: [{ kind: 'added' }] });
		expect([releases[0]!.version, releases[0]!.date, releases[0]!.title]).toEqual([version, date, title]);
	});

	it('handles conventional-changelog mixed levels', () => {
		const { releases, warnings } = parse(`# [2.0.0](x) (2026-02-02)

### Bug Fixes

* **parser:** handle tabs ([abc1234](https://x.dev/c))

### BREAKING CHANGES

* config moved

## [1.9.1](x) (2026-02-01)

### Features

* thing
`);
		expect(warnings).toEqual([]);
		expect(releases.map((release) => release.version)).toEqual(['2.0.0', '1.9.1']);
		expect(releases[0]!.changes[0]).toMatchObject({ kind: 'fixed', area: 'parser', text: 'handle tabs (abc1234)' });
		expect(releases[0]!.changes[1]).toMatchObject({ kind: 'changed', breaking: true });
	});

	it('does not mistake a version in a sub-heading for a release', () => {
		const { releases } = parse('## 2.0.0 - 2026-01-01\n### 1.0 API removed\n- Dropped it');
		expect(releases).toHaveLength(1);
		expect(releases[0]!.changes[0]).toMatchObject({ area: '1.0 API removed', kind: 'removed' });
	});
});

describe('messy bullets', () => {
	it('infers kinds without categories', () => {
		const { changes } = only(`- Added dark mode
- fix: crash
- feat(ui)!: new grid
- [Fix] flicker
- **Fixed:** typo
- **Removed** old API
- Dropped Node 16
- Tidied the sidebar`);
		expect(changes.map(({ kind, text, area, breaking }) => [kind, text, area, breaking])).toEqual([
			['added', 'Added dark mode', undefined, undefined],
			['fixed', 'crash', undefined, undefined],
			['added', 'new grid', 'ui', true],
			['fixed', 'flicker', undefined, undefined],
			['fixed', 'typo', undefined, undefined],
			['removed', 'old API', undefined, undefined],
			['removed', 'Dropped Node 16', undefined, undefined],
			['changed', 'Tidied the sidebar', undefined, undefined]
		]);
	});

	it('accepts pseudo headings and nested categories', () => {
		const a = only('**Fixed**\n- One\n\nAdded:\n\n- Two');
		expect(a.changes.map(({ kind, text }) => [kind, text])).toEqual([['fixed', 'One'], ['added', 'Two']]);
		const b = only('- Fixed:\n  - One\n  - Two\n- Added three');
		expect(b.changes.map(({ kind, text }) => [kind, text])).toEqual([['fixed', 'One'], ['fixed', 'Two'], ['added', 'Added three']]);
	});

	it('nests custom headings and categories either way', () => {
		const a = only('### Dashboard\n#### Fixed\n- One\n### Fixed\n- Two');
		expect(a.changes).toMatchObject([{ area: 'Dashboard', kind: 'fixed' }, { kind: 'fixed' }]);
		expect(a.changes[1]!.area).toBeUndefined();
		const b = only('### Fixed\n#### Dashboard\n- One\n### Added\n- Two');
		expect(b.changes).toMatchObject([{ area: 'Dashboard', kind: 'fixed' }, { kind: 'added' }]);
		expect(b.changes[1]!.area).toBeUndefined();
	});

	it('handles emoji headings, task lists and CRLF', () => {
		const release = parse('## 1.0.0 - 2026-01-01\r\n\r\n### \u2728 New Features\r\n\r\n- [x] One\r\n- [ ] Two\r\n').releases[0]!;
		expect(release.changes).toEqual([
			{ kind: 'added', text: 'One', html: 'One' },
			{ kind: 'added', text: 'Two', html: 'Two' }
		]);
	});

	it('ignores headings inside code fences', () => {
		const { releases, warnings } = parse('## 1.0.0 - 2026-01-01\n- One\n\n```md\n## 9.9.9\n```\n');
		expect(releases).toHaveLength(1);
		expect(warnings).toEqual([{ line: 4, message: 'Skipped a code block' }]);
	});
});

describe('html safety', () => {
	it.each([
		['<img src=x onerror=alert(1)> hi'],
		['[x](javascript:alert(1))'],
		['[x](data:text/html,<script>)'],
		['`<script>`'],
		['&lt;script&gt;'],
		['[x](https://a.dev/"onmouseover="alert(1))'],
		['**<b onclick=x>:** y'],
		['fix(<i>): y']
	])('%s', (bullet) => {
		const { html } = only(`- ${bullet}`).changes[0]!;
		const leftover = html.replace(/<\/?(code|strong|em|del)>|<a href="https?:[^"<>]*" target="_blank" rel="noopener noreferrer">|<\/a>/g, '');
		expect(leftover).not.toMatch(/[<>"]/);
	});

	it('keeps text plain and html escaped', () => {
		expect(only('- Fixed a < b && `x<y>`').changes[0]).toMatchObject({
			text: 'Fixed a < b && x<y>',
			html: 'Fixed a &lt; b &amp;&amp; <code>x&lt;y&gt;</code>'
		});
	});
});

describe('order and warnings', () => {
	it('flips oldest-first files', () => {
		const { releases } = parse('## 1.0.0 - 2026-01-01\n- a\n## 1.1.0 - 2026-01-01\n- b\n## 1.2.0 - 2026-02-01\n- c');
		expect(releases.map((release) => release.id)).toEqual(['1.2.0', '1.1.0', '1.0.0']);
	});

	it('reports problems with line numbers', () => {
		const { warnings, releases } = parse(`- stray

## 1.2.0 - 02/03/2026
- a

## 1.1.0 - 2026-02-30
- a

## 1.0.0
- a

## 1.0.0 - 2026-01-01

## Notes
- lost`);
		expect(warnings.map(({ line, message }) => `${line} ${message}`)).toEqual([
			'1 Bullets before the first release heading were skipped',
			'3 "02/03/2026" is ambiguous, write it as YYYY-MM-DD',
			'6 "2026-02-30" is not a valid date',
			'9 "1.0.0" has no date (expected YYYY-MM-DD)',
			'12 "1.0.0" appears more than once',
			'12 "1.0.0" is empty',
			'14 "Notes" is not a release heading, so everything under it was skipped'
		]);
		expect(releases.map((release) => release.id)).toEqual(['1.2.0', '1.1.0', '1.0.0', '1.0.0-2']);
	});

	it('survives an empty file', () => {
		expect(parse('').releases).toEqual([]);
		expect(parse('').warnings).toHaveLength(1);
	});
});

it('maps to Baby UI entries', () => {
	const { releases } = parse('## Unreleased\n- Added z\n## 1.0.0 - 2026-01-01\nHello.\n- Added a\n- Fixed b\n- Removed c');
	expect(toFeedEntries(releases)).toEqual([
		{ id: '1.0.0-new', date: '2026-01-01', version: '1.0.0', kind: 'new', title: '1.0.0 additions', summary: 'Hello.', details: ['Added a'] },
		{ id: '1.0.0-improved', date: '2026-01-01', version: '1.0.0', kind: 'improved', title: '1.0.0 improvements', summary: '1 change', details: ['Removed c'] },
		{ id: '1.0.0-fixed', date: '2026-01-01', version: '1.0.0', kind: 'fixed', title: '1.0.0 fixes', summary: '1 change', details: ['Fixed b'] }
	]);
});
