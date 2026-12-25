# Changelog

## [Unreleased]

### Added

- **Feeds:** group stories by day

## [1.4.0] - 2026-12-20 - Reader Tab

A new tab that mixes stories from every feed you follow. Bookmarks are untouched.

### Added

- **Feeds:** RSS and Atom reader with per-feed refresh
  - Refreshes in the background every 30 minutes
  - Honors `ETag` and `Last-Modified`
- Import and export via `OPML`

### Changed

- **Breaking:** settings moved from `sync` to `local` storage
- Search ranks exact matches first

### Fixed

- Drag preview no longer flickers over folders

## [1.3.2] - 2026-12-02

### Fixed

- Favicon cache grew without bound
- Popup lost focus after closing a folder

## [1.3.0] - 2026-11-18 - Keyboard Everything

### Added

- Full keyboard navigation, see the [shortcut list](https://example.com/shortcuts)

### Removed

- Legacy import dialog

### Security

- Remote icons are now fetched without credentials
