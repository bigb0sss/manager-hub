// The one place a person's color is decided. Used by the browser (lib.js) and the server (share page).
const HUES = 8;
const SLOTS = HUES * 2; // 8 hues solid, then the same 8 striped, so no two people look the same

/**
 * people: [{ id, archived }] -> Map(id -> class names). The color follows the person, not their position or load:
 * it comes from the id, so filtering, sorting and adding people never repaint anyone already on the team.
 */
export function assignPersonColors(people) {
  const taken = new Set();
  const out = new Map();
  const order = [...people].sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || a.id - b.id);
  for (const p of order) {
    let slot = (p.id - 1) % SLOTS;
    if (taken.size < SLOTS) while (taken.has(slot)) slot = (slot + 1) % SLOTS;
    taken.add(slot);
    out.set(p.id, `who who-${(slot % HUES) + 1}${slot >= HUES ? ' who-striped' : ''}`);
  }
  return out;
}
