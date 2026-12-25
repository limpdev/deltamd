<script lang="ts">
	import { changeKinds, type ChangeKind, type Release } from './types.js';

	interface Props {
		releases: Release[];
		/** How many releases start open. */
		expanded?: number;
		/** Show the kind filter. */
		filters?: boolean;
		/** Rename kinds, e.g. `{ added: 'New' }`. */
		labels?: Partial<Record<ChangeKind, string>>;
		locale?: string;
		class?: string;
	}

	let { releases, expanded = 1, filters = true, labels = {}, locale = 'en-US', class: className = '' }: Props = $props();

	let active = $state<ChangeKind[]>([]);

	const defaultLabels: Record<ChangeKind, string> = {
		added: 'Added',
		changed: 'Changed',
		deprecated: 'Deprecated',
		removed: 'Removed',
		fixed: 'Fixed',
		security: 'Security'
	};
	const labelFor = (kind: ChangeKind) => labels[kind] ?? defaultLabels[kind];

	const counts = $derived(
		changeKinds
			.map((kind) => ({
				kind,
				count: releases.reduce((sum, release) => sum + release.changes.filter((change) => change.kind === kind).length, 0)
			}))
			.filter(({ count }) => count > 0)
	);

	// A kind can vanish when the file changes under HMR, so stale selections are ignored.
	const selected = $derived(active.filter((kind) => counts.some((entry) => entry.kind === kind)));

	const visible = $derived(
		releases
			.map((release, index) => {
				const groups = changeKinds
					.filter((kind) => !selected.length || selected.includes(kind))
					.map((kind) => ({ kind, changes: release.changes.filter((change) => change.kind === kind) }))
					.filter((group) => group.changes.length);
				return { release, index, groups, total: groups.reduce((sum, group) => sum + group.changes.length, 0) };
			})
			.filter(({ total }) => !selected.length || total > 0)
	);

	const formatter = $derived(new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }));
	const formatDate = (date: string) => formatter.format(new Date(`${date}T00:00:00Z`));

	function toggle(kind: ChangeKind) {
		active = active.includes(kind) ? active.filter((other) => other !== kind) : [...active, kind];
	}
</script>

