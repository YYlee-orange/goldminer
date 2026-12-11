import { EFFECT_RULES, PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import type { Wallet } from "./economy.js";
import type { MineObject } from "./mining-world.js";

const config = PROTOTYPE_ONLY.effects;
const bagItems = Object.keys(catalog).filter((id) => !catalog[id].passive && catalog[id].mode !== "next_turn");

export class MiningBuffs {
  strong = false;
  clover = false;
  immune = false;
  watch = false;
  cursed = false;
  sonicCharges = 0;
  sonicShot = false;
  chainQueued = false;
  chainShot = false;
  magicQueued = false;
  magicShot = false;

  begin(wallet: Wallet): number {
    this.watch = wallet.take("pocket_watch");
    this.immune = wallet.take("lightning_rod");
    return this.watch ? EFFECT_RULES.watchSeconds : 0;
  }

  arm(itemId: string): boolean {
    switch (itemId) {
      case "strength_potion": if (this.strong) return false; this.strong = true; return true;
      case "lucky_clover": if (this.clover) return false; this.clover = true; return true;
      case "sonic_emitter": this.sonicCharges += EFFECT_RULES.sonicShots; return true;
      case "chain_hook": if (this.chainQueued) return false; this.chainQueued = true; return true;
      case "transmutation_hook": if (this.magicQueued) return false; this.magicQueued = true; return true;
      default: return false;
    }
  }

  launch(): void {
    this.sonicShot = this.sonicCharges > 0;
    if (this.sonicShot) this.sonicCharges--;
    this.chainShot = this.chainQueued;
    this.chainQueued = false;
    this.magicShot = this.magicQueued;
    this.magicQueued = false;
  }

  transform(item: MineObject): boolean {
    if (!this.magicShot || (item.kind !== "rock" && item.kind !== "gold")) return false;
    const kind = item.kind === "rock" ? "gold" : "rock";
    const sizes = PROTOTYPE_ONLY.mineralSizes[kind];
    const { value, radius, weight } = sizes.reduce((closest, size) =>
      Math.abs(size.radius - item.radius) < Math.abs(closest.radius - item.radius) ? size : closest);
    Object.assign(item, { kind, value, radius, weight, appearance: undefined, itemId: undefined });
    return true;
  }

  reward(item: MineObject, wallet: Wallet, random: () => number): { value: number; penalty: number } {
    const penalty = this.cursed ? EFFECT_RULES.curseSeconds : 0;
    if (item.kind === "cursed_lucky_bag" || item.kind === "cursed_coin") this.cursed = true;
    if (item.kind === "empty_lucky_bag") return { value: 0, penalty };
    if (item.kind === "lucky_bag") {
      const chance = this.clover ? config.lucky.cloverChance : config.lucky.normalChance;
      if (random() < chance) {
        wallet.add(bagItems[Math.floor(random() * bagItems.length)]);
        return { value: 0, penalty };
      }
      return { value: config.lucky.reward, penalty };
    }
    return { value: this.value(item, wallet), penalty };
  }

  value(item: MineObject, wallet: Wallet): number {
    const modifier = item.kind === "rock" ? 1 + EFFECT_RULES.stoneBookIncrease * wallet.count("stone_collection_book")
      : item.kind === "diamond" ? 1 + EFFECT_RULES.diamondBookIncrease * wallet.count("diamond_collection_book") : 1;
    return Math.floor(item.value * modifier);
  }

  active(): { itemId: string; count: number }[] {
    const states = [
      ["pocket_watch", Number(this.watch)], ["lightning_rod", Number(this.immune)],
      ["cursed_coin", Number(this.cursed)],
      ["strength_potion", Number(this.strong)], ["lucky_clover", Number(this.clover)],
      ["sonic_emitter", this.sonicCharges],
      ["chain_hook", Number(this.chainQueued || this.chainShot)],
      ["transmutation_hook", Number(this.magicQueued || this.magicShot)],
    ] as const;
    return states.filter(([id, count]) => count > 0 || (id === "sonic_emitter" && this.sonicShot))
      .map(([itemId, count]) => ({ itemId, count }));
  }
}

