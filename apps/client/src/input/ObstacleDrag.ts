import { PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import type { GameSnapshot, ItemPreview, PlayerId } from "@duel-miner/protocol";
import { itemIcon } from "../rendering/item-icons";
import type { InputAdapter } from "./InputAdapter";

export interface DropPoint { x: number; y: number; pixelsPerUnit: number }

interface Drag {
  source: HTMLElement;
  player: PlayerId;
  item: string;
  instant: boolean;
  pointer: number;
  startX: number;
  startY: number;
  moved: boolean;
}

export class ObstacleDrag {
  private active: Drag | undefined;
  private remoteItem?: string;

  constructor(
    private readonly input: InputAdapter,
    private readonly ghost: HTMLElement,
    private readonly mirror: HTMLElement,
    private readonly project: (id: PlayerId, x: number, y: number) => DropPoint | undefined,
    private readonly toScreen: (id: PlayerId, point: { x: number; y: number }) => DropPoint | undefined,
  ) {}

  bind(source: HTMLElement, player: PlayerId, item: string, instant = false): void {
    source.addEventListener("pointerdown", (event) => {
      if (this.active || this.input.blocked || event.button !== 0 || !event.isPrimary) return;
      this.active = {
        source, player, item, instant, pointer: event.pointerId,
        startX: event.clientX, startY: event.clientY, moved: false,
      };
      event.preventDefault();
      source.setPointerCapture(event.pointerId);
    });
    source.addEventListener("pointermove", (event) => this.move(event));
    source.addEventListener("pointerup", (event) => this.finish(event));
    source.addEventListener("lostpointercapture", (event) => {
      if (this.active?.pointer === event.pointerId) this.cancel();
    });
    source.addEventListener("pointercancel", (event) => {
      if (this.active?.pointer === event.pointerId) this.cancel();
    });
  }

  private target(event: PointerEvent, drag: Drag) {
    const x = event.clientX;
    const y = event.clientY - (event.pointerType === "touch" ? 22 : 0);
    const rail = drag.source.closest("[data-inventory-rail]")?.getBoundingClientRect();
    const putBack = Boolean(rail && x >= rail.left && x <= rail.right && event.clientY >= rail.top && event.clientY <= rail.bottom);
    const point = putBack ? undefined : this.project(drag.player, x, y);
    return { x, y, point, putBack, valid: Boolean(point && this.input.canPlace(drag.player, drag.item, point.x, point.y, drag.instant)) };
  }

  private move(event: PointerEvent): void {
    const drag = this.active;
    if (!drag || drag.pointer !== event.pointerId || this.input.blocked) return;
    if (!drag.moved) {
      if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 5) return;
      drag.moved = true;
      this.input.clearPlacementFeedback(drag.player);
      drag.source.dataset.dragging = "true";
      this.ghost.replaceChildren(itemIcon(drag.item));
      if (drag.instant && !this.input.online) this.mirror.replaceChildren(itemIcon(drag.item));
      this.ghost.hidden = false;
    }

    const target = this.target(event, drag);
    const { effects } = PROTOTYPE_ONLY;
    const area = drag.item === "smoke_bomb" ? effects.smoke : drag.item === "dirt_block" ? effects.dirt
      : drag.item.endsWith("magnet") ? effects.magnet : undefined;
    const radius = catalog[drag.item].placement?.radius ?? 21;
    this.ghost.style.left = `${target.x}px`;
    this.ghost.style.top = `${target.y}px`;
    this.ghost.style.setProperty("--size", `${Math.max(27, radius * 2 * (target.point?.pixelsPerUnit ?? .85))}px`);
    this.ghost.style.setProperty("--range", `${2 * (area?.radius ?? 0) * (target.point?.pixelsPerUnit ?? 0)}px`);
    this.ghost.toggleAttribute("data-range", Boolean(area && target.valid));
    this.ghost.dataset.valid = String(target.valid || target.putBack);
    if (this.input.online) {
      if (drag.instant) this.input.online.preview(target.point && target.valid ? { itemId: drag.item,
        x: target.point.x, y: target.point.y } : null);
      return;
    }
    const other = drag.player === "p1" ? "p2" : "p1";
    const reflected = drag.instant && target.point ? this.toScreen(other, target.point) : undefined;
    this.mirror.hidden = !reflected;
    if (reflected) {
      this.mirror.dataset.viewer = other;
      this.mirror.style.left = `${reflected.x}px`;
      this.mirror.style.top = `${reflected.y}px`;
      this.mirror.style.setProperty("--size", this.ghost.style.getPropertyValue("--size"));
    }
  }

  showRemote(preview: ItemPreview | null): void {
    const viewer = this.input.viewer;
    const point = preview && viewer && this.toScreen(viewer, preview);
    this.mirror.hidden = !point;
    if (!point || !preview || !viewer) return;
    if (preview.itemId !== this.remoteItem) {
      this.remoteItem = preview.itemId;
      this.mirror.replaceChildren(itemIcon(preview.itemId));
    }
    const radius = catalog[preview.itemId]?.placement?.radius ?? 21;
    this.mirror.dataset.viewer = viewer;
    this.mirror.style.left = `${point.x}px`;
    this.mirror.style.top = `${point.y}px`;
    this.mirror.style.setProperty("--size", `${Math.max(27, radius * 2 * point.pixelsPerUnit)}px`);
  }

  private finish(event: PointerEvent): void {
    const drag = this.active;
    if (!drag || drag.pointer !== event.pointerId) return;
    if (drag.moved) {
      const target = this.target(event, drag);
      if (!target.putBack) this.input.place(drag.player, drag.item, target.valid ? target.point : undefined, drag.instant);
    }
    this.cancel();
  }

  sync(snapshot: GameSnapshot): void {
    const drag = this.active;
    if (drag && (this.input.blocked || snapshot.phase !== (drag.instant ? "mining" : "obstacle_deployment")
      || snapshot.miner === drag.player
      || !snapshot.players[drag.player].inventory.some((entry) => entry.itemId === drag.item && entry.quantity > 0))) {
      this.cancel();
    }
  }

  cancel(): void {
    const drag = this.active;
    if (!drag) return;
    this.active = undefined;
    delete drag.source.dataset.dragging;
    if (drag.source.hasPointerCapture(drag.pointer)) drag.source.releasePointerCapture(drag.pointer);
    this.ghost.hidden = true;
    this.mirror.hidden = true;
    if (drag.instant) this.input.online?.preview(null);
  }
}

