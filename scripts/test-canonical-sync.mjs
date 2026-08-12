/**
 * Quick regression: admin-created stations must survive syncCanonicalStations.
 * Run: node --experimental-strip-types scripts/test-canonical-sync.mjs
 * (Uses a minimal reimplementation of the keep-non-canonical rule.)
 */

function syncCanonicalStationsKeepCustom(state, canonicalNames) {
  const canonicalByName = new Map(
    canonicalNames.map((n) => [n.trim().toLowerCase(), n]),
  );
  let changed = false;
  for (const station of state.stations) {
    const key = station.name.trim().toLowerCase();
    if (!canonicalByName.has(key)) continue;
    canonicalByName.delete(key);
  }
  for (const name of canonicalByName.values()) {
    state.stations.push({ id: state.nextStationId++, name });
    changed = true;
  }
  return changed;
}

function syncCanonicalStationsOldDrop(state, canonicalNames) {
  const canonicalByName = new Map(
    canonicalNames.map((n) => [n.trim().toLowerCase(), n]),
  );
  let changed = false;
  const kept = [];
  for (const station of state.stations) {
    const key = station.name.trim().toLowerCase();
    if (!canonicalByName.has(key)) {
      changed = true;
      continue;
    }
    kept.push(station);
    canonicalByName.delete(key);
  }
  state.stations = kept;
  for (const name of canonicalByName.values()) {
    state.stations.push({ id: state.nextStationId++, name });
    changed = true;
  }
  return changed;
}

const canonical = ["Agadir 01", "Aourir 01"];
const base = {
  stations: [
    { id: 1, name: "Agadir 01" },
    { id: 2, name: "Custom Plant" },
  ],
  nextStationId: 3,
};

const oldState = structuredClone(base);
syncCanonicalStationsOldDrop(oldState, canonical);
const newState = structuredClone(base);
syncCanonicalStationsKeepCustom(newState, canonical);

const oldKeptCustom = oldState.stations.some((s) => s.name === "Custom Plant");
const newKeptCustom = newState.stations.some((s) => s.name === "Custom Plant");
const newHasAourir = newState.stations.some((s) => s.name === "Aourir 01");

console.log(
  JSON.stringify({
    oldKeptCustom,
    newKeptCustom,
    newHasAourir,
    pass: !oldKeptCustom && newKeptCustom && newHasAourir,
  }),
);
if (!(!oldKeptCustom && newKeptCustom && newHasAourir)) process.exit(1);
