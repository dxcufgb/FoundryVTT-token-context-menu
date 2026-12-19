/**
 * Menu entries for other modules, shown when they are active in the world. All of them are
 * optional: a module that is not installed, inactive or broken just adds no entry.
 *  - Dxcufgb's lively tokens: "Animated token ring" opens its ring window.
 *  - Dxcufgb's damage dice trails: "Dice trails" opens its window of the user's trails.
 *  - Dxcufgb's token follower: "Follow this token".
 *  - Rideable: "Ride" (or "Dismount") on tokens marked as rideable in their token settings.
 *
 * Follow and Ride need a token that does the following / riding. That is, in order:
 * the tokens the user had selected when right-clicking (right-clicking selects the clicked
 * token and deselects the others, so the menu is handed the selection from before that),
 * the tokens of the user's own character on the scene, the user's only token on the scene. If none of these decides it (a GM owns every token),
 * the entry opens a sub-menu to pick the token.
 */

import { crumb, errorName } from "./debug-recorder.js";

const MODULE_ID = "dxcufgbs-token-context-menu";
const LIVELY_ID = "dxcufgbs-lively-tokens";
const TRAILS_ID = "dxcufgbs-dice-trails";
const FOLLOWER_ID = "dxcufgbs-token-follower";
const RIDEABLE_ID = "Rideable";

/** Their own Token HUD buttons, replaced by our entries while those are shown. */
const REPLACES = {
  lively: ".dxlt-hud",
  ride: '[data-action="mount"]'
};

/**
 * Entries for the token's menu, and selectors of HUD buttons they replace.
 * @param {Token} token
 * @param {object} [opts]
 * @param {TokenDocument[]} [opts.selected]  the user's selected tokens (default: the current selection)
 * @param {boolean} [opts.guest]             the user does not own the token: only Follow, Ride and other modules' entries
 * @returns {{entries: object[], replaces: string[]}}
 */
export function integrationEntries(token, { selected, guest = false } = {}) {
  const entries = [];
  const replaces = [];
  if (!token?.document) return { entries, replaces };

  const lively = guest ? null : attempt(() => livelyEntry(token), null, "lively");
  if (lively) { entries.push(lively); replaces.push(REPLACES.lively); }

  const trails = guest ? null : attempt(() => trailsEntry(token), null, "trails");
  if (trails) entries.push(trails);

  entries.push(...attempt(() => followEntries(token, selected), [], "follow"));

  const ride = attempt(() => rideEntry(token, selected), null, "ride");
  if (ride) { entries.push(ride); replaces.push(REPLACES.ride); }

  // The players' menu reuses the entries its admission check got for this right-click (same token and
  // selection), so the hook runs once per right-click and a Hooks.once provider still shows.
  const admitted = guest && guestAdmitted?.tokenId === token.document.id && guestAdmitted.selected === selected
    ? guestAdmitted.entries : null;
  entries.push(...(admitted ?? moduleEntries(token, { selected, guest })));
  return { entries, replaces };
}

/**
 * Entries any module adds through the hook `dxcufgbs-token-context-menu.entries`:
 *   Hooks.on("dxcufgbs-token-context-menu.entries", (token, entries, { guest, selected }) => {
 *     entries.push({ label: "Pick up", icon: "fa-solid fa-hand", run: () => ... });
 *   });
 * token: the right-clicked Token; guest: the user does not own it (a player's own menu on someone else's token);
 * selected: the TokenDocuments the user had selected before right-clicking. An entry needs a label and a run function;
 * icon is a Font Awesome class (default: a hand). A failing hook or run never breaks the menu.
 */
function moduleEntries(token, { selected, guest = false } = {}) {
  const list = [];
  attempt(() => Hooks.callAll(`${MODULE_ID}.entries`, token, list, { guest, selected: selected ?? (canvas.tokens?.controlled ?? []).map(t => t.document) }), null, "module");
  // Each entry on its own: one that throws (a getter) is left out, the others stay.
  return list.map(e => attempt(() => {
    if (!e || !e.label || typeof e.run !== "function") return null;
    const label = String(e.label), cls = String(e.icon || "fa-solid fa-hand");
    return { label, icon: () => faIcon(cls), run: () => call(() => e.run(), "module", "run") };
  }, null, "module")).filter(Boolean);
}

