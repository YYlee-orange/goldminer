import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import type { HookPhase, HookSnapshot } from "@duel-miner/protocol";
import type { MineObject } from "./mining-world.js";

const { map, hook } = PROTOTYPE_ONLY;
function firstContact(items: readonly MineObject[], x: number, y: number, dx: number, dy: number, start: number, end: number) {
  let first: { item: MineObject; length: number } | undefined;
  for (const item of items) {
    if (item.carried) continue;
    const relativeX = item.x - x;
    const relativeY = item.y - y;
    const along = relativeX * dx + relativeY * dy;
    const perpendicular = relativeX * dy - relativeY * dx;
    const reach = item.radius + hook.radius;
    const intersection = reach ** 2 - perpendicular ** 2;
    if (intersection < 0) continue;
    const offset = Math.sqrt(intersection);
    const contact = Math.max(start, along - offset);
    if (along + offset >= start && contact <= end && (!first || contact < first.length)) {
      first = { item, length: contact };
    }
  }
  return first;
}

export class HookController {
  private phase: HookPhase = "idle";
  private angle = 0;
  private length: number = hook.restLength;
  private swingTime = 0;
  private gripTime = 0;
  private readonly loads: MineObject[] = [];

  constructor(private x: number = map.width / 2, private readonly y: number = map.surfaceY) {}

  move(x: number): boolean {
    if (this.phase !== "swinging" || !Number.isFinite(x)) return false;
    this.x = Math.max(map.width / 2 - hook.travel, Math.min(map.width / 2 + hook.travel, x));
    return true;
  }

  begin(): void {
    this.phase = "swinging";
  }

  launch(): boolean {
    if (this.phase !== "swinging") return false;
    this.phase = "extending";
    return true;
  }

  stop(): void {
    this.phase = "idle";
    this.drop();
  }

  drop(): void {
    for (const item of this.loads) item.carried = false;
    this.loads.length = 0;
    if (this.phase === "attached") this.phase = "returning";
  }

  cargo(): readonly MineObject[] { return this.loads; }

  canPull(): boolean {
    return this.loads.length > 0 && (this.phase === "attached" || this.phase === "returning");
  }

  recall(): void {
    this.drop();
    if (this.phase === "extending" || this.phase === "attached") this.phase = "returning";
  }

  discardDestroyed(items: readonly MineObject[]): void {
    for (let i = this.loads.length - 1; i >= 0; i--) {
      if (!items.includes(this.loads[i])) this.loads.splice(i, 1);
    }
    if (!this.loads.length && this.phase === "attached") this.phase = "returning";
  }

  steer(delta: number): void {
    if (this.phase === "extending" || this.phase === "returning" || this.phase === "attached") {
      this.angle = Math.max(-1.36, Math.min(1.36, this.angle + delta));
    }
  }

  getSnapshot(): HookSnapshot {
    return Object.freeze({ phase: this.phase, angle: this.angle, length: this.length, carrying: this.loads[0]?.id ?? null,
      carriedIds: Object.freeze(this.loads.map((item) => item.id)), x: this.x, y: this.y });
  }

  tip(): { x: number; y: number } {
    return { x: this.x - Math.sin(this.angle) * this.length, y: this.y + Math.cos(this.angle) * this.length };
  }

  private limit(dx: number, dy: number): number {
    const side = dx < 0 ? this.x : map.width - this.x;
    return Math.min(hook.maxLength, (map.height - this.y - hook.radius) / dy, (side - hook.radius) / Math.abs(dx));
  }

  contactDelay(items: readonly MineObject[], seconds: number): number {
    if (this.phase !== "extending") return Infinity;
    const dx = -Math.sin(this.angle);
    const dy = Math.cos(this.angle);
    const reach = Math.min(this.limit(dx, dy), this.length + hook.extensionSpeed * seconds);
    const hit = firstContact(items, this.x, this.y, dx, dy, this.length, reach);
    return hit ? (hit.length - this.length) / hook.extensionSpeed : Infinity;
  }

  private moveCarried(dx: number, dy: number): void {
    let spread = 0;
    for (const item of this.loads) {
      const distance = this.length + item.radius * .58 - spread;
      item.x = this.x + distance * dx;
      item.y = this.y + distance * dy;
      spread += item.radius * 1.8;
    }
  }

  advance(items: MineObject[], seconds: number, options?: {
    contacts?: readonly MineObject[];
    accept?: (item: MineObject) => boolean;
    deliver?: (item: MineObject) => number | void;
    carryLimit?: number;
    speed?: number;
    returnMultiplier?: number;
    pullMultiplier?: number;
    radialSpeed?: number;
  }): number {
    let earned = 0;
    let remaining = seconds;
    const dx = -Math.sin(this.angle);
    const dy = Math.cos(this.angle);

    while (remaining > 0) {
      switch (this.phase) {
        case "idle":
          return earned;
        case "swinging":
          this.swingTime = (this.swingTime + remaining) % (Math.PI * 2 / hook.swingSpeed);
          this.angle = Math.sin(this.swingTime * hook.swingSpeed) * hook.swingArc;
          return earned;
        case "extending": {
          const limit = this.limit(dx, dy);
          this.length = Math.min(this.length, limit);
          const speed = Math.max(55, hook.extensionSpeed * (options?.speed ?? 1) + (options?.radialSpeed ?? 0));
          const reach = Math.min(limit, this.length + speed * remaining);
          const hit = firstContact(options?.contacts ?? items, this.x, this.y, dx, dy, this.length, reach);
          const end = hit?.length ?? reach;
          remaining = Math.max(0, remaining - (end - this.length) / speed);
          this.length = end;
          if (hit && (options?.accept?.(hit.item) ?? true)) {
            this.loads.push(hit.item);
            hit.item.carried = true;
            this.moveCarried(dx, dy);
            if (this.loads.length >= (options?.carryLimit ?? 1)) {
              this.phase = "attached";
              this.gripTime = hook.gripSeconds;
            }
          } else if (hit || end === limit) {
            this.phase = "returning";
          } else {
            this.moveCarried(dx, dy);
            return earned;
          }
          break;
        }
        case "attached": {
          const elapsed = Math.min(this.gripTime, remaining);
          this.gripTime -= elapsed;
          remaining -= elapsed;
          this.length = Math.max(hook.restLength, Math.min(this.limit(dx, dy), this.length + elapsed * (options?.radialSpeed ?? 0)));
          this.moveCarried(dx, dy);
          if (this.gripTime === 0) this.phase = "returning";
          break;
        }
        case "returning": {
          const weight = Math.max(0, ...this.loads.map((item) => item.weight));
          const baseSpeed = hook.returnSpeed * (options?.returnMultiplier ?? 1) * (options?.speed ?? 1) / (1 + weight * hook.weightFactor);
          const speed = Math.max(baseSpeed * .2, baseSpeed - (options?.radialSpeed ?? 0)) * (options?.pullMultiplier ?? 1);
          const duration = (this.length - hook.restLength) / speed;
          const elapsed = Math.min(remaining, duration);
          this.length = elapsed === duration ? hook.restLength : this.length - speed * elapsed;
          remaining -= elapsed;
          this.moveCarried(dx, dy);
          if (this.length === hook.restLength) {
            for (const item of this.loads) {
              earned += options?.deliver?.(item) ?? item.value;
              const index = items.indexOf(item);
              if (index >= 0) items.splice(index, 1);
            }
            this.loads.length = 0;
            this.phase = "swinging";
          }
          break;
        }
      }
    }
    return earned;
  }
}
