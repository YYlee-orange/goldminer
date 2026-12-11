import { EFFECT_RULES, PROTOTYPE_ONLY } from "@duel-miner/game-config";
import type { FieldKind, FieldSnapshot } from "@duel-miner/protocol";
import type { HookController } from "./hook.js";
import { randomFrom, type MineObject } from "./mining-world.js";

const { map, effects } = PROTOTYPE_ONLY;
type Point = { x: number; y: number };
type Field = { -readonly [K in keyof FieldSnapshot]: FieldSnapshot[K] };
type Flight = { centerX: number; homeY: number; swingRadius: number; sweepRate: number; phase: number; bobPhase: number };
const targeted = {
  smoke_bomb: ["smoke", effects.smoke],
  dirt_block: ["dirt", effects.dirt],
  red_magnet: ["red_magnet", effects.magnet],
  blue_magnet: ["blue_magnet", effects.magnet],
} as const;
const bag = (kind: MineObject["kind"]) => kind.endsWith("bag");
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export function validFieldTarget(target: Point | undefined, minY: number = map.surfaceY): target is Point {
  return Boolean(target && target.x >= 0 && target.x <= map.width && target.y >= minY && target.y <= map.height);
}

export class FieldEffects {
  private fields: Field[] = [];
  private readonly revealed = new Map<number, number>();
  private readonly animals = new Map<number, { flight?: Flight; fleeing: number }>();
  private sonic: Field | undefined;
  private sonicClock = 0;
  private nextAnimal: number;
  private serial = 0;
  flash: { serial: number; seconds: number } | null = null;

  constructor(items: readonly MineObject[] = []) {
    this.nextAnimal = items.reduce((next, item) => Math.max(next, item.id + 1), 0);
    for (const item of items) {
      if (item.kind === "pig" || item.kind === "bat") this.activateAnimal(item);
    }
  }

  mark(kind: FieldKind, point: Point, radius: number, seconds: number): void {
    if (kind === "lightning") this.fields = this.fields.filter((field) => field.kind !== "lightning");
    this.fields.push({ kind, x: point.x, y: point.y, radius, seconds, serial: ++this.serial });
  }

  deploy(id: string, target: Point): boolean {
    const field = targeted[id as keyof typeof targeted];
    if (!field) return false;
    this.mark(field[0], target, field[1].radius, field[1].seconds + (id === "dirt_block" ? effects.dirt.flightSeconds : 0));
    return true;
  }

  spawn(id: "pig" | "bat", target: Point, items: MineObject[]): void {
    const { radius, weight, value } = effects.animal[id];
    const x = clamp(target.x, radius, map.width - radius);
    const y = clamp(target.y, map.surfaceY + radius, map.height - radius);
    const item: MineObject = { id: this.nextAnimal++, kind: id, itemId: id, x, y, radius, weight, value, carried: false };
    items.push(item);
    this.activateAnimal(item);
  }

  private activateAnimal(item: MineObject): void {
    item.direction = item.x > map.width / 2 ? -1 : 1;
    let flight: Flight | undefined;
    if (item.kind === "bat") {
      const roll = randomFrom(Math.floor(item.x * 8191) ^ Math.floor(item.y * 1021) ^ item.id);
      const swingRadius = map.width * (.23 + roll() * .08);
      const centerX = clamp(item.x, item.radius + swingRadius, map.width - item.radius - swingRadius);
      const phase = Math.asin(clamp((item.x - centerX) / swingRadius, -1, 1));
      flight = {
        centerX, homeY: item.y, swingRadius,
        sweepRate: (2 * Math.PI / effects.animal.bat.sweepSeconds) * (.91 + roll() * .18),
        phase: item.direction === 1 ? phase : Math.PI - phase,
        bobPhase: roll() * Math.PI * 2,
      };
    }
    this.animals.set(item.id, { flight, fleeing: 0 });
  }

  radar(origin: Point): void {
    this.fields = this.fields.filter((field) => field.kind !== "radar");
    this.mark("radar", origin, 0, effects.radar.range / effects.radar.speed);
  }