/** Other modules' entries from the last players'-menu admission check, kept for building that menu. */
let guestAdmitted = null;

/**
 * Whether a player who does not own the token still gets a menu for it (to follow or ride it, or another module's entry).
 * @param {TokenDocument[]} [selected]  the selection from before the right-click: the same one the menu is built with
 */
export function hasGuestEntries(token, selected) {
  guestAdmitted = null;
  if (!token?.document || token.document.isOwner) return false;
  // Follow and Ride need a token of the player's own to act; another module's entry decides that itself.
  const entries = moduleEntries(token, { selected, guest: true });
  guestAdmitted = { tokenId: token.document.id, selected, entries };
  if (entries.length > 0) return true;
  if (!ownTokens(token.document).length) return false;
  return attempt(() => !!(followApi() && canFollow(token.document)), false, "follow")
    || attempt(() => !!(rideApi() && isRideable(token.document)), false, "ride");
}

/**
 * For the debug recorder: which optional modules are active and whether their API looks usable
 * (the menu only adds their entries when it does). Booleans only.
 */
export function integrationStatus() {
  const active = id => !!game.modules?.get(id)?.active;
  const fn = (id, name) => typeof game.modules?.get(id)?.api?.[name] === "function";
  return {
    lively: { active: active(LIVELY_ID), apiOk: fn(LIVELY_ID, "open") },
    trails: { active: active(TRAILS_ID), apiOk: fn(TRAILS_ID, "open") },
    follower: { active: active(FOLLOWER_ID), apiOk: attempt(() => !!followApi(), false) },
    rideable: { active: active(RIDEABLE_ID), apiOk: attempt(() => !!rideApi(), false) }
  };
}

/** Failures of the optional integrations since this client loaded (counts and the last one). */
export const integrationErrors = { failed: 0, callFailed: 0, last: null };

/* -------------------------------------------- */
/*  Dxcufgb's lively tokens                     */
/* -------------------------------------------- */

function livelyEntry(token) {
  const mod = game.modules?.get(LIVELY_ID);
  if (!mod?.active || typeof mod.api?.open !== "function") return null;
  if (!token.document.isOwner) return null;
  let allowed = game.user.isGM;
  if (!allowed) {
    try { allowed = game.settings.get(LIVELY_ID, "playersCanUse"); } catch (_) { allowed = true; }
  }
  if (!allowed) return null;
  return {
    label: game.i18n.localize("DXTCM.Lively.Label"),
    icon: () => faIcon("fa-solid fa-ring"),
    run: () => {
      if (!token.controlled) token.control({ releaseOthers: false });
      call(() => mod.api.open(), "lively", "open");
    }
  };
}

/* -------------------------------------------- */
/*  Dxcufgb's damage dice trails                */
/* -------------------------------------------- */

/** The trails are the user's own (not the token's), so the entry is just a shortcut to the window. */
function trailsEntry(token) {
  const mod = game.modules?.get(TRAILS_ID);
  if (!mod?.active || typeof mod.api?.open !== "function") return null;
  if (!token.document.isOwner) return null;
  return {
    label: game.i18n.localize("DXTCM.Trails.Label"),
    icon: () => faIcon("fa-solid fa-dice-d20"),
    run: () => call(() => mod.api.open(), "trails", "open")
  };
}

/* -------------------------------------------- */
/*  Dxcufgb's token follower                    */
/* -------------------------------------------- */

/** The follower API, or null when the module is not installed or not active. */
function followApi() {
  const mod = game.modules?.get(FOLLOWER_ID);
  const api = mod?.active ? mod.api : null;
  if (typeof api?.follow !== "function" || typeof api?.stop !== "function") return null;
  return {
    follow: (doc, leader) => call(() => api.follow(doc, leader), "follow", "follow"),
    stop: doc => call(() => api.stop(doc), "follow", "stop")
  };
}

