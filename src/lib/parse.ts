import { lexer, type Token, type Tokens } from 'marked';
import type { Change, ChangeKind, Release, RichText } from './types.js';

export type { Change, ChangeKind, Release, RichText } from './types.js';

export interface Warning {
	line: number;
	message: string;
}

export interface ParseResult {
	releases: Release[];
	warnings: Warning[];
}

const kindAliases: Record<ChangeKind, string[]> = {
	added: ['add', 'added', 'adds', 'additions', 'new', 'feat', 'feature', 'features', 'new features'],
	changed: [
		'change', 'changed', 'changes', 'improve', 'improved', 'improvement', 'improvements',
		'enhancement', 'enhancements', 'update', 'updated', 'updates', 'tweak', 'tweaks',
		'refactor', 'refactored', 'code refactoring', 'perf', 'performance', 'performance improvements',
		'docs', 'documentation', 'style', 'styles', 'chore', 'chores', 'build', 'ci', 'test', 'tests'
	],
	deprecated: ['deprecate', 'deprecated', 'deprecates', 'deprecation', 'deprecations'],
	removed: ['remove', 'removed', 'removes', 'removals', 'delete', 'deleted', 'revert', 'reverts', 'reverted'],
	fixed: ['fix', 'fixed', 'fixes', 'bug', 'bugs', 'bugfix', 'bugfixes', 'bug fix', 'bug fixes', 'hotfix', 'hotfixes'],
	security: ['security']
};

const kindByLabel = new Map<string, ChangeKind>(
	Object.entries(kindAliases).flatMap(([kind, labels]) => labels.map((label) => [label, kind as ChangeKind] as const))
);

// Opening verbs trusted for bullets that have no category at all.
const kindByVerb: [RegExp, ChangeKind][] = [
	[/^(add(s|ed)?|new|introduc(e|es|ed)|implement(s|ed)?)\b/i, 'added'],
	[/^(fix(es|ed)?|resolv(e|es|ed)|correct(s|ed)?)\b/i, 'fixed'],
	[/^(remov(e|es|ed)|drop(s|ped)?|delet(e|es|ed))\b/i, 'removed'],
	[/^deprecat(e|es|ed)\b/i, 'deprecated']
];

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const monthName = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?';
const isoDate = /\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/;
const monthFirst = new RegExp(`\\b${monthName}\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, 'i');
const dayFirst = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+${monthName},?\\s+(\\d{4})\\b`, 'i');
const ambiguousDate = /\b\d{1,2}[-/]\d{1,2}[-/]\d{2,4}\b/;

