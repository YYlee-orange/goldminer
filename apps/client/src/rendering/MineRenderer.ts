import type Phaser from "phaser";
import { PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import type { GameSnapshot, HookSnapshot, MineObjectSnapshot } from "@duel-miner/protocol";
import { mineArt } from "./mine-art";
import { boneTexture, createMineralTextures, isOre, mineralTexture, oreTexture, oreTextureDensity } from "./minerals";
import { itemIconCanvas } from "./item-icons";
import { drawShop, drawShopKeeper, drawShopLights } from "./shop-art";
import { drawWind } from "./surface-motion";
import { drawHookSparks, drawLightning, drawLightningGlow, drawShockSkeleton, drawStrengthAura } from "./character-effects";
import { mudCovers } from "./hazard-art";

const { map, hook, effects } = PROTOTYPE_ONLY;
const hookScale = map.height / 1240;
type Backdrop = "mine" | "mining_shop" | "obstacle_shop";

function texture(scene: Phaser.Scene, key: string): Phaser.Textures.CanvasTexture {
  const result = scene.textures.createCanvas(key, map.width, map.height);
  if (!result) throw new Error(`Could not create canvas texture ${key}`);
  return result;
}

export class MineRenderer {
  readonly mineralLayer: Phaser.GameObjects.Layer;
  private readonly terrain: Phaser.Textures.CanvasTexture;
  private readonly terrainImage: Phaser.GameObjects.Image;
  private readonly rig: Phaser.Textures.CanvasTexture;
  private readonly rigImage: Phaser.GameObjects.Image;
  private readonly motion: Phaser.Textures.CanvasTexture;
  private readonly motionImage: Phaser.GameObjects.Image;
  private readonly backdropShade: Phaser.GameObjects.Rectangle;
  private readonly strikeTexture: Phaser.Textures.CanvasTexture;
  private readonly strikeImage: Phaser.GameObjects.Image;
  private readonly minerals = new Map<number, {
    sprite: Phaser.GameObjects.Image;
    label?: Phaser.GameObjects.Text;
    loot?: Phaser.GameObjects.Image;
  }>();
  private seed: number | undefined;
  private showingStock = false;
  private bounds = { width: map.width as number, height: map.height as number, left: 0, top: 0 };
  private backdrop: Backdrop = "mine";
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private productLabelScale = 1;
  private actorScale = hookScale;
  private rigTop = 0;
  private layerDensity = 1;
  private motionTime = -Infinity;

  constructor(private readonly scene: Phaser.Scene, private readonly sceneryMotion: () => boolean) {
    createMineralTextures(scene.textures);
    this.terrain = texture(scene, "p1-terrain");
    this.terrainImage = scene.add.image(0, 0, this.terrain.key).setOrigin(0);
    this.motion = texture(scene, "surface-motion");
    this.motionImage = scene.add.image(0, 0, this.motion.key).setOrigin(0);
    this.backdropShade = scene.add.rectangle(0, 0, map.width, map.height, 0x16233c).setOrigin(0).setDepth(10).setVisible(false);
    this.mineralLayer = scene.add.layer();
    this.rig = texture(scene, "p1-rig");
    this.rigImage = scene.add.image(0, 0, this.rig.key).setOrigin(0);
    this.strikeTexture = texture(scene, "strike-foreground");
    this.strikeImage = scene.add.image(0, 0, this.strikeTexture.key).setOrigin(0).setDepth(11).setVisible(false);
    scene.events.once("shutdown", () => {
      scene.textures.remove(this.terrain.key);
      scene.textures.remove(this.rig.key);
      scene.textures.remove(this.motion.key);
      scene.textures.remove(this.strikeTexture.key);
    });
  }

  layout(width: number, height: number, left: number, top: number, zoom: number, cssZoom: number): number {
    this.bounds = { width, height, left, top };
    this.layerDensity = Math.min(2, Math.max(1, Math.ceil(zoom * 4) / 4));
    this.productLabelScale = Math.max(1, 8.4 / (17 * cssZoom));
    this.paintBackdrop();

    // Keep the miner's screen proportions when the camera fits a tall split view.
    // The hook and its collision radius still use the same world scale.
    this.actorScale = height / 1240;
    this.rigTop = Math.floor(Math.min(0, top));
    this.resizeLayer(this.rig, this.rigImage, map.width, map.height - this.rigTop, 0, this.rigTop);
    this.resizeLayer(this.strikeTexture, this.strikeImage, map.width, map.surfaceY - this.rigTop + 25, 0, this.rigTop);
    return this.actorScale;
  }

  private resizeLayer(layer: Phaser.Textures.CanvasTexture, image: Phaser.GameObjects.Image,
    width: number, height: number, x: number, y: number): void {
    const density = this.layerDensity;
    layer.setSize(Math.ceil(width * density), Math.ceil(height * density));
    layer.getContext().setTransform(density, 0, 0, density, 0, 0);
    image.setPosition(x, y).setSize(layer.width, layer.height).setScale(1 / density);
  }

  private paintBackdrop(): void {
    const { width, height, left, top } = this.bounds;
    this.resizeLayer(this.terrain, this.terrainImage, width, height, left, top);
    const ctx = this.terrain.getContext();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (this.backdrop === "mine") {
      mineArt.drawLandscape(ctx, width, height, map.surfaceY - top, map.width / 2 - left, false, false);
    } else {
      drawShop(ctx, width, height, map.surfaceY - top, this.backdrop === "obstacle_shop");
    }
    this.terrain.refresh();
    this.backdropShade.setPosition(left, top).setSize(width, height);
    const surfaceHeight = this.backdrop === "mine" ? Math.ceil(map.surfaceY - top + 8) : Math.ceil(height * .79);
    this.resizeLayer(this.motion, this.motionImage, width, surfaceHeight, left, top);
    this.motionTime = -Infinity;
  }

  private paintMotion(time: number): void {
    if (time - this.motionTime < 34) return;
    this.motionTime = time;
    const { width, height, left, top } = this.bounds;
    const ctx = this.motion.getContext();
    const elapsed = this.reducedMotion.matches || !this.sceneryMotion() ? 0 : time / 1000;
    ctx.clearRect(0, 0, width, this.motion.height / this.layerDensity);
    if (this.backdrop === "mine") {
      const ground = map.surfaceY - top;
      const unit = Math.max(.44, Math.min(ground / 145, 1.25));
      mineArt.drawClouds(ctx, width, ground, unit, elapsed);
      mineArt.drawCacti(ctx, width, ground, map.width / 2 - left, elapsed);
      if (elapsed > 0) drawWind(ctx, width, ground, elapsed);
    } else {
      drawShopLights(ctx, width, height, map.surfaceY - top, elapsed);
      drawShopKeeper(ctx, width, height, this.backdrop === "obstacle_shop", elapsed);
    }
    this.motion.refresh();
  }

  private removeMineral(id: number): void {
    const resource = this.minerals.get(id);
    resource?.sprite.destroy();
    resource?.label?.destroy();
    resource?.loot?.destroy();
    this.minerals.delete(id);
  }

  private objectTexture(item: MineObjectSnapshot, time: number): string {
    const appearance = item.appearance ?? item.kind;
    if (isOre(appearance)) return oreTexture(this.scene.textures, appearance, item.radius);
    if (item.kind === "bone") return boneTexture(this.scene.textures, item.itemId === "skull", item.radius);
    const standard = mineralTexture(item.kind);
    if (item.kind !== "product" && item.itemId !== "skull" && this.scene.textures.exists(standard)) return standard;
    const animated = (item.kind === "pig" || item.kind === "bat") && !item.carried && !this.reducedMotion.matches;
    const id = animated ? `${item.kind}-${Math.floor(time / (item.kind === "bat" ? 83 : 114)) % 3}` : item.itemId ?? item.kind;
    const key = `object-icon-${id}`;
    if (!this.scene.textures.exists(key)) this.scene.textures.addCanvas(key, itemIconCanvas(id));
    return key;
  }

  private syncMinerals(items: readonly MineObjectSnapshot[], seed: number, time: number, minerMask: number): void {
    const shopping = this.backdrop === "mining_shop";
    if (this.seed !== seed || this.showingStock !== shopping) {
      for (const id of this.minerals.keys()) this.removeMineral(id);
      this.seed = seed;
      this.showingStock = shopping;
    }

    const live = new Set<number>();
    for (const item of items) {
      live.add(item.id);
      const key = this.objectTexture(item, time);
      let resource = this.minerals.get(item.id);
      if (!resource) {
        const sprite = this.scene.add.image(item.x, item.y, key).setScale(.5);
        this.mineralLayer.add(sprite);
        const label = item.kind === "product" && item.itemId
          ? this.scene.add.text(0, 0, `${catalog[item.itemId].name}  $${item.value}`, {
            fontFamily: "Microsoft YaHei, sans-serif", fontSize: "17px", fontStyle: "bold",
            color: "#fff0b9", stroke: "#3a291f", strokeThickness: 3, resolution: 2,
          }).setOrigin(.5, 0)
          : undefined;
        if (label) this.mineralLayer.add(label);
        resource = { sprite, label };
        this.minerals.set(item.id, resource);
      }
      if (resource.sprite.texture.key !== key) resource.sprite.setTexture(key);
      resource.sprite.setPosition(item.x, item.y);
      resource.sprite.cameraFilter = item.kind === "small_mine" ? minerMask : 0;
      resource.sprite.setFlipX((item.direction ?? 1) < 0);
      if (item.loot) {
        if (!resource.loot) {
          resource.loot = this.scene.add.image(0, 0, oreTexture(this.scene.textures, item.loot, 7)).setScale(1 / oreTextureDensity);
          this.mineralLayer.add(resource.loot);
        }
        resource.loot.setPosition(item.x + (item.direction ?? 1) * 16, item.y + 7);
      }
      if (isOre(item.appearance ?? item.kind) || item.kind === "bone") {
        resource.sprite.setScale(1 / oreTextureDensity);
      } else {
        resource.sprite.setScale(item.kind === "product" ? .59 : item.kind === "tnt_barrel" ? item.radius / 33 : .5);
      }
      if (resource.label) {
        const bottom = this.bounds.top + this.bounds.height;
        resource.label.setPosition(item.x, Math.min(item.y + item.radius + 5, bottom - resource.label.height * this.productLabelScale - 3))
          .setScale(this.productLabelScale)
          .setVisible(!item.carried);
      }
    }
    for (const id of this.minerals.keys()) if (!live.has(id)) this.removeMineral(id);
  }

  private paintRigs(snapshot: GameSnapshot, time: number): void {
    const ctx = this.rig.getContext();
    ctx.clearRect(0, 0, this.rig.width / this.layerDensity, this.rig.height / this.layerDensity);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    const miner = snapshot.world.hooks[snapshot.miner];
    const active = snapshot.effects?.active ?? [];
    const fields = snapshot.effects?.fields ?? [];
    const strike = fields.find(({ kind }) => kind === "lightning");
    const strength = fields.find(({ kind }) => kind === "strength");
    const steady = this.reducedMotion.matches;
    const seconds = steady ? 0 : time / 1000;
    for (const state of Object.values(snapshot.world.hooks) as HookSnapshot[]) {
      const miningRig = state === miner && snapshot.phase === "mining";
      const magic = miningRig && active.some(({ itemId }) => itemId === "transmutation_hook");
      const tipX = state.x - Math.sin(state.angle) * state.length;
      const tipY = state.y + Math.cos(state.angle) * state.length - this.rigTop;
      ctx.save();
      ctx.translate(state.x, state.y - this.rigTop);
      ctx.scale(hookScale, hookScale);
      ctx.translate(-mineArt.pivot.x, -mineArt.pivot.y);
      mineArt.drawHook(ctx, state.angle, state.length / hookScale, state.carrying === null ? 0 : .76, magic);
      ctx.restore();
      if (magic) drawHookSparks(ctx, tipX, tipY, seconds);
      if (state.phase === "attached" && !steady) {
        const x = tipX;
        const y = tipY;
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#ffdf8a";
        ctx.beginPath();
        ctx.moveTo(x - 13, y - 3); ctx.lineTo(x - 20, y - 8);
        ctx.moveTo(x + 13, y - 3); ctx.lineTo(x + 20, y - 8);
        ctx.moveTo(x - 10, y - 9); ctx.lineTo(x - 14, y - 16);
        ctx.moveTo(x + 10, y - 9); ctx.lineTo(x + 14, y - 16);
        ctx.stroke();
      }
      if (miningRig && strike) continue;
      ctx.save();
      ctx.translate(state.x, state.y - this.rigTop);
      ctx.scale(this.actorScale, this.actorScale);
      const rotation = (state.length - hook.restLength) / (this.actorScale * 24) + state.angle * .65;
      const effort = state.phase === "returning" ? (state.carrying === null ? .55 : 1)
        : state.phase === "extending" ? -.45 : 0;
      if (miningRig && active.some(({ itemId }) => itemId === "strength_potion")) {
        const progress = strength ? 1 - strength.seconds / effects.strengthSurgeSeconds : 1;
        ctx.save();
        ctx.globalAlpha = Math.min(1, progress * 7 + .1);
        drawStrengthAura(ctx, seconds, Math.sin(progress * Math.PI), effects.strength.multiplier, effort);
        ctx.restore();
      }
      ctx.translate(-mineArt.pivot.x, -mineArt.pivot.y);
      mineArt.drawRig(ctx, state.angle, rotation, effort, seconds);
      ctx.restore();
    }
    this.rig.refresh();
    const hit = miner && strike;
    this.strikeImage.setVisible(Boolean(hit));
    if (miner && strike) {
      const art = this.strikeTexture.getContext();
      art.clearRect(0, 0, this.strikeTexture.width / this.layerDensity, this.strikeTexture.height / this.layerDensity);
      art.lineCap = art.lineJoin = "round";
      const shock = 1 - strike.seconds / effects.lightningVisualSeconds;
      const scale = this.actorScale;
      const ground = miner.y - this.rigTop;
      const head = ground - 142 * scale;
      drawLightningGlow(art, miner.x + 45 * scale, ground - 74 * scale, scale, shock);
      drawLightning(art, miner.x + 47 * scale, head, head, shock, strike.serial ?? 0, steady);
      art.save();
      art.translate(miner.x, ground);
      art.scale(scale, scale);
      const beat = steady ? 1 : Math.floor(shock * 18) % 3;
      const opacity = Math.min(1, .45 + shock * 10, (1 - shock) * 4) * (beat === 0 ? .82 : 1);
      drawShockSkeleton(art, opacity, beat);
      art.restore();
      this.strikeTexture.refresh();
    }
  }

  sync(snapshot: GameSnapshot, time: number, minerMask: number): void {
    const phase = snapshot.phase;
    const backdrop = phase === "mining_shop" || phase === "obstacle_shop" ? phase : "mine";
    if (this.backdrop !== backdrop) {
      this.backdrop = backdrop;
      this.paintBackdrop();
    }
    this.paintMotion(time);
    const strike = snapshot.effects?.fields.find(({ kind }) => kind === "lightning");
    this.backdropShade.setVisible(Boolean(strike));
    if (strike) this.backdropShade.setAlpha((this.reducedMotion.matches ? .39 : .73) * (strike.seconds / effects.lightningVisualSeconds) ** .7);
    this.syncMinerals(snapshot.world.items, snapshot.world.seed, time, minerMask);
    for (const item of snapshot.world.items) {
      const cover = snapshot.effects?.fields.find((field) => mudCovers(field, item));
      const alpha = cover ? 1 - .6 * Math.min(1, cover.seconds * 2) : 1;
      const resource = this.minerals.get(item.id);
      resource?.sprite.setAlpha(alpha);
      resource?.loot?.setAlpha(alpha);
    }
    this.paintRigs(snapshot, time);
  }
}
