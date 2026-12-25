// Written by hand so the reference below ships as is: it types `virtual:changelog` for anyone importing `deltamd`.
/// <reference path="./client.d.ts" />
export { default as Changelog } from "./Changelog.svelte";
export { toFeedEntries, type FeedEntry, type FeedKind } from "./feed.js";
export { changeKinds, type Change, type ChangeKind, type Release, type RichText } from "./types.js";
