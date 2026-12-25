/** The six Keep a Changelog categories, in display order. */
export const changeKinds = ['added', 'changed', 'deprecated', 'removed', 'fixed', 'security'] as const;

export type ChangeKind = (typeof changeKinds)[number];

export interface RichText {
	/** Plain text, no markup. */
	text: string;
	/** Escaped HTML limited to `code`, `strong`, `em`, `del` and `a`. */
	html: string;
}

export interface Change extends RichText {
	kind: ChangeKind;
	/** Part of the project it touches: `fix(parser): ...`, `**Parser:** ...` or a custom heading. */
	area?: string;
	breaking?: true;
	/** Nested bullets. */
	notes?: RichText[];
}

export interface Release {
	/** Unique and stable: the version, else the date, else `unreleased`. */
	id: string;
	version?: string;
	/** ISO `YYYY-MM-DD`. */
	date?: string;
	title?: string;
	summary?: RichText;
	unreleased?: true;
	changes: Change[];
}
