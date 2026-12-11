import Phaser from "phaser";
import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import type { GameSnapshot, PlayerId } from "@duel-miner/protocol";
import type { InputAdapter } from "../input/InputAdapter";
import type { DropPoint } from "../input/ObstacleDrag";
import { MineRenderer } from "../rendering/MineRenderer";
import { EffectRenderer } from "../rendering/EffectRenderer";

const { map, hook } = PROTOTYPE_ONLY;
const playableWidth = Math.min(map.width, 2 * (hook.travel + hook.maxLength * Math.sin(hook.swingArc) + map.edgePadding * 3));
const floorMargin = 12;

export class MiningScene extends Phaser.Scene {
  private mineRenderer!: MineRenderer;
  private effectRenderer!: EffectRenderer;
  private views!: Record<PlayerId, Phaser.Cameras.Scene2D.Camera>;
  private viewer?: PlayerId;
  private layout!: (size: Phaser.Structs.Size) => void;

  constructor(
    private readonly inputAdapter: InputAdapter,
    private readonly updateHud: (snapshot: GameSnapshot) => void,
    private readonly placeBadges: (groundY: number, zoom: number, actorUnit: number) => void,
    private readonly sceneryMotion: () => boolean,
  ) {
    super("local-mining");
  }

  create(): void {
    this.mineRenderer = new MineRenderer(this, this.sceneryMotion);
    this.effectRenderer = new EffectRenderer(this);
    this.views = { p1: this.cameras.main, p2: this.cameras.add() };

    const layout = this.layout = (size: Phaser.Structs.Size) => {
      this.viewer = this.inputAdapter.viewer;
      const split = Math.floor(size.height / 2);
      if (split < 1 || size.width < 1) return;
      const canvas = this.game.canvas.getBoundingClientRect();
      const cssX = canvas.width / size.width;
      const cssY = canvas.height / size.height;
      if (!cssX || !cssY) return;
      const heightPixels = this.viewer ? size.height : split;
      this.views.p1.setViewport(0, 0, size.width, this.viewer ? size.height : split);
      this.views.p2.setViewport(0, this.viewer ? 0 : split, size.width, this.viewer ? size.height : size.height - split);
      this.views.p1.visible = this.viewer !== "p2";
      this.views.p2.visible = this.viewer !== "p1";

      // Keep the reachable mine in frame and pin its floor to the viewport.
      const cssHeight = heightPixels * cssY;
      const headroom = Math.min(cssHeight * .26, cssHeight < 270 ? 50 : 62);
      const zoom = Math.min(size.width / playableWidth, (heightPixels - headroom / cssY) / (map.height + floorMargin));
      const width = Math.ceil(size.width / zoom) + 2;
      const lowerHeight = this.viewer ? size.height : size.height - split;
      const height = Math.ceil(lowerHeight / zoom) + 2;
      const left = (map.width - width) / 2;
      const top = map.height + floorMargin - lowerHeight / zoom;
      for (const view of Object.values(this.views)) {
        view.setZoom(zoom).centerOn(map.width / 2, top + height / 2);
      }
      const actorScale = this.mineRenderer.layout(width, height, left, top, zoom, zoom * cssX);
      const groundY = heightPixels / 2 + (map.surfaceY - (top + height / 2)) * zoom;
      this.placeBadges(groundY * cssY, zoom * cssX, actorScale * zoom * cssY);
    };

    const pointerDown = (pointer: Phaser.Input.Pointer) => {
      const player = this.viewer ?? (pointer.y < this.views.p2.y ? "p1" : "p2");
      const view = this.views[player];
      const point = view.getWorldPoint(pointer.x, pointer.y);
      if (pointer.wasTouch && this.shopProduct(point.x, point.y, view.zoom)) return;
      this.inputAdapter.pointer(player, point.x, point.y);
    };

    layout(this.scale.gameSize);
    this.scale.on(Phaser.Scale.Events.RESIZE, layout);
    this.input.on(Phaser.Input.Events.POINTER_DOWN, pointerDown);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, layout);
      this.input.off(Phaser.Input.Events.POINTER_DOWN, pointerDown);
    });
    this.showSnapshot(0);
  }

  shopItemAt(clientX: number, clientY: number): string | undefined {
    if (!this.views || this.inputAdapter.suspended) return;
    const point = this.dropPoint("p1", clientX, clientY) ?? this.dropPoint("p2", clientX, clientY);
    if (!point) return;
    return this.shopProduct(point.x, point.y, point.pixelsPerUnit);
  }

  private shopProduct(x: number, y: number, zoom: number): string | undefined {
    const state = this.inputAdapter.session.getSnapshot();
    if (state.phase !== "mining_shop") return;
    return state.world.items.find((item) => !item.carried && item.kind === "product"
      && Math.hypot(x - item.x, y - item.y) <= Math.max(item.radius, 9 / zoom))?.itemId;
  }

  dropPoint(id: PlayerId, clientX: number, clientY: number, drag = false): DropPoint | undefined {
    const view = this.views?.[id];
    const canvas = this.game.canvas;
    if (!view || (this.viewer && this.viewer !== id)) return;
    const surface = document.elementFromPoint(clientX, clientY);
    if (surface !== canvas && !(drag && surface?.closest(`.player-view[data-player="${id}"]`)
      && !surface.closest("button, [data-inventory-rail], [data-interlude], .match-lobby"))) return;
    const bounds = canvas.getBoundingClientRect();
    const { width, height } = this.scale.gameSize;
    const x = (clientX - bounds.left) * width / bounds.width;
    const y = (clientY - bounds.top) * height / bounds.height;
    if (x < view.x || x >= view.x + view.width || y < view.y || y >= view.y + view.height) return;
    const world = view.getWorldPoint(x, y);
    return { x: world.x, y: world.y, pixelsPerUnit: view.zoom * bounds.width / width };
  }

  screenPoint(id: PlayerId, world: { x: number; y: number }): DropPoint | undefined {
    const view = this.views?.[id];
    if (!view || (this.viewer && this.viewer !== id)) return;
    const origin = view.getWorldPoint(view.x, view.y);
    const x = (world.x - origin.x) * view.zoom;
    const y = (world.y - origin.y) * view.zoom;
    if (x < 0 || x >= view.width || y < 0 || y >= view.height) return;
    const rect = this.game.canvas.getBoundingClientRect();
    const { width, height } = this.scale.gameSize;
    return { x: rect.left + (view.x + x) * rect.width / width, y: rect.top + (view.y + y) * rect.height / height,
      pixelsPerUnit: view.zoom * rect.width / width };
  }

  update(time: number, delta: number): void {
    if (this.viewer !== this.inputAdapter.viewer) this.layout(this.scale.gameSize);
    if (!this.inputAdapter.suspended) this.inputAdapter.session.advance(delta / 1000);
    this.showSnapshot(time);
  }

  private showSnapshot(time: number): void {
    const snapshot = this.inputAdapter.session.getSnapshot();
    this.inputAdapter.sync(snapshot);
    this.mineRenderer.mineralLayer.cameraFilter = snapshot.phase === "obstacle_deployment"
      ? this.views[snapshot.miner].id
      : 0;
    this.mineRenderer.sync(snapshot, time, this.views[snapshot.miner].id);
    this.effectRenderer.sync(snapshot, this.views);
    this.updateHud(snapshot);
  }
}
