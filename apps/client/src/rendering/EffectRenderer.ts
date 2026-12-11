import type Phaser from "phaser";
import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import type { FieldSnapshot, GameSnapshot, PlayerId } from "@duel-miner/protocol";
import { makeBurstTextures, paintBlast } from "./burst-art";
import { itemIconCanvas } from "./item-icons";
import { drawMagnetZigs, makeMudTexture } from "./hazard-art";

const { effects } = PROTOTYPE_ONLY;
const smokePuffs = [
  [-.05, -.43, .52], [-.48, -.23, .47], [.49, -.16, .46], [.12, -.05, .63],
  [-.47, .19, .44], [.53, .23, .35], [-.13, .34, .43], [.18, .48, .26],
] as const;
const fieldItems: Partial<Record<FieldSnapshot["kind"], string>> = { dirt: "dirt_block", red_magnet: "red_magnet", blue_magnet: "blue_magnet" };
const puffCount = 7;
const starCount = 6;
const turn = Math.PI * 2;

export class EffectRenderer {
  private readonly shared: Phaser.GameObjects.Graphics;
  private readonly visibleOnlyToMiner: Phaser.GameObjects.Graphics;
  private readonly radarLabels: Phaser.GameObjects.Layer;
  private readonly burstLayer: Phaser.GameObjects.Layer;
  private readonly itemLayer: Phaser.GameObjects.Layer;
  private readonly burstTextures: ReturnType<typeof makeBurstTextures>;
  private readonly mudTexture: string;
  private readonly bursts = new Map<string, { puffs: Phaser.GameObjects.Image[]; stars: Phaser.GameObjects.Image[] }>();
  private readonly curses = new Map<string, { image: Phaser.GameObjects.Image; origin?: { x: number; y: number } }[]>();
  private readonly items = new Map<string, Phaser.GameObjects.Image>();
  private seenBlasts = new Set<string>();
  private readonly marks = new Map<number, Phaser.GameObjects.Text>();
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  constructor(private readonly scene: Phaser.Scene) {
    this.shared = scene.add.graphics();
    this.itemLayer = scene.add.layer();
    this.visibleOnlyToMiner = scene.add.graphics();
    this.radarLabels = scene.add.layer();
    this.burstLayer = scene.add.layer();
    this.burstTextures = makeBurstTextures(scene.textures);
    this.mudTexture = makeMudTexture(scene.textures);
    scene.events.once("shutdown", () => {
      for (const key of [...this.burstTextures.smoke, this.burstTextures.star, this.mudTexture]) scene.textures.remove(key);
    });
  }

  private draw(g: Phaser.GameObjects.Graphics, field: FieldSnapshot): void {
    const { x, y, radius: r, kind } = field;
    if (kind === "smoke") {
      this.drawSmoke(g, field);
      return;
    }
    if (kind === "spring") {
      g.lineStyle(3, 0x425e6b, 1).beginPath().moveTo(x - 5, y - 12)
        .lineTo(x + 7, y - 8).lineTo(x - 6, y - 3).lineTo(x + 7, y + 2)
        .lineTo(x - 6, y + 7).lineTo(x + 5, y + 12).strokePath();
      return;
    }
    if (kind === "blast") {
      paintBlast(g, field, this.reducedMotion.matches);
      return;
    }
    if (kind === "radar") {
      g.lineStyle(3, 0xffe999, Math.min(1, field.seconds * 3)).beginPath()
        .arc(x, y, r, 0, Math.PI, false).strokePath();
      return;
    }
    if (kind === "sonic") {
      g.lineStyle(3, 0xffd268, Math.min(.92, field.seconds * 2)).strokeCircle(x, y, r);
      return;
    }
    if (kind === "red_magnet" || kind === "blue_magnet") drawMagnetZigs(g, field, this.reducedMotion.matches);
  }

  private drawSmoke(g: Phaser.GameObjects.Graphics, { x, y, radius, seconds }: FieldSnapshot): void {
    const age = effects.smoke.seconds - seconds;
    const growth = this.reducedMotion.matches ? 1 : Math.min(1, age / .77);
    const bloom = 1 - (1 - growth) ** 2;
    const radiusNow = radius * (.16 + .84 * bloom);
    const fog = Math.min(1, growth * 2, seconds / 1.65);
    const lobes = smokePuffs.map(([dx, dy, size], i) => {
      const ripple = this.reducedMotion.matches ? 0 : Math.sin(age * 2.8 + i * 1.9) * .045;
      return { x: x + (dx + ripple) * radiusNow, y: y + (dy + ripple) * radiusNow, r: radiusNow * (size + ripple) };
    });
    g.fillStyle(0x343b32, fog * .97);
    for (const puff of lobes) g.fillCircle(puff.x, puff.y, puff.r + 1.8);
    g.fillStyle(0x73766a, fog * .95);
    for (const puff of lobes) g.fillCircle(puff.x, puff.y, puff.r);
    for (const [i, puff] of lobes.entries()) {
      g.fillStyle(i < 4 ? 0x9e9f8b : 0x858778, fog * .83)
        .fillCircle(puff.x - puff.r * .12, puff.y - puff.r * .18, puff.r * .78);
    }
  }

