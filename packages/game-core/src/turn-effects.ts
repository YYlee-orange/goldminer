import { EFFECT_RULES, PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import type { TurnEffectsSnapshot } from "@duel-miner/protocol";
import type { Wallet } from "./economy.js";
import { FieldEffects, validFieldTarget } from "./field-effects.js";
import type { HookController } from "./hook.js";
import { MiningBuffs } from "./mining-buffs.js";
import { ObstacleEffects } from "./obstacle-effects.js";
import type { MineObject } from "./mining-world.js";

const effectConfig = PROTOTYPE_ONLY.effects;
const pull = PROTOTYPE_ONLY.hook.pull;
type Point = { x: number; y: number };

export function canTargetItem(itemId: string, available: number, target: Point): boolean {
  const item = catalog[itemId];
  const surface = PROTOTYPE_ONLY.map.surfaceY;
  const minY = itemId === "smoke_bomb" ? surface - effectConfig.smoke.radius * .5 : surface;
  return item?.category === "instant" && item.mode === "target" && available > 0 && validFieldTarget(target, minY);
}

export class TurnEffects {
  readonly buffs = new MiningBuffs();
  readonly fields: FieldEffects;
  readonly obstacles: ObstacleEffects;
  private locked = 0;
  private flashSerial = 0;
  private curseTimeLost = 0;
  private pullCharge = 0;

  constructor(
    private readonly objects: MineObject[],
    private readonly hook: HookController,
    private readonly wallet: Wallet,
    private readonly random: () => number,
    private readonly multiplier = 1,
  ) {
    this.fields = new FieldEffects(objects);
    this.obstacles = new ObstacleEffects(this.fields);
  }

  begin(): number { return this.buffs.begin(this.wallet); }

  launch(): boolean {
    if (this.locked > 0 || !this.hook.launch()) return false;
    this.pullCharge = 0;
    this.buffs.launch();
    return true;
  }

  pullHook(): boolean {
    if (this.locked > 0 || !this.hook.canPull()) return false;
    this.pullCharge = Math.min(pull.tapsToMax, this.pullCharge + 1);
    return true;
  }

  move(x: number): boolean { return this.locked <= 0 && this.hook.move(x); }

  canTarget(itemId: string, wallet: Wallet, target: Point): boolean {
    return canTargetItem(itemId, wallet.count(itemId), target);
  }

  private minerUse(itemId: string): boolean {
    if (this.locked > 0) return false;
    if (itemId === "dynamite") {
      const origin = this.hook.tip();
      if (!this.obstacles.destroyCargo(this.objects, this.hook)) return false;
      this.fields.mark("blast", origin, effectConfig.dynamiteVisualRadius, effectConfig.blastSeconds);
      return true;
    }
    if (itemId === "scanner_radar") {
      this.fields.radar(this.hook.getSnapshot());
      return true;
    }
    if (!this.buffs.arm(itemId)) return false;
    if (itemId === "transmutation_hook") this.fields.mark("magic", this.hook.tip(), 25, effectConfig.transformationSeconds);
    if (itemId === "strength_potion") this.fields.mark("strength", this.hook.getSnapshot(), 60, effectConfig.strengthSurgeSeconds);
    return true;
  }

  private instantUse(itemId: string, target: Point | undefined, wallet: Wallet): boolean {
    if (itemId === "flash_bomb") {
      this.fields.flash = { serial: ++this.flashSerial, seconds: effectConfig.flashSeconds + effectConfig.flashAfterimageSeconds };
      return true;
    }
    if (itemId === "lightning_potion") {
      if (!this.buffs.immune) {
        this.locked = EFFECT_RULES.lightningSeconds;
        this.fields.mark("lightning", this.hook.getSnapshot(), 30, effectConfig.lightningVisualSeconds);
        this.hook.recall();
      }
      return true;
    }
    if (!target || !this.canTarget(itemId, wallet, target)) return false;
    if (itemId === "pig" || itemId === "bat") {
      this.fields.spawn(itemId, target, this.objects);
      return true;
    }
    return this.fields.deploy(itemId, target);
  }

  use(itemId: string, wallet: Wallet, miner: boolean, target?: Point): boolean {
    const item = catalog[itemId];
    if (!item || wallet.count(itemId) < 1 || item.category !== (miner ? "mining" : "instant")) return false;
    const applied = miner ? this.minerUse(itemId) : this.instantUse(itemId, target, wallet);
    return applied && wallet.take(itemId);
  }

  advance(seconds: number): { earned: number; penalty: number } {
    this.locked = Math.max(0, this.locked - seconds);
    const { phase } = this.hook.getSnapshot();
    const moving = phase !== "swinging" && phase !== "idle";
    const sonic = this.buffs.sonicCharges > 0 || (moving && this.buffs.sonicShot);
    this.fields.advance(seconds, this.objects, this.hook, sonic);
    this.obstacles.advance(this.objects, this.hook);

    if (!this.hook.canPull()) this.pullCharge = 0;
    const pullMultiplier = 1 + pull.maxBoost * this.pullCharge / pull.tapsToMax;
    this.pullCharge = Math.max(0, this.pullCharge - seconds * pull.decayPerSecond);
    const motion = this.fields.shapeHook(this.hook, seconds);
    let penalty = 0;
    const earned = this.hook.advance(this.objects, seconds, {
      contacts: this.objects.filter((item) => item.kind !== "small_mine"),
      accept: (item) => {
        if (!this.obstacles.contact(item, this.objects, this.hook)) return false;
        if (this.buffs.transform(item)) {
          this.fields.mark("magic", item, Math.max(27, item.radius + 10), effectConfig.transformationSeconds);
        }
        return true;
      },
      deliver: (item) => {
        if (item.kind === "cursed_coin") {
          this.fields.mark("curse", item, item.radius, effectConfig.curseVisualSeconds);
        }
        const reward = this.buffs.reward(item, this.wallet, this.random);
        penalty += reward.penalty;
        return reward.value;
      },
      carryLimit: this.buffs.chainShot ? EFFECT_RULES.chainCapacity : 1,
      ...motion,
      returnMultiplier: this.buffs.strong ? effectConfig.strength.multiplier : 1,
      pullMultiplier,
    });
    if (moving && this.hook.getSnapshot().phase === "swinging") {
      this.buffs.sonicShot = this.buffs.chainShot = this.buffs.magicShot = false;
    }
    this.curseTimeLost += penalty;
    return { earned, penalty };
  }

  snapshot(): TurnEffectsSnapshot {
    return Object.freeze({
      ...this.fields.snapshot(this.objects, (item) => this.buffs.value(item, this.wallet) * this.multiplier),
      active: Object.freeze(this.buffs.active().map((item) => Object.freeze(item))),
      disabledSeconds: this.locked,
      curseTimeLost: this.curseTimeLost,
    });
  }
}

