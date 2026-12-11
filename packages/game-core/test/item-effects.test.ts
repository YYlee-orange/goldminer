import { describe, expect, it } from "vitest";
import { EFFECT_RULES, PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import type { MineKind } from "@duel-miner/protocol";
import { Deployment } from "../src/deployment.js";
import { Wallet } from "../src/economy.js";
import { FieldEffects } from "../src/field-effects.js";
import { HookController } from "../src/hook.js";
import { MiningBuffs } from "../src/mining-buffs.js";
import type { MineObject } from "../src/mining-world.js";
import { TurnEffects } from "../src/turn-effects.js";

const config = PROTOTYPE_ONLY.effects;
const center = PROTOTYPE_ONLY.map.width / 2;
const physics = PROTOTYPE_ONLY.hook;

function contactTime(item: MineObject): number {
  return (item.y - PROTOTYPE_ONLY.map.surfaceY - item.radius - physics.radius - physics.restLength) / physics.extensionSpeed;
}

function object(kind: MineKind, id = 0, y = 292, x = center): MineObject {
  const item = kind === "gold" || kind === "rock" || kind === "diamond" ? PROTOTYPE_ONLY.items[kind]
    : catalog[kind]?.placement ?? { radius: 19, weight: 1.15, value: kind === "cursed_lucky_bag" ? 180 : 0 };
  return { ...item, id, kind, x, y, carried: false };
}

function fixture(objects: MineObject[] = [], minerItems: string[] = [], rivalItems: string[] = []) {
  const miner = new Wallet();
  const rival = new Wallet();
  minerItems.forEach((id) => miner.add(id));
  rivalItems.forEach((id) => rival.add(id));
  const hook = new HookController();
  hook.begin();
  const turn = new TurnEffects(objects, hook, miner, () => .4);
  const step = (seconds: number) => {
    let total = 0;
    while (seconds > 0) {
      const time = Math.min(seconds, config.step);
      total += turn.advance(time).earned;
      seconds -= time;
    }
    return total;
  };
  return { turn, hook, miner, rival, step };
}

describe("P3 turn items", () => {
  it("registers 28 items and stacks each collection book additively", () => {
    expect(Object.keys(catalog)).toHaveLength(28);
    expect(catalog.eel_nest).toBeUndefined();
    for (const [category, total] of [["mining", 11], ["fixed", 9], ["instant", 8]] as const) {
      expect(Object.values(catalog).filter((entry) => entry.category === category)).toHaveLength(total);
    }
    const { miner } = fixture([], ["stone_collection_book", "stone_collection_book", "diamond_collection_book", "diamond_collection_book"]);
    const buffs = new MiningBuffs();
    expect(buffs.value(object("rock"), miner)).toBe(75);
    expect(buffs.value(object("diamond"), miner)).toBe(520);
    expect(miner.count("stone_collection_book")).toBe(2);
  });

  it("draws the improved lucky bag reward only from a natural bag and applies the later coin penalty", () => {
    const wallet = new Wallet();
    const buffs = new MiningBuffs();
    const natural = object("lucky_bag");
    expect(buffs.reward(natural, wallet, () => .4).value).toBe(config.lucky.reward);
    buffs.arm("lucky_clover");
    expect(buffs.reward(object("empty_lucky_bag"), wallet, () => { throw Error("empty bag must not roll"); }).value).toBe(0);
    expect(buffs.reward(natural, wallet, () => .4).value).toBe(0);
    const rewardPool = Object.keys(catalog).filter((id) => !catalog[id].passive && catalog[id].mode !== "next_turn");
    expect(wallet.count(rewardPool[Math.floor(.4 * rewardPool.length)])).toBe(1);
    const special = object("cursed_lucky_bag");
    expect(buffs.reward(special, wallet, () => { throw Error("special bag must not roll"); })).toEqual({ value: 180, penalty: 0 });
    expect(buffs.reward(object("gold"), wallet, () => 0)).toEqual({ value: 100, penalty: 8 });
  });

  it("activates one watch and rod when mining starts and keeps duplicate copies for a later turn", () => {
    const { turn, miner, rival, hook } = fixture([], ["pocket_watch", "pocket_watch", "lightning_rod"], ["lightning_potion"]);
    expect(miner.count("pocket_watch")).toBe(2);
    expect(turn.begin()).toBe(10);
    expect(miner.count("pocket_watch")).toBe(1);
    expect(miner.count("lightning_rod")).toBe(0);
    expect(turn.use("lightning_potion", rival, false)).toBe(true);
    expect(turn.snapshot().disabledSeconds).toBe(0);
    expect(turn.launch()).toBe(true);
    expect(hook.getSnapshot().phase).toBe("extending");
  });

  it("drops cargo at its current site on lightning, prevents launches for three seconds and then unlocks", () => {
    const cargo = object("gold", 0, 225);
    const { turn, hook, rival, step } = fixture([cargo], [], ["lightning_potion"]);
    expect(turn.launch()).toBe(true);
    step(.28);
    expect(hook.getSnapshot().carrying).toBe(0);
    const { x, y } = cargo;
    turn.use("lightning_potion", rival, false);
    expect(turn.snapshot().disabledSeconds).toBe(EFFECT_RULES.lightningSeconds);
    expect(cargo).toMatchObject({ x, y, carried: false });
    step(2.8);
    expect(cargo).toMatchObject({ x, y });
    expect(turn.launch()).toBe(false);
    step(.22);
    expect(turn.launch()).toBe(true);
  });

  it("paints only the intended mineral and transforms its true type, appearance, value and weight", () => {
    const natural = object("rock");
    const gold = object("gold", 1, 440);
    const items = [natural, gold];
    const { turn, miner, rival, step, hook } = fixture(items, ["transmutation_hook"], ["gold_paint", "gray_paint"]);
    const deploy = new Deployment();
    expect(deploy.place(items, rival, "gold_paint", natural.x, natural.y)).toBe(true);
    expect(deploy.place(items, rival, "gray_paint", gold.x, gold.y)).toBe(true);
    expect(deploy.effects().map(({ x, y, kind }) => ({ x, y, kind }))).toEqual([
      { x: natural.x, y: natural.y, kind: "magic" },
      { x: gold.x, y: gold.y, kind: "magic" },
    ]);
    expect(deploy.place(items, rival, "gold_paint", natural.x, natural.y)).toBe(false);
    expect(deploy.effects()).toHaveLength(2);
    deploy.advance(config.transformationSeconds);
    expect(deploy.effects()).toHaveLength(0);
    expect(items[0]).toMatchObject({ kind: "rock", appearance: "gold" });
    expect(items[1]).toMatchObject({ kind: "gold", appearance: "rock" });
    expect(turn.use("transmutation_hook", miner, true)).toBe(true);
    turn.launch();
    step(contactTime(items[0]) + .02);
    expect(hook.getSnapshot().carrying).toBe(0);
    const { radius, weight, value } = PROTOTYPE_ONLY.items.gold;
    expect(items[0]).toMatchObject({ kind: "gold", appearance: undefined, radius, weight, value });
    expect(turn.snapshot().fields.some((field) => field.kind === "magic")).toBe(true);
    expect(step(2)).toBe(100);
  });

  it("carries at most two things with a chain and returns one at maximum length", () => {
    const items = [object("gold", 0, 249), object("diamond", 1, 339), object("rock", 2, 444)];
    const double = fixture(items, ["chain_hook"]);
    double.turn.use("chain_hook", double.miner, true);
    double.turn.launch();
    double.step(contactTime(items[1]) + .02);
    expect(double.hook.getSnapshot().carriedIds).toEqual([0, 1]);
    expect(double.step(2)).toBe(360);
    expect(items.map((item) => item.id)).toEqual([2]);

    const single = fixture([object("gold")], ["chain_hook"]);
    single.turn.use("chain_hook", single.miner, true);
    single.turn.launch();
    expect(single.step(5)).toBe(100);
  });

  it("strength changes return speed and dynamite removes only currently held cargo", () => {
    const baseline = fixture([object("rock"), object("diamond", 1, 490, 630)]);
    const boosted = fixture([object("rock"), object("diamond", 1, 490, 630)], ["strength_potion", "dynamite"]);
    expect(boosted.turn.use("dynamite", boosted.miner, true)).toBe(false);
    boosted.turn.use("strength_potion", boosted.miner, true);
    baseline.turn.launch(); boosted.turn.launch();
    const returnTime = contactTime(object("rock")) + physics.gripSeconds + .1;
    baseline.step(returnTime); boosted.step(returnTime);
    expect(boosted.hook.getSnapshot().length).toBeLessThan(baseline.hook.getSnapshot().length);
    expect(boosted.turn.use("dynamite", boosted.miner, true)).toBe(true);
    expect(boosted.turn.snapshot().fields).toContainEqual(expect.objectContaining({
      kind: "blast", radius: config.dynamiteVisualRadius, seconds: config.blastSeconds,
    }));
    expect(boosted.hook.getSnapshot().carriedIds).toEqual([]);
    expect(boosted.step(2)).toBe(0);
  });

  it("boosts a loaded return with fast taps, caps the gain at 50 percent and decays between taps", () => {
    const load = { ...object("rock", 0, 438), ...PROTOTYPE_ONLY.mineralSizes.rock[2] };
    const baselineSpeed = physics.returnSpeed / (1 + load.weight * physics.weightFactor);
    const { turn, hook, miner, step } = fixture([load], ["dynamite"]);
    expect(turn.pullHook()).toBe(false);
    expect(turn.launch()).toBe(true);
    expect(turn.pullHook()).toBe(false);
    step(contactTime(load) + physics.gripSeconds + .01);
    expect(hook.getSnapshot().phase).toBe("returning");
    const speed = () => {
      const length = hook.getSnapshot().length;
      step(config.step);
      return (length - hook.getSnapshot().length) / config.step;
    };
    expect(speed()).toBeCloseTo(baselineSpeed);
    expect(turn.pullHook()).toBe(true);
    const isolatedTap = speed();
    for (let i = 0; i < 10; i++) {
      step(.08);
      expect(turn.pullHook()).toBe(true);
    }
    const rapidTaps = speed();
    expect(rapidTaps).toBeGreaterThan(isolatedTap);
    expect(rapidTaps).toBeCloseTo(baselineSpeed * 1.5);
    step(1.3);
    expect(speed()).toBeCloseTo(baselineSpeed);
    expect(turn.use("dynamite", miner, true)).toBe(true);
    expect(turn.pullHook()).toBe(false);
  });

  it("spends the sonic charge only on five successful launches and pushes both moving animals", () => {
    const { turn, miner, step } = fixture([], ["sonic_emitter"]);
    turn.use("sonic_emitter", miner, true);
    step(.02);
    expect(turn.snapshot().fields.some((f) => f.kind === "sonic")).toBe(true);
    for (let i = 0; i < 6; i++) {
      expect(turn.launch()).toBe(true);
      expect(turn.launch()).toBe(false);
      step(.03);
      expect(turn.snapshot().active.find((item) => item.itemId === "sonic_emitter")?.count).toBe(i < 5 ? 4 - i : undefined);
      step(5);
    }
    const animals: MineObject[] = [];
    const fields = new FieldEffects();
    const hook = new HookController();
    fields.spawn("pig", { x: center + 31, y: 170 }, animals);
    fields.spawn("bat", { x: center + 41, y: 171 }, animals);
    expect(animals[0].kind).toBe("pig");
    expect(animals[1].kind).toBe("bat");
    fields.advance(.22, animals, hook, true);
    expect(animals[0].x).toBeGreaterThan(center + 31);
    expect(animals[1].x).toBeGreaterThan(center + 41);
    expect(animals[1].y).not.toBe(171);
  });
});

describe("P3 obstacles and area effects", () => {
  it("keeps smoke and flash visual while radar reads actual value through concealment and skips bags", () => {
    const rock = object("rock", 0, 240);
    rock.appearance = "gold";
    const test = fixture([rock, object("empty_lucky_bag", 1, 244, 610)], ["scanner_radar", "stone_collection_book"], ["smoke_bomb", "flash_bomb"]);
    const control = fixture([object("rock", 0, 240)], ["stone_collection_book"]);
    expect(test.turn.use("smoke_bomb", test.rival, false, { x: center, y: PROTOTYPE_ONLY.map.surfaceY - 15 })).toBe(true);
    expect(test.turn.use("flash_bomb", test.rival, false)).toBe(true);
    expect(test.turn.use("scanner_radar", test.miner, true)).toBe(true);
    const totalWithEffects = test.step(.55);
    control.step(.55);
    expect(totalWithEffects).toBe(0);
    expect(test.turn.snapshot().flash!.seconds).toBeCloseTo(config.flashSeconds + config.flashAfterimageSeconds - .55);
    expect(test.turn.snapshot().revealed).toEqual([{ id: 0, value: 45 }]);
    const align = 2 * Math.PI / PROTOTYPE_ONLY.hook.swingSpeed - .55;
    test.step(align); control.step(align);
    expect(test.turn.launch()).toBe(true);
    expect(control.turn.launch()).toBe(true);
    test.step(.2); control.step(.2);
    expect(test.hook.getSnapshot()).toEqual(control.hook.getSnapshot());
    expect(test.step(2)).toBe(45);
    test.step(.2);
    expect(test.turn.snapshot().flash).toBeNull();
    expect(control.step(2)).toBe(45);
  });

  it("slows a shaft by 70 percent in dirt and pulls or pushes both angle and length near a magnet", () => {
    const normal = fixture();
    const dirt = fixture([], [], ["dirt_block"]);
    dirt.turn.use("dirt_block", dirt.rival, false, { x: center, y: 153 });
    expect(dirt.turn.fields.shapeHook(dirt.hook, .02).speed).toBe(1);
    const sweep = Math.PI * 2 / physics.swingSpeed;
    normal.step(sweep);
    dirt.step(sweep);
    normal.turn.launch(); dirt.turn.launch();
    normal.step(.08); dirt.step(.08);
    const rest = PROTOTYPE_ONLY.hook.restLength;
    expect(dirt.hook.getSnapshot().length - rest).toBeCloseTo((normal.hook.getSnapshot().length - rest) * .3);
    for (const [id, sign] of [["red_magnet", -1], ["blue_magnet", 1]] as const) {
      const f = fixture([], [], [id]);
      f.turn.use(id, f.rival, false, { x: center + 70, y: 178 });
      f.turn.launch();
      f.step(.2);
      expect(f.hook.getSnapshot().angle * sign).toBeGreaterThan(.35);

      const axial = fixture([], [], [id]);
      axial.turn.use(id, axial.rival, false, { x: center, y: 215 });
      axial.turn.launch();
      axial.step(.12);
      expect((axial.hook.getSnapshot().length - (rest + physics.extensionSpeed * .12)) * -sign).toBeGreaterThan(12);
    }
  });

  it("starts natural animals moving and sweeps the bat across a broad, bounded route", () => {
    const bat = { ...object("bat", 0, 285), ...config.animal.bat };
    const pig = { ...object("pig", 1, 365), ...config.animal.pig };
    const items = [bat, pig];
    const fields = new FieldEffects(items);
    const hook = new HookController();
    const trail: { x: number; y: number }[] = [];
    for (let i = 0; i < 20 / config.step; i++) {
      fields.advance(config.step, items, hook, false);
      trail.push({ x: bat.x, y: bat.y });
    }
    const x = trail.map((point) => point.x);
    const y = trail.map((point) => point.y);
    expect(Math.max(...x) - Math.min(...x)).toBeGreaterThan(PROTOTYPE_ONLY.map.width * .4);
    expect(Math.min(...x)).toBeGreaterThan(bat.radius);
    expect(Math.max(...x)).toBeLessThan(PROTOTYPE_ONLY.map.width - bat.radius);
    expect(Math.max(...y) - Math.min(...y)).toBeGreaterThan(config.animal.bat.bobRadius);
    expect(Math.max(...y) - Math.min(...y)).toBeLessThan(config.animal.bat.bobRadius * 3);
    expect(pig.x).not.toBe(center);
  });

  it("lets a pig take one gem and turn back at an obstacle", () => {
    const diamond = object("diamond", 0, 250, center - 30);
    const rock = object("rock", 1, 250, center + 24);
    const items = [diamond, rock];
    const effects = new FieldEffects(items);
    effects.spawn("pig", { x: center - 62, y: 250 }, items);
    const pig = items[2];
    for (let frame = 0; frame < 40; frame++) effects.advance(.02, items, new HookController(), false);
    expect(items).not.toContain(diamond);
    expect(items).toContain(rock);
    expect(pig).toMatchObject({ loot: "diamond", direction: -1, value: diamond.value + config.animal.pig.value });
  });

  it("detonates a chain of barrels, respects blast range and deflects from a spring", () => {
    const items = [object("tnt_barrel", 0, 239), object("tnt_barrel", 1, 239, center + 89),
      object("diamond", 2, 239, center + 177), object("rock", 3, 239, center + 337)];
    const f = fixture(items);
    f.turn.launch();
    f.step(.28);
    expect(items.map((item) => item.id)).toEqual([3]);
    expect(f.turn.snapshot().fields.filter((field) => field.kind === "blast")).toHaveLength(2);

    const springs = [object("loaded_spring", 0, 239)];
    const spring = fixture(springs);
    spring.turn.launch();
    spring.step(.28);
    expect(springs).toHaveLength(0);
    expect(spring.hook.getSnapshot().phase).toBe("returning");
    expect(spring.turn.snapshot().fields[0].kind).toBe("spring");
  });

  it("triggers mines only on contact with dragged cargo and leaves surrounding minerals intact", () => {
    const ore = object("gold");
    const mine = object("small_mine", 1, 235);
    const nearby = object("rock", 2, 257, center + 61);
    const items = [ore, mine, nearby];
    const f = fixture(items);
    f.turn.launch();
    f.step(contactTime(ore) + .02);
    expect(items.includes(mine)).toBe(true);
    expect(f.hook.getSnapshot().carriedIds).toEqual([0]);
    f.step(.64);
    expect(items).toEqual([nearby]);
  });

  it("shows the curse on delivery and records later time deductions", () => {
    const coin = object("cursed_coin", 1, 267);
    const items = [coin];
    const f = fixture(items);
    f.turn.launch();
    f.step(contactTime(coin) + .02);
    expect(f.hook.getSnapshot().carriedIds).toEqual([coin.id]);
    expect(f.turn.snapshot().fields).toHaveLength(0);
    expect(f.step(1)).toBe(coin.value);
    expect(f.turn.snapshot().fields[0]).toMatchObject({ kind: "curse", x: center, y: coin.y });
    expect(coin.y).toBeLessThan(PROTOTYPE_ONLY.map.surfaceY + 70);
    expect(f.turn.snapshot().curseTimeLost).toBe(0);
    f.step(config.curseVisualSeconds);
    expect(f.turn.snapshot().fields).toHaveLength(0);
    for (let i = 0; i < 400 && Math.abs(f.hook.getSnapshot().angle) > .014; i++) f.step(.01);
    const gold = object("gold", 2);
    items.push(gold);
    expect(f.turn.launch()).toBe(true);
    expect(f.step(2)).toBe(gold.value);
    expect(f.turn.snapshot().curseTimeLost).toBe(EFFECT_RULES.curseSeconds);
  });
});