  private syncFieldItems(fields: readonly FieldSnapshot[]): void {
    const used = new Set<string>();
    for (const field of fields) {
      const id = fieldItems[field.kind];
      if (!id) continue;
      const instance = `${field.kind}:${field.serial}`;
      used.add(instance);
      const key = `object-icon-${id}`;
      let icon = this.items.get(instance);
      if (!icon) {
        if (!this.scene.textures.exists(key)) this.scene.textures.addCanvas(key, itemIconCanvas(id));
        icon = this.scene.add.image(field.x, field.y, key).setScale(.65);
        this.itemLayer.add(icon);
        this.items.set(instance, icon);
      }
      if (field.kind !== "dirt") {
        icon.setAlpha(Math.min(1, field.seconds * 2.4));
        continue;
      }
      const { x, y, radius, seconds } = field;
      const config = effects.dirt;
      if (seconds > config.seconds && !this.reducedMotion.matches) {
        const flight = 1 - (seconds - config.seconds) / config.flightSeconds;
        icon.setPosition(x + (1 - flight) * 160, y - (1 - flight) * 62 - Math.sin(Math.PI * flight) * 88)
          .setRotation((flight - .35) * 5).setScale(.64 + .13 * flight);
      } else {
        const elapsed = Math.max(0, config.seconds - seconds);
        const spread = this.reducedMotion.matches ? 1 : 1 - Math.exp(-elapsed * 17);
        if (icon.texture.key !== this.mudTexture) icon.setTexture(this.mudTexture).setRotation(0);
        icon.setPosition(x, y).setDisplaySize(radius * (1.06 + spread * 1.10), radius * (.85 + spread * 1.28))
          .setAlpha(.71 * Math.min(1, seconds * 2));
      }
    }
    for (const [key, icon] of this.items) {
      if (!used.has(key)) { icon.destroy(); this.items.delete(key); }
    }
  }

  private syncCurses(state: GameSnapshot, fields: readonly FieldSnapshot[]): void {
    const used = new Set<string>();
    const texture = "object-icon-curse_skull";
    for (const field of fields) {
      if (field.kind !== "curse") continue;
      const key = `${state.world.seed}:${field.serial}`;
      used.add(key);
      let skulls = this.curses.get(key);
      if (!skulls) {
        if (!this.scene.textures.exists(texture)) this.scene.textures.addCanvas(texture, itemIconCanvas("curse_skull"));
        skulls = Array.from({ length: 5 }, () => {
          const image = this.scene.add.image(field.x, field.y, texture).setVisible(false);
          this.burstLayer.add(image);
          return { image };
        });
        this.curses.set(key, skulls);
      }
      const age = effects.curseVisualSeconds - field.seconds;
      for (const [index, skull] of skulls.entries()) {
        const life = age - index * .16;
        if (life < 0) continue;
        skull.origin ??= { x: field.x, y: field.y };
        const elapsed = Math.min(1, life / (effects.curseVisualSeconds - index * .16));
        const side = index % 2 === 0 ? -1 : 1;
        const distance = (32 + index * 9) * elapsed;
        const x = skull.origin.x + side * distance + (this.reducedMotion.matches ? 0 : 5 * Math.sin(life * 4 + index));
        skull.image.setVisible(true).setPosition(x, skull.origin.y - life * (34 + index * 7))
          .setScale(.28 + elapsed * .84).setRotation(side * (.16 + index * .08 + elapsed * .3))
          .setAlpha(.77 * Math.min(1, life * 8) * (1 - elapsed) ** 1.2);
      }
    }
    for (const [key, skulls] of this.curses) {
      if (used.has(key)) continue;
      for (const { image } of skulls) image.destroy();
      this.curses.delete(key);
    }
  }