<section class={['changelog', className]} aria-label="Changelog">
	{#if filters && counts.length > 1}
		<div class="filters" role="group" aria-label="Filter by kind">
			{#each counts as { kind, count } (kind)}
				<button type="button" data-kind={kind} aria-pressed={selected.includes(kind)} onclick={() => toggle(kind)}>
					<span class="dot"></span>{labelFor(kind)}<span class="count">{count}</span>
				</button>
			{/each}
		</div>
	{/if}

	{#each visible as { release, index, groups, total } (release.id)}
		<details open={index < expanded}>
			<summary>
				<span class="version">{release.version ?? (release.unreleased ? 'Unreleased' : formatDate(release.date!))}</span>
				<span class="title">{release.title ?? ''}</span>
				<span class="meta">
					<span class="total">{total} {total === 1 ? 'change' : 'changes'}</span>
					{#if release.date && release.version}
						<time datetime={release.date}>{formatDate(release.date)}</time>
					{/if}
				</span>
			</summary>

			<div class="body">
				{#if release.summary}
					<p class="lead">{@html release.summary.html}</p>
				{/if}
				{#each groups as { kind, changes } (kind)}
					<div class="group" data-kind={kind}>
						<h3><span class="dot"></span>{labelFor(kind)}</h3>
						<ul>
							{#each changes as change}
								<li>
									{#if change.breaking}<strong class="breaking">Breaking</strong>{/if}
									{#if change.area}<span class="area">{change.area}</span>{/if}
									{@html change.html}
									{#if change.notes}
										<ul class="notes">
											{#each change.notes as note}
												<li>{@html note.html}</li>
											{/each}
										</ul>
									{/if}
								</li>
							{/each}
						</ul>
					</div>
				{/each}
			</div>
		</details>
	{:else}
		<p class="empty">No releases yet.</p>
	{/each}
</section>

<style>
	/* Everything derives from the host's font and text color. Override the --changelog-* properties to theme it. */
	.changelog {
		--faint: var(--changelog-muted, color-mix(in oklab, currentColor 68%, transparent));
		--line: var(--changelog-border, color-mix(in oklab, currentColor 14%, transparent));
		--wash: var(--changelog-hover, color-mix(in oklab, currentColor 6%, transparent));
		--curve: var(--changelog-radius, 8px);
		--speed: var(--changelog-speed, 200ms);
		container-type: inline-size;
		interpolate-size: allow-keywords;
		line-height: 1.55;
		text-align: start;
	}

	[data-kind='added'] { --kind: var(--changelog-added, oklch(0.7 0.16 155)); }
	[data-kind='changed'] { --kind: var(--changelog-changed, oklch(0.68 0.14 245)); }
	[data-kind='deprecated'] { --kind: var(--changelog-deprecated, oklch(0.75 0.14 80)); }
	[data-kind='removed'] { --kind: var(--changelog-removed, oklch(0.65 0.19 25)); }
	[data-kind='fixed'] { --kind: var(--changelog-fixed, oklch(0.68 0.16 300)); }
	[data-kind='security'] { --kind: var(--changelog-security, oklch(0.7 0.17 50)); }

	.dot {
		flex: none;
		width: 0.5em;
		height: 0.5em;
		border-radius: 50%;
		background: var(--kind);
	}

	.filters {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-block-end: 1rem;
	}

	button {
		display: inline-flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.3em 0.8em;
		border: 1px solid var(--line);
		border-radius: var(--curve);
		background: none;
		color: var(--faint);
		font: inherit;
		font-size: 0.8125em;
		cursor: pointer;
		transition: color var(--speed), background-color var(--speed), border-color var(--speed);
	}

	button:hover { background: var(--wash); color: inherit; }
	button[aria-pressed='true'] { border-color: var(--kind); background: var(--wash); color: inherit; }
	button:focus-visible, summary:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }

	.count, .meta { font-variant-numeric: tabular-nums; }

	details { border-block-start: 1px solid var(--line); }
	details:last-of-type { border-block-end: 1px solid var(--line); }

	summary {
		display: grid;
		grid-template-columns: 8.5rem 1fr auto;
		align-items: baseline;
		gap: 1rem;
		padding: 0.85rem 0.6rem;
		border-radius: var(--curve);
		list-style: none;
		cursor: pointer;
		transition: background-color var(--speed);
	}

	summary::-webkit-details-marker { display: none; }
	summary:hover { background: var(--wash); }

	.version { font-weight: 600; overflow-wrap: anywhere; }
	.meta { display: flex; gap: 1rem; color: var(--faint); font-size: 0.8125em; white-space: nowrap; }

	details::details-content {
		block-size: 0;
		overflow: clip;
		transition: block-size var(--speed) ease, content-visibility var(--speed) allow-discrete;
	}

	details[open]::details-content { block-size: auto; }

	.body { padding: 0.25rem 0.6rem 1.5rem 10.1rem; }
	.lead { margin: 0 0 1rem; max-width: 65ch; }

	.group + .group { margin-block-start: 1rem; }

	h3 {
		display: flex;
		align-items: center;
		gap: 0.5em;
		margin: 0 0 0.3rem;
		color: var(--faint);
		font: inherit;
		font-size: 0.8125em;
	}

	ul { margin: 0; padding: 0; list-style: none; }
	li { max-width: 65ch; padding-block: 0.15rem; overflow-wrap: anywhere; }

	.area { font-weight: 600; }
	.area::after { content: ':'; }
	.breaking { color: var(--changelog-removed, oklch(0.65 0.19 25)); }

	.notes { margin-block: 0.15rem 0.3rem; padding-inline-start: 0.9rem; border-inline-start: 1px solid var(--line); color: var(--faint); }

	.changelog :global(:is(li, .lead) code) {
		padding: 0.1em 0.35em;
		border-radius: 4px;
		background: var(--wash);
		font-size: 0.9em;
	}

	.changelog :global(:is(li, .lead) a) { color: var(--changelog-link, inherit); text-underline-offset: 0.2em; }

	.empty { color: var(--faint); }

	@container (max-width: 36rem) {
		summary { grid-template-columns: 1fr auto; gap: 0.15rem 1rem; }
		.title { grid-row: 2; grid-column: 1 / -1; }
		.title:empty, .total { display: none; }
		.body { padding-inline-start: 0.6rem; }
	}

	@media (prefers-reduced-motion: reduce) {
		.changelog { --speed: 0ms; }
	}
</style>
