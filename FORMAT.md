# Changelog Format

A small, strict-to-write and lenient-to-read profile of [Keep a Changelog](https://keepachangelog.com). Any file that follows it is also a valid Keep a Changelog file.

## Template

```md
# Changelog

## [Unreleased]

### Added

- Something in progress

## [1.4.0] - 2026-12-20 - Reader Tab

One short paragraph on why this release matters.

### Added

- **Feeds:** RSS and Atom reader
  - Refreshes in the background

### Changed

- **Breaking:** settings moved to local storage

### Fixed

- Drag preview no longer flickers
```

## Rules

1. One `##` heading per release: `## [version] - YYYY-MM-DD - Optional Title`. Projects without versions use `## YYYY-MM-DD - Optional Title`.
2. Newest release first. Work in progress goes under `## [Unreleased]` at the top.
3. An optional summary paragraph sits directly below the release heading.
4. Changes are bullets under one of six `###` headings: Added, Changed, Deprecated, Removed, Fixed, Security.
5. One change per bullet. Extra detail goes in nested bullets.
6. `**Area:**` at the start of a bullet names the part of the project. `**Breaking:**` marks a breaking change.
7. Bullets are inline text only: code, bold, italic, strikethrough and absolute links. No images, tables or code blocks.

`relnotes check` reports undated releases, unreadable dates, duplicate or empty releases, bad ordering and anything it had to skip, with line numbers.

## What Is Tolerated

You do not have to clean up old entries first. These are read as well:

| Written | Read as |
| --- | --- |
| `## v1.2.0 (2026-01-31)`, `## Version 1.2.0: Title`, `## 1.2.0 - Jan 31, 2026` | A release heading |
| Conventional-changelog and release-please output | Releases, kinds and areas |
| `### Features`, `### Bug Fixes`, `### Performance`, `**Fixed**`, `Fixed:` | A kind |
| `- fix(parser)!: text`, `- [fix] text` | Fixed, area "parser", breaking |
| `- Added dark mode` with no kind heading | Added, from the opening verb |
| `- Tidied the sidebar` with no kind heading | Changed, the fallback |
| `### Dashboard` or any other heading | An area |
| Oldest release first | Flipped to newest first |

`01/02/2026` is never guessed at. It is reported and the date is left out.