const versionHeading =
	/^(?:(?:version|release)\s+)?\[?(?:@?[\w./-]+@)?(?:v\.?\s?)?(\d+(?:\.\d+)+(?:-[0-9a-z.-]+)?(?:\+[0-9a-z.-]+)?|(?<=v)\d+)\]?(?=$|[\s:,([\u2013\u2014-])/i;
const unreleasedHeading = /^\[?(?:unreleased|upcoming)\]?(?=$|[\s:([\u2013\u2014-])/i;

interface Heading {
	version?: string;
	date?: string;
	title?: string;
	unreleased?: true;
	problem?: string;
}

/** Parse a changelog. Never throws on odd input: whatever it cannot place is reported in `warnings`. */
export function parseChangelog(markdown: string): ParseResult {
	const releases: Release[] = [];
	const releaseLines = new Map<Release, number>();
	const warnings: Warning[] = [];
	const warn = (line: number, message: string) => warnings.push({ line, message });

	let current: Release | undefined;
	let releaseDepth = 0;
	let orphaned = false;
	let kind: ChangeKind | undefined;
	let kindDepth = 0;
	let area: string | undefined;
	let areaDepth = 0;
	let breaking = false;

	const setSection = (label: string, depth: number) => {
		if (depth <= kindDepth) {
			kind = undefined;
			kindDepth = 0;
			breaking = false;
		}
		if (depth <= areaDepth) {
			area = undefined;
			areaDepth = 0;
		}
		const normalized = normalizeLabel(label);
		if (/^breaking( changes?)?$/.test(normalized)) {
			kind = 'changed';
			kindDepth = depth;
			breaking = true;
			return;
		}
		const known = kindByLabel.get(normalized);
		if (known) {
			kind = known;
			kindDepth = depth;
			breaking = false;
		} else {
			area = label;
			areaDepth = depth;
		}
	};

	const addChange = (source: RichText, notes: RichText[] = []) => {
		const label = splitLabel(source);
		if (!label.text) return;
		const change: Change = {
			kind: label.kind ?? kind ?? kindByVerb.find(([verb]) => verb.test(label.text))?.[1] ?? 'changed',
			text: label.text,
			html: label.html
		};
		const changeArea = label.area ?? area;
		if (changeArea) change.area = changeArea;
		if (label.breaking || breaking) change.breaking = true;
		if (notes.length) change.notes = notes;
		current!.changes.push(change);
	};

	const addItem = (item: Tokens.ListItem, line: number) => {
		const { blocks, nested, skipped } = readItem(item);
		for (const what of skipped) warn(line, `Skipped ${what} inside a bullet`);

		const [lead, ...rest] = blocks;
		if (!lead) return;

		// "- Fixed:" with the actual changes nested underneath is a category, not a change.
		if (nested.length && kindByLabel.has(normalizeLabel(lead.text))) {
			const outer = { kind, kindDepth, breaking };
			setSection(lead.text, 7);
			for (const child of nested) addItem(child, line);
			({ kind, kindDepth, breaking } = outer);
			return;
		}
		addChange(lead, [...rest, ...nested.flatMap(flattenItem)]);
	};

	let line = 1;
	for (const token of lexer(markdown.replace(/^\uFEFF/, ''))) {
		const at = line;
		line += countLines(token.raw);

		if (token.type === 'heading') {
			const { text } = render(token.tokens ?? []);
			const heading = readHeading(text);
			const depth = (token as Tokens.Heading).depth;
			// Generators such as conventional-changelog vary the level per release, but always date them.
			const isRelease = heading && (!releaseDepth || depth <= releaseDepth || (depth <= 3 && heading.version && heading.date));

			if (isRelease) {
				const { problem, ...fields } = heading;
				current = { id: '', ...fields, changes: [] };
				releases.push(current);
				releaseLines.set(current, at);
				releaseDepth ||= depth;
				orphaned = false;
				kind = area = undefined;
				kindDepth = areaDepth = 0;
				breaking = false;
				if (problem) warn(at, problem);
				else if (!heading.date && !heading.unreleased) warn(at, `"${text}" has no date (expected YYYY-MM-DD)`);
			} else if (current && (depth > releaseDepth || kindByLabel.has(normalizeLabel(text)))) {
				setSection(text, depth);
			} else if (current) {
				current = undefined;
				orphaned = true;
				warn(at, `"${text}" is not a release heading, so everything under it was skipped`);
			}
			continue;
		}

		if (token.type === 'space' || token.type === 'def' || token.type === 'hr') continue;
		if (token.type === 'html' && isComment(token.raw)) continue;

		if (!current) {
			if (token.type === 'list' && !orphaned) {
				orphaned = true;
				warn(at, 'Bullets before the first release heading were skipped');
			}
			continue;
		}

		if (token.type === 'list') {
			let itemLine = at;
			for (const item of (token as Tokens.List).items) {
				addItem(item, itemLine);
				itemLine += countLines(item.raw);
			}
		} else if (token.type === 'paragraph') {
			const tokens = (token as Tokens.Paragraph).tokens;
			if (tokens.some((child) => child.type === 'image')) warn(at, 'Skipped an image');
			const content = render(tokens);
			if (!content.text) continue;

			const looksLikeLabel = /:$/.test(content.text) || /^<strong>[^<]*<\/strong>$/.test(content.html);
			if (looksLikeLabel && kindByLabel.has(normalizeLabel(content.text))) {
				setSection(content.text, 7);
			} else if (!kind && !area && !current.changes.length) {
				current.summary = current.summary
					? { text: `${current.summary.text} ${content.text}`, html: `${current.summary.html} ${content.html}` }
					: content;
			} else {
				addChange(content);
			}
		} else {
			warn(at, `Skipped a ${token.type} block`);
		}
	}

	if (!releases.length) warn(1, 'No releases found (expected headings such as "## [1.2.0] - 2026-01-31")');

	const seen = new Set<string>();
	for (const release of releases) {
		const at = releaseLines.get(release)!;
		const base = release.version ?? (release.unreleased ? 'unreleased' : release.date!);
		release.id = base;
		for (let count = 2; seen.has(release.id); count++) release.id = `${base}-${count}`;
		if (release.id !== base) warn(at, `"${base}" appears more than once`);
		seen.add(release.id);
		if (!release.changes.length && !release.summary && !release.unreleased) warn(at, `"${base}" is empty`);
	}

	return { releases: newestFirst(releases, releaseLines, warn), warnings: warnings.sort((a, b) => a.line - b.line) };
}

/** Files that append at the bottom are flipped. Otherwise file order wins, so same-day releases stay put. */
function newestFirst(releases: Release[], lines: Map<Release, number>, warn: (line: number, message: string) => void): Release[] {
	const dated = releases.filter((release) => release.date);
	const first = dated[0]?.date ?? '';
	const last = dated.at(-1)?.date ?? '';
	const ordered = first < last ? [...releases].reverse() : [...releases];

	let previous: Release | undefined;
	for (const release of ordered) {
		if (!release.date) continue;
		if (previous && release.date > previous.date!) {
			warn(lines.get(release)!, `"${release.id}" is dated ${release.date}, which is out of order`);
		}
		previous = release;
	}
	return [...ordered.filter((release) => release.unreleased), ...ordered.filter((release) => !release.unreleased)];
}

function readHeading(text: string): Heading | undefined {
	const heading: Heading = {};
	let rest = text.trim();

	const unreleased = unreleasedHeading.exec(rest);
	const version = versionHeading.exec(rest);
	if (unreleased) {
		heading.unreleased = true;
		rest = rest.slice(unreleased[0].length);
	} else if (version) {
		heading.version = version[1]!;
		rest = rest.slice(version[0].length);
	}

	const found = findDate(rest);
	if (!unreleased && !version && found?.index !== 0) return undefined;
	if (found) {
		if (found.date) heading.date = found.date;
		else heading.problem = `"${found.raw}" is not a valid date`;
		rest = rest.slice(0, found.index) + rest.slice(found.index + found.raw.length);
	} else {
		const ambiguous = ambiguousDate.exec(rest);
		if (ambiguous) {
			heading.problem = `"${ambiguous[0]}" is ambiguous, write it as YYYY-MM-DD`;
			rest = rest.replace(ambiguous[0], '');
		}
	}
	// A date-only heading is identified by its date, so it has to be a real one.
	if (!unreleased && !version && !heading.date) return undefined;

	const title = rest
		.replace(/\(\s*\)|\[\s*\]/g, '')
		.replace(/^[\s\-\u2013\u2014:|,/]+|[\s\-\u2013\u2014:|,/]+$/g, '')
		.replace(/^\((.*)\)$|^\[(.*)\]$/, '$1$2');
	if (title) heading.title = title;
	return heading;
}

function findDate(text: string): { raw: string; index: number; date?: string } | undefined {
	let match = isoDate.exec(text);
	if (match) return { raw: match[0], index: match.index, date: toIso(+match[1]!, +match[2]!, +match[3]!) };
	match = monthFirst.exec(text);
	if (match) return { raw: match[0], index: match.index, date: toIso(+match[3]!, monthNumber(match[1]!), +match[2]!) };
	match = dayFirst.exec(text);
	if (match) return { raw: match[0], index: match.index, date: toIso(+match[3]!, monthNumber(match[2]!), +match[1]!) };
	return undefined;
}

function monthNumber(name: string): number {
	return months.indexOf(name.slice(0, 3).toLowerCase()) + 1;
}

function toIso(year: number, month: number, day: number): string | undefined {
	const date = new Date(Date.UTC(year, month - 1, day));
	if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
	return date.toISOString().slice(0, 10);
}

interface Label extends RichText {
	kind?: ChangeKind;
	area?: string;
	breaking?: true;
}

/** Peel `fix(scope)!:`, `[fix]`, `**Fixed:**` or `**Area:**` off the front of a bullet. */
function splitLabel(source: RichText): Label {
	const plain = /^(\[)?([a-z]+(?: [a-z]+)?)(?:\(([^()<>]+)\))?(!)?(\])?(:)?\s+/i.exec(source.html);
	const strong = /^<strong>\[?([^<>:\]]{1,40})\]?(:)?<\/strong>(:)?\s*/.exec(source.html);

	const cut = (prefix: string): RichText => ({
		html: source.html.slice(prefix.length),
		text: source.text.slice(decode(prefix.replace(/<[^>]+>/g, '')).length).trimStart()
	});

	if (plain && (plain[6] || (plain[1] && plain[5]))) {
		const label = normalizeLabel(plain[2]!);
		const isBreaking = /^breaking( changes?)?$/.test(label);
		const known = isBreaking ? 'changed' : kindByLabel.get(label);
		if (known) {
			return {
				...cut(plain[0]),
				kind: known,
				...(plain[3] && { area: decode(plain[3]) }),
				...((plain[4] || isBreaking) && { breaking: true as const })
			};
		}
	}
	if (strong) {
		const name = decode(strong[1]!).trim();
		const isBreaking = /^breaking( changes?)?$/.test(normalizeLabel(name));
		const known = isBreaking ? 'changed' : kindByLabel.get(normalizeLabel(name));
		if (known) return { ...cut(strong[0]), kind: known, ...(isBreaking && { breaking: true as const }) };
		if (strong[2] || strong[3]) return { ...cut(strong[0]), area: name };
	}
	return source;
}

function normalizeLabel(label: string): string {
	return label
		.toLowerCase()
		.replace(/:[a-z_]+:/g, '')
		.replace(/[^a-z\s]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

function readItem(item: Tokens.ListItem): { blocks: RichText[]; nested: Tokens.ListItem[]; skipped: string[] } {
	const blocks: RichText[] = [];
	const nested: Tokens.ListItem[] = [];
	const skipped: string[] = [];

	for (const token of item.tokens) {
		if (token.type === 'list') nested.push(...(token as Tokens.List).items);
		else if (token.type === 'text' || token.type === 'paragraph' || token.type === 'heading') {
			const inline = (token as Tokens.Text).tokens ?? [token];
			if (inline.some((child) => child.type === 'image')) skipped.push('an image');
			const content = render(inline);
			if (content.text) blocks.push(content);
		} else if (token.type !== 'space' && token.type !== 'checkbox' && !isComment(token.raw)) {
			skipped.push(`a ${token.type} block`);
		}
	}
	return { blocks, nested, skipped };
}

function flattenItem(item: Tokens.ListItem): RichText[] {
	const { blocks, nested } = readItem(item);
	return [...blocks, ...nested.flatMap(flattenItem)];
}

/** Everything is escaped here, and only these tags are ever emitted, so `html` is safe to inject. */
function render(tokens: Token[]): RichText {
	let text = '';
	let html = '';

	for (const token of tokens) {
		switch (token.type) {
			case 'checkbox':
			case 'image':
				break;
			case 'codespan':
				text += token.text;
				html += `<code>${escape(token.text)}</code>`;
				break;
			case 'br':
				text += ' ';
				html += ' ';
				break;
			case 'strong':
			case 'em':
			case 'del': {
				const inner = render(token.tokens ?? []);
				text += inner.text;
				html += `<${token.type}>${inner.html}</${token.type}>`;
				break;
			}
			case 'link': {
				const inner = render(token.tokens ?? []);
				text += inner.text;
				html += /^(https?:|mailto:)/i.test(token.href)
					? `<a href="${escape(decode(token.href))}" target="_blank" rel="noopener noreferrer">${inner.html}</a>`
					: inner.html;
				break;
			}
			case 'html':
				if (isComment(token.raw)) break;
				text += token.raw;
				html += escape(token.raw);
				break;
			default: {
				if ('tokens' in token && token.tokens?.length) {
					const inner = render(token.tokens);
					text += inner.text;
					html += inner.html;
					break;
				}
				const value = decode('text' in token ? String(token.text) : token.raw).replace(/\s*\n\s*/g, ' ');
				text += value;
				html += escape(value);
			}
		}
	}
	return { text: text.trim(), html: html.trim() };
}

function isComment(raw: string): boolean {
	return /^\s*<!--[\s\S]*-->\s*$/.test(raw);
}

function countLines(raw: string): number {
	return raw.split('\n').length - 1;
}

function escape(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function decode(value: string): string {
	return value
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&');
}
