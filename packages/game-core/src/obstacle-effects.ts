import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import type { FieldEffects } from "./field-effects.js";
import { distance } from "./field-effects.js";
import type { HookController } from "./hook.js";
import type { MineObject } from "./mining-world.js";

const { effects } = PROTOTYPE_ONLY;
export const touches = (a: MineObject, b: MineObject) => distance(a, b) <= a.radius + b.radius;

function remove(items: MineObject[], item: MineObject): void {
  const index = items.indexOf(item);
  if (index >= 0) items.splice(index, 1);
}

export class ObstacleEffects {
  constructor(private readonly fields: FieldEffects) {}

  destroyCargo(items: MineObject[], hook: HookController): boolean {
    if (hook.cargo().length === 0) return false;
    for (const item of hook.cargo()) remove(items, item);
    hook.discardDestroyed(items);
    hook.recall();
    return true;
  }

  explode(barrel: MineObject, items: MineObject[], hook: HookController): void {
    const queue = [barrel];
    remove(items, barrel);
    for (const source of queue) {
      this.fields.mark("blast", source, effects.tnt.radius, effects.blastSeconds);
      for (const item of [...items]) {
        if (distance(source, item) > effects.tnt.radius + item.radius) continue;
        remove(items, item);
        if (item.kind === "tnt_barrel") queue.push(item);
      }
    }
    hook.discardDestroyed(items);
  }

  contact(item: MineObject, items: MineObject[], hook: HookController): boolean {
    if (item.kind === "tnt_barrel") {
      this.explode(item, items, hook);
      return false;
    }
    if (item.kind === "loaded_spring") {
      this.fields.mark("spring", item, item.radius, (PROTOTYPE_ONLY.map.height + item.radius - item.y) / effects.spring.fallSpeed);
      remove(items, item);
      hook.recall();
      return false;
    }
    return true;
  }

  advance(items: MineObject[], hook: HookController): void {
    for (const item of [...items]) {
      if (!hook.cargo().length) break;
      if (!items.includes(item)) continue;
      if (item.kind === "tnt_barrel" && hook.cargo().some((cargo) => touches(cargo, item))) {
        this.explode(item, items, hook);
      } else if (item.kind === "small_mine" && hook.cargo().some((cargo) => touches(cargo, item))) {
        this.fields.mark("blast", item, effects.landmine.radius, effects.blastSeconds);
        remove(items, item);
        this.destroyCargo(items, hook);
      }
    }
  }
}

