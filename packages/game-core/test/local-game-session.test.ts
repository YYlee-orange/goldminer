import { describe, expect, it } from "vitest";
import { PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import { LocalGameSession } from "../src/index.js";
import { Deployment } from "../src/deployment.js";
import { Wallet, otherPlayer, stock } from "../src/economy.js";
import { guessUntilWinner } from "../src/guess.js";
import { HookController } from "../src/hook.js";
import { generateMine } from "../src/mining-world.js";
import type { PlayerId } from "@duel-miner/protocol";

const { map, turn, hook } = PROTOTYPE_ONLY;

function next(session: LocalGameSession) {
  session.advance(session.getSnapshot().remainingSeconds);
  return session.getSnapshot();
}

function start(seed = 21): LocalGameSession {
  const session = new LocalGameSession(seed);
  expect(session.dispatch({ type: "start_match", playerId: "p1" })).toBe(true);
  return session;
}

function throughShops(session: LocalGameSession): void {
  expect(session.getSnapshot().phase).toBe("mining_shop");
  expect(session.dispatch({ type: "end_shop", playerId: "p1" })).toBe(true);
  expect(session.getSnapshot().phase).toBe("mining_shop");
  expect(session.dispatch({ type: "launch_hook", playerId: "p1" })).toBe(true);
  expect(session.dispatch({ type: "end_shop", playerId: "p2" })).toBe(true);
  expect(session.getSnapshot().phase).toBe("obstacle_shop");
  expect(next(session).phase).toBe("round_setup");
}

function completeNoShotTurn(session: LocalGameSession): void {
  expect(session.getSnapshot().phase).toBe("obstacle_deployment");
  expect(next(session).phase).toBe("mining");
  expect(next(session).phase).toBe("turn_result");
}

function normalRounds(session: LocalGameSession): void {
  const seeds = new Set<number>();
  for (let round = 1; round <= 3; round++) {
    const guess = next(session);
    expect(guess.guess?.winner).toBe(guess.miner);
    const first = next(session);
    seeds.add(first.world.seed);
    expect(first.turn).toBe(1);
    expect(first.round).toBe(round);
    completeNoShotTurn(session);
    expect(next(session).phase).toBe("role_switch");
    const second = next(session);
    seeds.add(second.world.seed);
    expect(second.miner).toBe(otherPlayer(first.miner));
    expect(second.turn).toBe(2);
    completeNoShotTurn(session);
    expect(next(session).phase).toBe("round_result");
    next(session);
    if (round < 3) throughShops(session);
  }
  expect(seeds.size).toBe(6);
}

function collectFirst(session: LocalGameSession, stopEarly = false): number {
  const view = session.getSnapshot();
  expect(view.phase).toBe("mining");
  const item = view.world.items
    .filter((candidate) => candidate.value >= 100 && Math.abs(candidate.x - map.width / 2) <= hook.travel)
    .sort((a, b) => a.y - b.y)[0];
  expect(item).toBeDefined();
  let angle = view.world.hooks[view.miner]!.angle;
  for (let i = 0; i < 400 && Math.abs(angle) > .02; i++) {
    session.advance(.01);
    angle = session.getSnapshot().world.hooks[view.miner]!.angle;
  }
  const x = item.x + Math.tan(angle) * (item.y - map.surfaceY);
  expect(session.dispatch({ type: "move_miner", playerId: view.miner, x })).toBe(true);
  expect(session.dispatch({ type: "launch_hook", playerId: view.miner })).toBe(true);
  expect(session.dispatch({ type: "move_miner", playerId: view.miner, x: 0 })).toBe(false);
  if (stopEarly) {
    for (let i = 0; i < 150 && session.getSnapshot().world.hooks[view.miner]?.carrying === null; i++) {
      session.advance(.01);
    }
    const grabbed = session.getSnapshot();
    expect(grabbed.world.hooks[view.miner]?.carrying).not.toBeNull();
    expect(grabbed.turnEarnings).toBe(0);
  }
  session.advance(12);
  const earned = session.getSnapshot().turnEarnings;
  if (view.overtime) expect(earned).toBe(item.value * 2);
  return earned;
}

describe("P2 match", () => {
  it("starts from one immutable snapshot and draws fourteen non-passive items independently for each player", () => {
    const session = start();
    const snapshot = session.getSnapshot();
    expect(snapshot.phase).toBe("round_setup");
    expect(session.getSnapshot()).toBe(snapshot);
    expect(Object.isFrozen(snapshot.players.p1.inventory)).toBe(true);
    for (const id of ["p1", "p2"] as const) {
      expect(snapshot.players[id].cash).toBe(0);
      expect(snapshot.players[id].inventory.reduce((sum, item) => sum + item.quantity, 0)).toBe(14);
      expect(snapshot.players[id].inventory.every(({ itemId }) => !catalog[itemId].passive && catalog[itemId].mode !== "next_turn")).toBe(true);
    }
  });

  it("rerolls a tied guess before assigning the first miner", () => {
    const rolls = [.1, .1, .4, .1];
    expect(guessUntilWinner(() => rolls.shift()!)).toEqual({ p1: "paper", p2: "rock", winner: "p1" });
  });

  it("runs six separate regular turns, two sets of shops and a cash-tied overtime", () => {
    const session = start();
    normalRounds(session);
    expect(session.getSnapshot().phase).toBe("overtime");
    expect(next(session).phase).toBe("round_setup");
    next(session);
    const first = next(session);
    const miner = first.miner;

    expect(session.dispatch({ type: "begin_mining", playerId: miner })).toBe(false);
    expect(next(session).remainingSeconds).toBe(turn.miningSeconds / 2);
    const earned = collectFirst(session, true);
    expect(session.getSnapshot().players[miner].cash).toBe(0);
    expect(next(session).players[miner].cash).toBe(earned);
    next(session);
    expect(next(session).miner).toBe(otherPlayer(miner));
    completeNoShotTurn(session);
    next(session);
    const result = next(session);
    expect(result.phase).toBe("match_result");
    expect(result.winner).toBe(miner);
    expect(result.tieBreak).toBeNull();
  });

  it("settles a remaining tie after overtime via a decisive guess", () => {
    const session = start(19);
    session.advance(10_000);
    const result = session.getSnapshot();
    expect(result.phase).toBe("match_result");
    expect(result.overtime).toBe(true);
    expect(result.players.p1.cash).toBe(result.players.p2.cash);
    expect(result.tieBreak?.p1).not.toBe(result.tieBreak?.p2);
    expect(result.winner).toBe(result.tieBreak?.winner);
  });

  it("displays independent offers and permits an affordable purchase after one side is ready", () => {
    const session = start(0);
    next(session);
    const first = next(session);
    const miner = first.miner;
    expect(session.dispatch({ type: "begin_mining", playerId: otherPlayer(miner) })).toBe(true);
    expect(session.dispatch({ type: "launch_hook", playerId: otherPlayer(miner) })).toBe(false);
    expect(session.dispatch({ type: "move_miner", playerId: otherPlayer(miner), x: 0 })).toBe(false);
    expect(session.dispatch({ type: "move_miner", playerId: miner, x: -1000 })).toBe(true);
    expect(session.getSnapshot().world.hooks[miner]?.x).toBe(map.width / 2 - hook.travel);
    expect(collectFirst(session)).toBeGreaterThan(0);
    next(session);
    next(session);
    next(session);
    completeNoShotTurn(session);
    next(session);
    next(session);
    const shop = next(session);
    expect(shop.phase).toBe("obstacle_shop");
    expect(shop.offers.p1).not.toEqual(shop.offers.p2);
    const rival = otherPlayer(miner);
    for (let remaining = PROTOTYPE_ONLY.shop.refreshes; remaining > 0; remaining--) {
      expect(session.dispatch({ type: "refresh_shop", playerId: rival })).toBe(true);
      expect(session.getSnapshot().shopRefreshes[rival]).toBe(remaining - 1);
    }
    expect(session.dispatch({ type: "refresh_shop", playerId: rival })).toBe(false);
    const rivalStock = session.getSnapshot().offers[rival];
    const offer = shop.offers[miner].find((entry) => entry.price <= shop.players[miner].cash);
    expect(offer).toBeDefined();
    session.dispatch({ type: "end_shop", playerId: miner });
    expect(session.dispatch({ type: "buy_offer", playerId: miner, offerId: offer!.id })).toBe(true);
    expect(session.dispatch({ type: "buy_offer", playerId: miner, offerId: offer!.id })).toBe(false);
    expect(session.dispatch({ type: "buy_offer", playerId: otherPlayer(miner), offerId: offer!.id })).toBe(false);
    const after = session.getSnapshot();
    expect(after.players[miner].cash).toBe(shop.players[miner].cash - offer!.price);
    expect(after.offers[rival]).toEqual(rivalStock);
    const beforeCount = shop.players[miner].inventory.find((i) => i.itemId === offer!.itemId)?.quantity ?? 0;
    expect(after.players[miner].inventory.find((i) => i.itemId === offer!.itemId)?.quantity).toBe(beforeCount + 1);
    session.dispatch({ type: "end_shop", playerId: otherPlayer(miner) });
    expect(session.getSnapshot().players[miner]).toMatchObject({ cash: after.players[miner].cash, inventory: after.players[miner].inventory });
    session.advance(10_000);
    expect(session.getSnapshot()).toMatchObject({ phase: "match_result", winner: miner, overtime: false });
  });

  it("stops a carrying hook at the deadline without crediting that object", () => {
    let tested: LocalGameSession | undefined;
    const carryWindow = .22;
    for (let seed = 0; seed < 100 && !tested; seed++) {
      const session = start(seed);
      next(session);
      next(session);
      next(session);
      const { miner } = session.getSnapshot();
      session.advance(turn.miningSeconds - carryWindow);
      session.dispatch({ type: "launch_hook", playerId: miner });
      session.advance(.18);
      if (session.getSnapshot().world.hooks[miner]?.carrying !== null) tested = session;
    }
    expect(tested).toBeDefined();
    const before = tested!.getSnapshot();
    const after = next(tested!);
    expect(after.world.hooks[before.miner]).toMatchObject({ phase: "idle", carrying: null });
    expect(after.world.items).toHaveLength(before.world.items.length);
    expect(after.players[before.miner].cash).toBe(0);
  });
});

it("sells the watch and rod in mining shops without granting them at match start", () => {
  const session = start(40);
  const queuedItems = ["pocket_watch", "lightning_rod"];
  for (const { inventory } of Object.values(session.getSnapshot().players)) {
    expect(inventory.some(({ itemId }) => queuedItems.includes(itemId))).toBe(false);
  }
  const allMiningOffers = stock(() => 0, 29, true);
  expect(allMiningOffers.map(({ itemId }) => itemId)).toEqual(expect.arrayContaining(queuedItems));
  next(session);
  next(session);
  expect(next(session).remainingSeconds).toBe(turn.miningSeconds);
});

describe("P2 deployment", () => {
  it("previews a drag without consuming stock and uses normal settlement when testing skips a phase", () => {
    const session = Array.from({ length: 18 }, (_, seed) => start(seed)).find((candidate) => {
      candidate.dispatch({ type: "test_skip_phase", playerId: "p1" });
      candidate.dispatch({ type: "test_skip_phase", playerId: "p1" });
      return candidate.canPlaceObstacle(otherPlayer(candidate.getSnapshot().miner), "cursed_coin", 36, 380);
    })!;
    expect(session).toBeDefined();
    const skip = () => expect(session.dispatch({ type: "test_skip_phase", playerId: "p1" })).toBe(true);
    const deployment = session.getSnapshot();
    expect(deployment.phase).toBe("obstacle_deployment");
    const miner = deployment.miner;
    const rival = otherPlayer(miner);
    const initial = deployment.players[rival].inventory.find((item) => item.itemId === "cursed_coin")!.quantity;
    expect(session.canPlaceObstacle(miner, "cursed_coin", 36, 380)).toBe(false);
    expect(session.canPlaceObstacle(rival, "cursed_coin", 1, 380)).toBe(false);
    expect(session.canPlaceObstacle(rival, "cursed_coin", 36, 380)).toBe(true);
    expect(session.getSnapshot()).toBe(deployment);
    expect(session.dispatch({ type: "launch_hook", playerId: miner })).toBe(false);
    session.advance(.25);
    const swinging = session.getSnapshot().world.hooks[miner]!;
    expect(swinging.phase).toBe("swinging");
    expect(swinging.angle).not.toBe(deployment.world.hooks[miner]!.angle);
    expect(session.dispatch({ type: "place_obstacle", playerId: rival, itemId: "cursed_coin", x: 36, y: 380 })).toBe(true);
    expect(session.getSnapshot().players[rival].inventory.find((item) => item.itemId === "cursed_coin")?.reserved).toBe(1);
    skip();
    expect(session.getSnapshot().remainingSeconds).toBe(turn.miningSeconds);
    expect(session.getSnapshot().world.hooks[miner]!.angle).toBe(swinging.angle);
    expect(session.getSnapshot().players[rival].inventory.find((item) => item.itemId === "cursed_coin")?.quantity ?? 0).toBe(initial - 1);
    session.dispatch({ type: "launch_hook", playerId: miner });
    skip();
    expect(session.getSnapshot()).toMatchObject({ phase: "turn_result", turnEarnings: 0, world: { hooks: { [miner]: { phase: "idle" } } } });
    for (let step = 0; step < 6; step++) skip();
    expect(session.getSnapshot().phase).toBe("mining_shop");
    skip();
    expect(session.getSnapshot().phase).toBe("obstacle_shop");
    skip();
    expect(session.getSnapshot()).toMatchObject({ phase: "round_setup", round: 2 });
  });

  it("reserves inventory, checks bounds and overlap, and commits the special bag once", () => {
    const initial = ["empty_lucky_bag", "cursed_coin", "rock", "rock", "pig", "pig", "bone"];
    const wallet = new Wallet();
    for (const item of initial) wallet.add(item);
    const deployment = new Deployment();
    const objects: ReturnType<typeof generateMine> = [];

    expect(deployment.place(objects, wallet, "rock", -50, 300)).toBe(false);
    expect(deployment.place(objects, wallet, "empty_lucky_bag", 455.5, 230.3)).toBe(true);
    expect(deployment.place(objects, wallet, "rock", 457.5, 233.5)).toBe(false);
    expect(deployment.place(objects, wallet, "cursed_coin", 457.5, 233.5)).toBe(true);
    expect(deployment.place(objects, wallet, "cursed_coin", 560, 270)).toBe(false);
    expect(wallet.count("empty_lucky_bag")).toBe(1);
    expect(wallet.count("cursed_coin")).toBe(1);
    expect(wallet.snapshot("saboteur", deployment.reserved).inventory[0]).toMatchObject({ quantity: 0, reserved: 1 });
    expect(objects).toHaveLength(1);
    expect(objects[0]).toMatchObject({ kind: "cursed_lucky_bag", itemId: "cursed_coin", x: 455.5, y: 230.3 });
    deployment.commit(wallet);
    deployment.commit(wallet);
    expect(wallet.count("empty_lucky_bag")).toBe(0);
    expect(wallet.count("cursed_coin")).toBe(0);
    expect(wallet.count("rock")).toBe(2);
  });

  it("uses reproducible, spaced field coordinates", () => {
    const items = generateMine(22);
    expect(items).toHaveLength(map.itemCount + map.hazards.length);
    for (const kind of map.hazards) expect(items.filter((item) => item.kind === kind)).toHaveLength(1);
    expect(generateMine(22)).toEqual(items);
    expect(generateMine(23)).not.toEqual(items);
    expect(items.some((item) => item.kind === "bone" && item.itemId === "skull")).toBe(true);
    expect(items.some((item) => item.kind === "bone" && !item.itemId)).toBe(true);
    for (const item of items) {
      const depth = item.y - map.surfaceY;
      const offset = Math.max(0, Math.abs(item.x - map.width / 2) - hook.travel);
      expect(Math.atan2(offset, depth)).toBeLessThanOrEqual(hook.swingArc);
      expect(Math.hypot(offset, depth)).toBeLessThanOrEqual(hook.maxLength);
    }
    for (const [index, item] of items.entries()) {
      expect(item.x - item.radius).toBeGreaterThanOrEqual(0);
      expect(item.y + item.radius).toBeLessThanOrEqual(map.height);
      for (const other of items.slice(index + 1)) {
        expect(Math.hypot(other.x - item.x, other.y - item.y)).toBeGreaterThan(item.radius + other.radius);
      }
    }
  });

  it("spawns all mineral sizes and retrieves them at the specified ratios", () => {
    const fields = Array.from({ length: 12 }, (_, seed) => generateMine(seed)).flat();
    const variants = [
      ["diamond", PROTOTYPE_ONLY.items.diamond, 1, 1],
      ["rock", PROTOTYPE_ONLY.mineralSizes.rock[0], 1, 2 / 3],
      ["rock", PROTOTYPE_ONLY.mineralSizes.rock[1], 1.75, 1 / 3],
      ["gold", PROTOTYPE_ONLY.mineralSizes.gold[0], 1, 1],
      ["gold", PROTOTYPE_ONLY.mineralSizes.gold[1], 1.75, 2 / 3],
      ["gold", PROTOTYPE_ONLY.mineralSizes.gold[2], 2.5, 1 / 4],
      ["gold", PROTOTYPE_ONLY.mineralSizes.gold[3], 3.1, 1 / 6],
      ["rock", PROTOTYPE_ONLY.mineralSizes.rock[2], 2.5, 1 / 5],
    ] as const;
    for (const kind of ["diamond", "emerald", "ruby"] as const) {
      const gems = fields.filter((item) => item.kind === kind);
      expect(gems.length).toBeGreaterThan(0);
      expect(new Set(gems.map((gem) => gem.radius))).toEqual(new Set([PROTOTYPE_ONLY.items.diamond.radius]));
    }
    for (const kind of ["gold", "rock", "bone", "skull"] as const) {
      const prices = [...new Map(fields.filter((item) => (item.itemId ?? item.kind) === kind)
        .map((item) => [item.radius, item.value])).entries()].sort(([a], [b]) => a - b);
      expect(prices.length).toBeGreaterThan(1);
      for (let tier = 1; tier < prices.length; tier++) expect(prices[tier][1]).toBeGreaterThan(prices[tier - 1][1]);
    }
    const diamondSpeed = hook.returnSpeed / (1 + PROTOTYPE_ONLY.items.diamond.weight * hook.weightFactor);
    for (const [kind, variant, size, speed] of variants) {
      expect(variant.radius / PROTOTYPE_ONLY.items.diamond.radius).toBeCloseTo(size);
      expect(fields.some((item) => item.kind === kind && item.radius === variant.radius && item.weight === variant.weight)).toBe(true);
      const claw = new HookController();
      const load = [{ ...variant, id: 0, kind, x: map.width / 2, y: map.surfaceY + 200, carried: false }];
      claw.begin();
      claw.launch();
      const contact = claw.contactDelay(load, 2);
      claw.advance(load, contact + hook.gripSeconds + .01);
      expect(claw.getSnapshot().phase).toBe("returning");
      const before = claw.getSnapshot().length;
      claw.advance(load, .1);
      expect((before - claw.getSnapshot().length) / .1 / diamondSpeed).toBeCloseTo(speed);
    }
  });
});

