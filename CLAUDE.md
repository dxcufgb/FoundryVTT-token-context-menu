# Dxcufgb's token context menu

FoundryVTT v13 module (id `dxcufgbs-token-context-menu`, the install folder must have the same name). Replaces the
loose icons of the Token HUD with a context menu that shows every icon with its description. No build step and no
npm dependencies.

## Layout
- `scripts/main.js` – settings, the menu built from the rendered Token HUD's buttons and palettes (sub-menus), and the players' own menu on tokens they don't own (Follow / Ride and other modules' entries only).
- `scripts/integrations.js` – optional entries for Dxcufgb's lively tokens, Dxcufgb's damage dice trails, Dxcufgb's token follower and Rideable, and any module's through the hook `dxcufgbs-token-context-menu.entries` (`moduleEntries`: `(token, entries, {guest, selected})`, push `{label, icon, run}`; also opens the players' menu on a token they don't own).
- `scripts/distance.js` – distance on hover.
- `scripts/debug-recorder.js` – optional integration with Dxcufgb's Debug Recorder (`dxcufgbs-debug-recorder`): `registerDebugRecorder(MODULE_ID, snapshot)` (called at `init`, so the recorder's ready hook and the `ready` fallback can retry; connects on the recorder's `dxcufgbs-debug-recorder.ready` hook or its `api` already being there, registers once) for the snapshot (`debugSnapshot` in `main.js`), `crumb(key, data)` for breadcrumbs (no-op unless recording, never throws), `errorName(err)` for an error's type (never its message) and `codeId()` for recording HUD action ids (palette sub-menu keys are recorded only as `palette`); does nothing when the recorder is not installed.
- `.github/workflows/ci.yml` / `release.yml` – thin callers of `dxcufgb/foundry-module-ci` (checks, packaging, release); identical in every module, do not edit here.

## Conventions
- Every visible setting needs a Name and Hint in `lang/en.json`.
- Update the wiki (not `README.md`, which only has the install steps and links to the wiki) when behaviour or settings change.
- Read HUD buttons from the rendered HUD, never hard-code them; never block the original actions; remove listeners when the HUD closes.
- Optional modules must never break the menu: calls into them go through `attempt()` / `call()`.
- **Debug Recorder**: the debug-recorder integration is optional; snapshot/breadcrumb data must never contain names, free text, image paths or URLs. Here that means no token, actor or user names, button labels or token images: only counts, booleans and fixed ids (integration names, HUD `data-action` ids through `codeId()`).
