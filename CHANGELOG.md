# Changelog

## 1.3.0

- Other modules can add entries to the menu: `Hooks.on("dxcufgbs-token-context-menu.entries", (token, entries, { guest, selected }) => entries.push({ label, icon, run }))`. They show on tokens the player owns and, with `guest` true, in the players' menu on tokens they don't own (which now opens for such an entry too). Dxcufgb's Combat Suite uses it for picking up a torch that was set down.

## 1.2.4

- Debug Recorder: registers the same way as Dxcufgb's other modules (once: on the recorder's ready hook, or at `ready` when the recorder was there first). Failure breadcrumbs now include the error's type (never its message).

## 1.2.3

- Optional integration with Dxcufgb's Debug Recorder: while the GM records, the menu adds a snapshot of its state (whether the menu is active, which optional modules were detected, entry counts, error counters) and breadcrumbs of what it did (menu built, entry clicked, sub-menu opened, players' menu opened or closed) to the bug report. Never token, actor or user names. Nothing changes when the recorder is not installed.
