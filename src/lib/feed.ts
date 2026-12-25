import type { ChangeKind, Release } from './types.js';

export type FeedKind = 'new' | 'improved' | 'fixed';

/** Structurally matches Baby UI's `ChangelogEntry`. */
export interface FeedEntry {
	id: string;
	date: string;
	version: string;
	kind: FeedKind;
	title: string;
	summary: string;
	details?: string[];
}

const feedKinds: FeedKind[] = ['new', 'improved', 'fixed'];

const toFeedKind: Record<ChangeKind, FeedKind> = {
	added: 'new',
	changed: 'improved',
	deprecated: 'improved',
	removed: 'improved',
	fixed: 'fixed',
	security: 'fixed'
};

/**
 * Baby UI allows one kind per entry, so a release becomes one entry per kind it contains.
 * Its `date` is required, so releases without one are left out.
 */
export function toFeedEntries(releases: Release[]): FeedEntry[] {
	const entries: FeedEntry[] = [];

	for (const release of releases) {
		if (!release.date) continue;
		const version = release.version ?? release.date;
		let summary = release.summary?.text ?? '';

		for (const kind of feedKinds) {
			const changes = release.changes.filter((change) => toFeedKind[change.kind] === kind);
			if (!changes.length) continue;

			entries.push({
				id: `${release.id}-${kind}`,
				date: release.date,
				version,
				kind,
				title: release.title ?? `${version} ${kind === 'new' ? 'additions' : kind === 'improved' ? 'improvements' : 'fixes'}`,
				summary: summary || `${changes.length} ${changes.length === 1 ? 'change' : 'changes'}`,
				details: changes.map((change) => (change.area ? `${change.area}: ${change.text}` : change.text))
			});
			// The summary describes the whole release, so only its first entry carries it.
			summary = '';
		}
	}
	return entries;
}
