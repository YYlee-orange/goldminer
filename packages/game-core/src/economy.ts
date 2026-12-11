import { PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import type { InventoryEntry, PlayerId, PlayerSnapshot, ShopOffer } from "@duel-miner/protocol";

const itemIds = Object.keys(catalog);
const lotteryIds = itemIds.filter((id) => !catalog[id].passive && catalog[id].mode !== "next_turn");

export function otherPlayer(id: PlayerId): PlayerId {
  return id === "p1" ? "p2" : "p1";
}

export class Wallet {
  cash = 0;
  private readonly items = new Map<string, number>();

  resetLottery(random: () => number): void {
    this.cash = 0;
    this.items.clear();
    for (let draw = 0; draw < PROTOTYPE_ONLY.lottery.itemsPerPlayer; draw++) {
      this.add(lotteryIds[Math.floor(random() * lotteryIds.length)]);
    }
  }

  count(id: string): number {
    return this.items.get(id) ?? 0;
  }

  add(id: string): void {
    this.items.set(id, this.count(id) + 1);
  }

  take(id: string): boolean {
    if (this.count(id) < 1) return false;
    this.consume(new Map([[id, 1]]));
    return true;
  }

  consume(reserved: ReadonlyMap<string, number>): void {
    for (const [id, count] of reserved) {
      const remaining = this.count(id) - count;
      if (remaining === 0) this.items.delete(id);
      else this.items.set(id, remaining);
    }
  }

  buy(id: string, price: number): boolean {
    if (!catalog[id] || price > this.cash) return false;
    this.cash -= price;
    this.add(id);
    return true;
  }

  snapshot(role: PlayerSnapshot["role"], reserved?: ReadonlyMap<string, number>): PlayerSnapshot {
    const inventory: InventoryEntry[] = [];
    for (const [itemId, owned] of this.items) {
      const held = reserved?.get(itemId) ?? 0;
      inventory.push(Object.freeze({ itemId, quantity: owned - held, reserved: held }));
    }
    return Object.freeze({ role, cash: this.cash, inventory: Object.freeze(inventory) });
  }
}

export function stock(random: () => number, count: number, mining: boolean): ShopOffer[] {
  const available = itemIds.filter((id) => (catalog[id].category === "mining") === mining);
  return Array.from({ length: Math.min(count, available.length) }, (_, id) => {
    const [itemId] = available.splice(Math.floor(random() * available.length), 1);
    return { id, itemId, price: catalog[itemId].price, sold: false };
  });
}

