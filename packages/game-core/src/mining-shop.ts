import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import type { PlayerId } from "@duel-miner/protocol";
import { stock, otherPlayer } from "./economy.js";
import type { Wallet } from "./economy.js";
import type { MineObject } from "./mining-world.js";
import { HookController } from "./hook.js";

const { map, shop } = PROTOTYPE_ONLY;
const impactId = -1;
const claimedThisStepId = -2;

export class MiningShop {
  readonly products: MineObject[];
  readonly hooks = {
    p1: new HookController(map.width / 2 - shop.originOffset),
    p2: new HookController(map.width / 2 + shop.originOffset),
  };

  constructor(random: () => number, private readonly priority: PlayerId) {
    const offers = stock(random, shop.products, true);
    const mirror = random() < .5 ? 1 : -1;
    this.products = offers.map(({ id, itemId, price }) => {
      const [offset, depth] = shop.productSlots[id];
      const x = map.width / 2 + mirror * offset + (random() - .5) * 14;
      const y = map.surfaceY + depth + (random() - .5) * 12;
      return { id, itemId, x, y, value: price, kind: "product", radius: shop.productRadius,
        weight: shop.productWeight, carried: false };
    });
    this.hooks.p1.begin();
    this.hooks.p2.begin();
  }

  private contacts(attacker: PlayerId): readonly MineObject[] {
    const target = this.hooks[otherPlayer(attacker)];
    if (target.getSnapshot().carrying === null) return this.products;
    return [...this.products, {
      id: impactId, ...target.tip(), kind: "product",
      radius: shop.productRadius, weight: 0, value: 0, carried: false,
    }];
  }

  advance(seconds: number, wallets: Readonly<Record<PlayerId, Wallet>>): void {
    while (seconds > 0) {
      const elapsed = Math.min(shop.simulationStep, seconds);
      const second = otherPlayer(this.priority);
      const contacts = { p1: this.contacts("p1"), p2: this.contacts("p2") };
      const a = this.hooks[this.priority].contactDelay(contacts[this.priority], elapsed);
      const b = this.hooks[second].contactDelay(contacts[second], elapsed);
      const first = b + 1e-9 < a ? second : this.priority;
      let claimed: MineObject | undefined;
      for (const id of [first, otherPlayer(first)]) {
        const wallet = wallets[id];
        this.hooks[id].advance(this.products, elapsed, {
          contacts: claimed ? [...contacts[id], claimed] : contacts[id],
          accept: (hit) => {
            if (hit.id === impactId) {
              this.hooks[otherPlayer(id)].drop();
              return false;
            }
            if (hit.id === claimedThisStepId || wallet.cash < hit.value) return false;
            claimed = { ...hit, id: claimedThisStepId };
            return true;
          },
          deliver: (item) => { wallet.buy(item.itemId!, item.value); },
        });
      }
      seconds -= elapsed;
    }
  }
}