function leaderOf(doc) {
  return doc?.flags?.[FOLLOWER_ID]?.leader ?? null;
}

function follows(follower, leader) {
  const f = leaderOf(follower);
  return !!f && f.tokenId === leader.id && f.sceneId === leader.parent?.id;
}

/** GMs may follow any token; players the friendly tokens they can see (as Token Follower allows). */
function canFollow(doc) {
  if (game.user.isGM) return true;
  if (doc.hidden || doc.disposition !== CONST.TOKEN_DISPOSITIONS.FRIENDLY) return false;
  return doc.object?.visible === true;
}

function followEntries(token, selected) {
  const api = followApi();
  if (!api) return [];
  const leader = token.document;
  const entries = [];

  // The token itself follows someone: let its owner stop that.
  const own = leaderOf(leader);
  if (own && leader.isOwner) {
    entries.push({
      label: game.i18n.format("DXTCM.Follow.Stop", { name: own.name ?? "?" }),
      icon: () => faIcon("fa-solid fa-person-walking-arrow-loop-left"),
      active: () => true,
      run: () => api.stop(leader)
    });
  }

  if (!canFollow(leader)) return entries;
  const actors = actingTokens(leader, selected);
  if (!actors) return entries;

  const toggle = async docs => {
    if (docs.every(d => follows(d, leader))) {
      for (const d of docs) await api.stop(d);
    } else {
      for (const d of docs) if (!follows(d, leader)) await api.follow(d, leader);
    }
  };
  const label = game.i18n.localize("DXTCM.Follow.Label");
  const icon = () => faIcon("fa-solid fa-shoe-prints");

  if (actors.direct) {
    const all = actors.direct.every(d => follows(d, leader));
    entries.push({
      label: all ? game.i18n.localize("DXTCM.Follow.StopThis") : label,
      hint: names(actors.direct),
      icon, active: () => all,
      run: () => toggle(actors.direct)
    });
  } else {
    entries.push({
      label, icon,
      sub: {
        key: "dxtcm-follow",
        children: () => actors.choices.map(d => tokenChild(d, () => follows(d, leader), () => toggle([d])))
      }
    });
  }
  return entries;
}

/* -------------------------------------------- */
/*  Rideable                                    */
/* -------------------------------------------- */

/** The Rideable API, or null when the module is not installed or not active. */
function rideApi() {
  const mod = game.modules?.get(RIDEABLE_ID);
  if (!mod?.active) return null;
  const flags = mod.api?.RideableFlags;
  if (typeof flags?.TokenisRideable !== "function" || typeof flags.isRiddenby !== "function") return null;
  if (typeof game.Rideable?.ToggleMount !== "function") return null;
  return { flags, toggle: (riders, mount) => call(() => game.Rideable.ToggleMount(riders, mount), "ride", "toggle") };
}

/**
 * Whether the token is marked as rideable in its token settings (or, in PF2e, has the
 * "rideable" trait when Rideable is set to use it). Not Rideable's own TokenisRideable: that
 * also counts every unmarked token while its "Tokens rideable by default" setting is on (its
 * default), which put Ride on every token.
 */
function isRideable(doc) {
  if (doc?.flags?.[RIDEABLE_ID]?.issetRideableFlag === true) return true;
  return hasRideableTrait(doc);
}

function hasRideableTrait(doc) {
  if (game.system?.id !== "pf2e") return false;
  try { if (!game.settings.get(RIDEABLE_ID, "RideableTag")) return false; } catch (_) { return false; }
  const traits = doc?.actor?.system?.traits?.value;
  return Array.isArray(traits) && traits.some(t => String(t).includes("rideable"));
}

function rides(rider, mount, api) {
  try { return !!api.flags.isRiddenby(mount, rider); } catch (_) { return false; }
}

