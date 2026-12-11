import { playerIds, type GameSnapshot, type MatchEvent, type MineObjectSnapshot, type PlayerId } from "@duel-miner/protocol";

function obscure(item: MineObjectSnapshot): MineObjectSnapshot {
  if (item.kind.endsWith("lucky_bag")) {
    return { ...item, kind: "lucky_bag", itemId: undefined, weight: 0, value: 0 };
  }
  if (item.appearance) {
    return { ...item, kind: item.appearance, appearance: undefined, itemId: undefined, weight: 0, value: 0 };
  }
  return item;
}

export const opponent = (player: PlayerId): PlayerId => player === "p1" ? "p2" : "p1";

export function playerView(state: GameSnapshot, viewer: PlayerId, mapRevision: number): GameSnapshot {
  const peer = opponent(viewer);
  const miner = viewer === state.miner;
  const items = state.world.items
    .filter((item) => !miner || (state.phase !== "obstacle_deployment" && item.kind !== "small_mine"))
    .map((item) => miner ? obscure(item) : item);
  const visibleIds = new Set(items.map(({ id }) => id));
  return {
    ...state,
    players: { ...state.players, [peer]: { role: state.players[peer].role, cash: state.players[peer].cash, inventory: [] } },
    offers: { ...state.offers, [peer]: [] },
    shopRefreshes: { ...state.shopRefreshes, [peer]: 0 },
    world: { ...state.world, seed: mapRevision, items, placementEffects: miner ? undefined : state.world.placementEffects },
    effects: state.effects && {
      ...state.effects,
      fields: miner ? state.effects.fields : state.effects.fields.filter(({ kind }) => kind !== "radar" && kind !== "smoke"),
      revealed: miner ? state.effects.revealed.filter(({ id }) => visibleIds.has(id)) : [],
      flash: miner ? state.effects.flash : null,
    },
  };
}

export function stateEvents(previous: GameSnapshot | undefined, next: GameSnapshot, forfeit: boolean): MatchEvent[] {
  const events: MatchEvent[] = [];
  if (previous?.phase !== next.phase) {
    events.push({ type: "phase", phase: next.phase });
    if (next.phase === "turn_result") events.push({ type: "settlement", player: next.miner, earned: next.turnEarnings });
    if (next.phase === "match_result" && next.winner) events.push({ type: "finish", winner: next.winner, forfeit });
  }
  if (previous?.world.seed !== next.world.seed) events.push({ type: "map", revision: next.world.seed });
  for (const player of playerIds) {
    const cash = next.players[player].cash;
    const before = previous?.world.hooks[player];
    const after = next.world.hooks[player];
    if (previous?.players[player].cash !== cash) events.push({ type: "cash", player, cash });
    if (after && before?.phase !== after.phase) events.push({ type: "hook", player, phase: after.phase });
    if (previous?.phase !== next.phase) continue;
    for (const objectId of after?.carriedIds ?? []) {
      if (!before?.carriedIds.includes(objectId) && next.world.items.some(({ id }) => id === objectId)) {
        events.push({ type: next.phase === "mining_shop" ? "claim" : "grab", player, objectId });
      }
    }
    if (next.phase !== "mining_shop") continue;
    for (const objectId of before?.carriedIds ?? []) {
      if (after?.carriedIds.includes(objectId)) continue;
      if (next.world.items.some(({ id }) => id === objectId)) events.push({ type: "drop", player, objectId });
      else {
        const purchased = previous.world.items.find(({ id }) => id === objectId);
        if (purchased?.itemId && cash < previous.players[player].cash) {
          events.push({ type: "purchase", player, itemId: purchased.itemId, price: purchased.value });
        }
      }
    }
  }
  return events;
}
