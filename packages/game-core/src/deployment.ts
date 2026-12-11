import { PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import type { FieldSnapshot, MineKind, MineObjectSnapshot } from "@duel-miner/protocol";
import type { MineObject } from "./mining-world.js";
import type { Wallet } from "./economy.js";

const { map, hook } = PROTOTYPE_ONLY;
const placeable = ["rock", "bone", "tnt_barrel", "small_mine", "cursed_coin", "empty_lucky_bag", "loaded_spring"] as const;
const partner: Partial<Record<MineKind, MineKind>> = { empty_lucky_bag: "cursed_coin", cursed_coin: "empty_lucky_bag" };

function overlap(a: MineObject, b: MineObject): boolean {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < (a.radius + b.radius) ** 2;
}

function inBounds(item: MineObject): boolean {
  const { x, y, radius } = item;
  return x - radius >= 0 && x + radius <= map.width
    && y - radius >= map.surfaceY + hook.restLength && y + radius <= map.height;
}

export class Deployment {
  readonly reserved = new Map<string, number>();
  private paintEffects: FieldSnapshot[] = [];
  private paintSerial = 0;

  private static plan(objects: readonly MineObjectSnapshot[], available: number, itemId: string, x: number, y: number):
    { object: MineObject; replaceAt: number } | undefined {
    if (available <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const paintFrom = itemId === "gold_paint" ? "rock" : itemId === "gray_paint" ? "gold" : undefined;
    if (paintFrom) {
      const appearance = paintFrom === "rock" ? "gold" : "rock";
      const at = objects.findIndex((object) => object.kind === paintFrom && !object.appearance
        && Math.hypot(x - object.x, y - object.y) <= object.radius);
      if (at >= 0) return { object: { ...objects[at], appearance }, replaceAt: at };
      return;
    }
    const kind = placeable.find((id) => id === itemId);
    const shape = kind && catalog[kind].placement;
    if (!kind || !shape) return;

    const id = objects.reduce((next, item) => Math.max(next, item.id + 1), 0);
    const candidate: MineObject = { id, kind, itemId, x, y, ...shape, carried: false };
    if (!inBounds(candidate)) return;
    const hits = objects.filter((object) => overlap(candidate, object));

    if (hits.length) {
      const existing = hits[0];
      if (hits.length !== 1 || partner[kind] !== existing.kind) return;
      const bag = catalog.empty_lucky_bag.placement!;
      const combined: MineObject = {
        ...existing, ...bag, kind: "cursed_lucky_bag", itemId: "cursed_coin",
        value: catalog.cursed_coin.placement!.value,
      };
      if (!inBounds(combined) || objects.some((object) => object !== existing && overlap(combined, object))) return;
      return { object: combined, replaceAt: objects.indexOf(existing) };
    }
    return { object: candidate, replaceAt: -1 };
  }

  static preview(objects: readonly MineObjectSnapshot[], available: number, itemId: string, x: number, y: number): boolean {
    return this.plan(objects, available, itemId, x, y) !== undefined;
  }

  canPlace(objects: readonly MineObject[], wallet: Wallet, itemId: string, x: number, y: number): boolean {
    return Deployment.preview(objects, wallet.count(itemId) - (this.reserved.get(itemId) ?? 0), itemId, x, y);
  }

  place(objects: MineObject[], wallet: Wallet, itemId: string, x: number, y: number): boolean {
    const plan = Deployment.plan(objects, wallet.count(itemId) - (this.reserved.get(itemId) ?? 0), itemId, x, y);
    if (!plan) return false;
    if (plan.replaceAt < 0) objects.push(plan.object);
    else objects[plan.replaceAt] = plan.object;
    if (itemId === "gold_paint" || itemId === "gray_paint") {
      this.paintEffects.push(Object.freeze({
        kind: "magic", x: plan.object.x, y: plan.object.y, radius: Math.max(27, plan.object.radius + 10),
        seconds: PROTOTYPE_ONLY.effects.transformationSeconds, serial: ++this.paintSerial,
      }));
    }
    this.reserved.set(itemId, (this.reserved.get(itemId) ?? 0) + 1);
    return true;
  }

  advance(seconds: number): void {
    if (this.paintEffects.length === 0) return;
    this.paintEffects = this.paintEffects.filter((effect) => effect.seconds > seconds)
      .map((effect) => Object.freeze({ ...effect, seconds: effect.seconds - seconds }));
  }

  effects(): readonly FieldSnapshot[] { return Object.freeze([...this.paintEffects]); }

  commit(wallet: Wallet): void {
    wallet.consume(this.reserved);
    this.reserved.clear();
  }
}