function rideEntry(token, selected) {
  const api = rideApi();
  const mount = token.document;
  if (!api || !isRideable(mount)) return null;
  const actors = actingTokens(mount, selected);
  if (!actors) return null;

  const toggle = docs => api.toggle(docs, mount);
  const icon = () => faIcon("fa-solid fa-horse-head");

  if (actors.direct) {
    const all = actors.direct.every(d => rides(d, mount, api));
    return {
      label: game.i18n.localize(all ? "DXTCM.Ride.Dismount" : "DXTCM.Ride.Label"),
      hint: names(actors.direct),
      icon, active: () => all,
      run: () => toggle(actors.direct)
    };
  }
  return {
    label: game.i18n.localize("DXTCM.Ride.Label"), icon,
    sub: {
      key: "dxtcm-ride",
      children: () => actors.choices.map(d => tokenChild(d, () => rides(d, mount, api), () => toggle([d])))
    }
  };
}

/* -------------------------------------------- */
/*  Helpers                                     */
/* -------------------------------------------- */

/** fn(), or fallback when it throws: an optional module must never break the menu. */
function attempt(fn, fallback, integration = null) {
  try { return fn() ?? fallback; } catch (err) {
    integrationErrors.failed++;
    integrationErrors.last = integration ? `${integration}.failed` : "failed";
    crumb("integration.fail", { integration, error: errorName(err) });
    console.warn("dxcufgbs-token-context-menu | integration failed", err);
    return fallback;
  }
}

/** Runs a call into another module, logging instead of throwing when it fails. */
async function call(fn, integration, op) {
  crumb("integration.call", { integration, op });
  try { return await fn(); } catch (err) {
    integrationErrors.callFailed++;
    integrationErrors.last = `${integration}.${op}`;
    crumb("integration.callFailed", { integration, op, error: errorName(err) });
    console.error("dxcufgbs-token-context-menu | integration call failed", err);
    ui.notifications?.error(game.i18n.localize("DXTCM.Integration.Failed"));
  }
}

/** The user's own tokens on the target's scene, other than the target, nearest first. */
function ownTokens(target) {
  const scene = target.parent;
  if (!scene) return [];
  const c = centre(target);
  return scene.tokens
    .filter(d => d.id !== target.id && d.isOwner)
    .map(d => ({ d, dist: Math.hypot(centre(d).x - c.x, centre(d).y - c.y) }))
    .sort((a, b) => a.dist - b.dist)
    .map(e => e.d);
}

/**
 * The tokens that would follow / ride the target: {direct: docs} when it is clear which,
 * {choices: docs} to let the user pick, or null when the user has no token to use.
 */
function actingTokens(target, selection) {
  selection ??= (canvas.tokens?.controlled ?? []).map(t => t.document);
  const selected = selection.filter(d => d && d.id !== target.id && d.isOwner && d.parent === target.parent);
  if (selected.length) return { direct: selected };
  const owned = ownTokens(target);
  if (!owned.length) return null;
  const character = game.user.character;
  const mine = character ? owned.filter(d => d.actorId === character.id) : [];
  if (mine.length) return { direct: mine };
  if (owned.length === 1) return { direct: owned };
  return { choices: owned };
}

function centre(doc) {
  const size = doc.parent?.grid?.size ?? 100;
  return { x: doc.x + (doc.width * size) / 2, y: doc.y + (doc.height * size) / 2 };
}

function names(docs) {
  const list = docs.map(d => d.name);
  return list.slice(0, 3).join(", ") + (list.length > 3 ? ", …" : "");
}

function tokenChild(doc, isActive, run) {
  return {
    label: doc.name,
    icon: () => {
      const img = document.createElement("img");
      img.src = doc.texture?.src || CONST.DEFAULT_TOKEN;
      img.alt = "";
      return img;
    },
    isActive,
    run: () => run()
  };
}

function faIcon(cls) {
  const i = document.createElement("i");
  i.className = cls;
  return i;
}