  advance(seconds: number, items: MineObject[], hook: HookController, sonic: boolean): void {
    if (this.flash) this.flash = this.flash.seconds > seconds ? { ...this.flash, seconds: this.flash.seconds - seconds } : null;
    for (const [id, time] of this.revealed) {
      if (time <= seconds) this.revealed.delete(id);
      else this.revealed.set(id, time - seconds);
    }

    for (const field of this.fields) {
      field.seconds -= seconds;
      if (field.kind === "spring") field.y += seconds * effects.spring.fallSpeed;
      if (field.kind !== "radar") continue;
      const from = field.radius;
      field.radius = Math.min(effects.radar.range, field.radius + seconds * effects.radar.speed);
      for (const item of items) {
        const radius = distance(field, item);
        if (item.value > 0 && !bag(item.kind) && item.y >= field.y && radius > from && radius <= field.radius) {
          this.revealed.set(item.id, EFFECT_RULES.radarRevealSeconds);
        }
      }
    }
    this.fields = this.fields.filter((field) => field.seconds > 0);
    const tip = hook.tip();
    const wave = effects.sonic;
    const elapsed = this.sonicClock;
    this.sonicClock = sonic ? (elapsed + seconds) % wave.interval : 0;
    const waveActive = sonic && this.sonicClock < wave.waveSeconds;
    const radius = wave.range * this.sonicClock / wave.waveSeconds;
    const previousRadius = this.sonicClock < elapsed || elapsed >= wave.waveSeconds ? 0 : wave.range * elapsed / wave.waveSeconds;
    this.sonic = waveActive ? { kind: "sonic", ...tip, radius, seconds: wave.waveSeconds - this.sonicClock } : undefined;

    for (const item of [...items]) {
      if (item.kind !== "pig" && item.kind !== "bat") continue;
      const motion = this.animals.get(item.id);
      if (!motion || item.carried) continue;
      motion.fleeing = Math.max(0, motion.fleeing - seconds);
      const fromTip = distance(tip, item);
      if (waveActive && fromTip - item.radius <= radius && fromTip + item.radius >= previousRadius && motion.fleeing === 0) {
        item.direction = item.x >= tip.x ? 1 : -1;
        motion.fleeing = .72;
      }
      const direction = item.direction ?? 1;
      if (motion.flight) {
        this.flyBat(item, motion.flight, seconds, motion.fleeing > 0);
        continue;
      }
      const nextX = item.x + direction * (effects.animal.pig.speed + (motion.fleeing > 0 ? wave.push : 0)) * seconds;
      if (item.kind === "pig") {
        const neighbor = items.find((other) => other !== item && !other.carried
          && Math.abs(other.x - nextX) < Math.abs(other.x - item.x)
          && distance({ x: nextX, y: item.y }, other) <= item.radius + other.radius);
        if (neighbor && !item.loot && (neighbor.kind === "gold" || neighbor.kind === "diamond"
          || neighbor.kind === "emerald" || neighbor.kind === "ruby")) {
          item.loot = neighbor.kind;
          item.value += neighbor.value;
          items.splice(items.indexOf(neighbor), 1);
          this.revealed.delete(neighbor.id);
        } else if (neighbor) {
          item.direction = -direction;
          continue;
        }
      }
      item.x = clamp(nextX, item.radius, map.width - item.radius);
      if (item.x !== nextX) item.direction = -direction;
    }
  }

  private flyBat(item: MineObject, flight: Flight, dt: number, fleeing: boolean): void {
    const { centerX, homeY, swingRadius, sweepRate, bobPhase } = flight;
    flight.phase += sweepRate * dt;
    const phase = flight.phase;
    const speed = swingRadius * sweepRate + effects.sonic.push;
    const targetX = centerX + swingRadius * Math.sin(phase) + 18 * Math.sin(phase * 2.31 + bobPhase);
    const targetY = homeY + effects.animal.bat.bobRadius * (Math.sin(phase * 1.7 + bobPhase) + .3 * Math.sin(phase * 3.2));
    const ease = 1 - Math.exp(-6 * dt);
    const stride = fleeing ? (item.direction ?? 1) * speed * dt
      : clamp((targetX - item.x) * ease, -speed * dt, speed * dt);
    item.x = clamp(item.x + stride, item.radius, map.width - item.radius);
    item.y = clamp(item.y + (targetY - item.y) * ease, map.surfaceY + item.radius, map.height - item.radius);
    if (!fleeing && Math.abs(stride) > 4 * dt) item.direction = Math.sign(stride);
  }

  shapeHook(hook: HookController, elapsed: number): { speed: number; radialSpeed: number } {
    const tip = hook.tip();
    const { angle } = hook.getSnapshot();
    let speed = 1;
    let radialSpeed = 0;
    for (const field of this.fields) {
      const d = distance(tip, field);
      if (d >= field.radius) continue;
      if (field.kind === "dirt" && field.seconds <= effects.dirt.seconds) speed = EFFECT_RULES.dirtSpeed;
      if ((field.kind === "red_magnet" || field.kind === "blue_magnet") && d > .01) {
        const tangent = ((tip.x - field.x) * Math.cos(angle) + (tip.y - field.y) * Math.sin(angle)) / d;
        const direction = field.kind === "red_magnet" ? 1 : -1;
        const force = direction * (1 - d / field.radius);
        hook.steer(tangent * force * effects.magnet.force * elapsed);
        const along = ((field.x - tip.x) * -Math.sin(angle) + (field.y - tip.y) * Math.cos(angle)) / d;
        radialSpeed += along * force * effects.magnet.pullSpeed;
      }
    }
    return { speed, radialSpeed: clamp(radialSpeed, -effects.magnet.pullSpeed, effects.magnet.pullSpeed) };
  }

  snapshot(items: readonly MineObject[], value: (item: MineObject) => number) {
    return {
      fields: Object.freeze([...this.fields, ...(this.sonic ? [this.sonic] : [])].map((field) => Object.freeze({ ...field }))),
      revealed: Object.freeze(items.filter((item) => this.revealed.has(item.id))
        .map((item) => Object.freeze({ id: item.id, value: value(item) }))),
      flash: this.flash && this.flash.seconds > 0 ? Object.freeze({ ...this.flash }) : null,
    };
  }
}