  private syncTransformations(state: GameSnapshot, minerMask: number): void {
    const used = new Set<string>();
    const sources = [
      { phase: "mining", mask: 0, fields: state.effects?.fields ?? [] },
      { phase: "deployment", mask: minerMask, fields: state.world.placementEffects ?? [] },
    ];
    const duration = effects.transformationSeconds;
    for (const source of sources) for (const field of source.fields) {
      if (field.kind !== "magic") continue;
      const { x, y, radius } = field;
      const key = `${source.phase}:${state.world.seed}:${field.serial}`;
      used.add(key);
      let burst = this.bursts.get(key);
      if (!burst) {
        const sprite = (key: string) => {
          const image = this.scene.add.image(x, y, key);
          this.burstLayer.add(image);
          image.cameraFilter = source.mask;
          return image;
        };
        burst = {
          puffs: Array.from({ length: puffCount }, () => sprite(this.burstTextures.smoke[0])),
          stars: Array.from({ length: starCount }, () => sprite(this.burstTextures.star)),
        };
        this.bursts.set(key, burst);
      }
      const progress = 1 - Math.min(1, field.seconds / duration);
      const reduced = this.reducedMotion.matches;
      const fly = reduced ? .43 : 1 - Math.exp(-4.8 * progress);
      const swell = progress < .23 ? .2 + .95 * (1 - (1 - progress / .23) ** 2)
        : progress < .57 ? 1.15 - .15 * (progress - .23) / .34 : (1 - progress) / .43;
      for (const [i, cloud] of burst.puffs.entries()) {
        const angle = i * turn / puffCount + .46 * (field.serial ?? 0);
        const distance = radius * (.94 + i % 3 * .23) * fly;
        const frame = this.burstTextures.smoke[Math.min(3, Math.floor(progress * 4.5))];
        if (cloud.texture.key !== frame) cloud.setTexture(frame);
        cloud.setPosition(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance)
          .setScale(radius / 44 * (.83 + i % 3 * .13) * swell)
          .setRotation(angle + (reduced ? 0 : progress * .55))
          .setAlpha(Math.min(1, (1 - progress) * 3.3));
      }
      for (const [i, star] of burst.stars.entries()) {
        const angle = i * turn / starCount + .8 + .46 * (field.serial ?? 0);
        const travel = radius * (1.25 + i % 3 * .29) * (reduced ? .5 : 1 - Math.exp(-5.8 * progress));
        const sparkle = reduced ? .85 : .83 + .17 * Math.sin(progress * 25 + i);
        star.setPosition(x + Math.cos(angle) * travel, y + Math.sin(angle) * travel + radius * progress ** 2 * .64)
          .setScale(radius / 42 * sparkle * Math.min(1, (1 - progress) * 3.4))
          .setRotation(angle / 3).setAlpha(Math.min(1, (1 - progress) * 3.4));
      }
    }
    for (const [key, { puffs, stars }] of this.bursts) {
      if (used.has(key)) continue;
      for (const sprite of [...puffs, ...stars]) sprite.destroy();
      this.bursts.delete(key);
    }
  }

  private syncBlastShake(state: GameSnapshot, fields: readonly FieldSnapshot[], cameras: Readonly<Record<PlayerId, Phaser.Cameras.Scene2D.Camera>>): void {
    const seen = new Set<string>();
    let impulse = 0;
    let total = 0;
    for (const field of fields) {
      if (field.kind !== "blast") continue;
      const key = `${state.world.seed}:${field.serial}`;
      seen.add(key);
      total += (field.radius / effects.tnt.radius) ** 2;
      if (!this.seenBlasts.has(key)) impulse += (field.radius / effects.tnt.radius) ** 2;
    }
    this.seenBlasts = seen;
    if (impulse === 0 || this.reducedMotion.matches) return;
    const force = Math.min(1.55, Math.sqrt(total));
    for (const camera of Object.values(cameras)) camera.shake(170 + 170 * force, .007 * force, true);
  }

  private syncRadar(state: GameSnapshot, mask: number): void {
    this.radarLabels.cameraFilter = mask;
    const live = new Set<number>();
    for (const mark of state.effects?.revealed ?? []) {
      const item = state.world.items.find((candidate) => candidate.id === mark.id);
      if (!item) continue;
      live.add(item.id);
      let label = this.marks.get(item.id);
      if (!label) {
        label = this.scene.add.text(0, 0, "", {
          fontFamily: "Microsoft YaHei, sans-serif", fontStyle: "bold", fontSize: "19px",
          color: "#fff1a4", stroke: "#3a261d", strokeThickness: 4,
        }).setOrigin(.5, 1);
        this.radarLabels.add(label);
        this.marks.set(item.id, label);
      }
      label.setPosition(item.x, item.y - item.radius).setText(`$${mark.value}`);
    }
    for (const [id, label] of this.marks) if (!live.has(id)) { label.destroy(); this.marks.delete(id); }
  }

  sync(state: GameSnapshot, cameras: Readonly<Record<PlayerId, Phaser.Cameras.Scene2D.Camera>>): void {
    const mask = cameras[state.miner === "p1" ? "p2" : "p1"].id;
    this.shared.clear();
    this.visibleOnlyToMiner.clear();
    this.visibleOnlyToMiner.cameraFilter = mask;
    const fields = state.effects?.fields ?? [];
    for (const field of fields) {
      if (field.kind === "magic") continue;
      this.draw(field.kind === "smoke" || field.kind === "radar" ? this.visibleOnlyToMiner : this.shared, field);
    }
    this.syncFieldItems(fields);
    this.syncCurses(state, fields);
    this.syncTransformations(state, cameras[state.miner].id);
    this.syncBlastShake(state, fields, cameras);
    this.syncRadar(state, mask);
  }
}

