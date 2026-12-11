import type { InputAdapter } from "../input/InputAdapter";
import { mineArt } from "../rendering/mine-art";
import { playerIds, type PlayerId } from "@duel-miner/protocol";

function buildView(root: HTMLElement, viewer: PlayerId, confirm: () => void) {
  const seats = playerIds.map((id) => {
    const node = root.querySelector<HTMLElement>(`[data-seat="${id}"]`)!;
    const own = id === viewer;
    node.querySelector("h2 span")!.textContent = own ? "你" : "对手";
    const canvas = node.querySelector("canvas")!;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.translate(canvas.width / 2, canvas.height / 2);
      const scale = canvas.width / 112;
      ctx.scale(scale, scale);
      ctx.lineJoin = ctx.lineCap = "round";
      mineArt.drawPortrait(ctx);
    }
    const control = document.createElement(own ? "button" : "div");
    if (control instanceof HTMLButtonElement) {
      control.type = "button";
      control.className = "lobby-ready pressable";
      control.addEventListener("click", confirm);
    } else {
      control.className = "lobby-ready lobby-peer";
      control.setAttribute("role", "status");
    }
    const label = document.createElement("span");
    control.append(label);
    node.append(control);
    return { id, node, own, control, label };
  });
  return { root, title: root.querySelector("h1")!, seats };
}

export class MatchLobby {
  private readonly views: ReturnType<typeof buildView>[];
  private readonly ready = new Set<PlayerId>();
  private entryUntil = 0;
  private startAt = Infinity;

  constructor(private readonly game: HTMLElement, roots: Record<PlayerId, HTMLElement>, private readonly input: InputAdapter) {
    this.views = playerIds.map((id) => buildView(roots[id], id, () => this.confirm(id)));
  }

  get visible(): boolean { return this.game.hasAttribute("data-lobby"); }

  open(): void {
    this.startAt = Infinity;
    this.ready.clear();
    this.game.setAttribute("data-lobby", "");
    const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.entryUntil = animate ? performance.now() + 940 : 0;
    for (const view of this.views) view.root.toggleAttribute("data-entering", animate);
    this.render();
    if (!animate) this.focusFirst();
  }

  private focusFirst(): void {
    this.views[this.input.viewer === "p2" ? 1 : 0].root.querySelector("button")!.focus({ preventScroll: true });
  }

  private render(): void {
    const room = this.input.online?.frame;
    const isReady = (id: PlayerId) => room ? room.ready[id] : this.ready.has(id);
    const bothReady = playerIds.every(isReady);
    for (const view of this.views) {
      view.title.textContent = bothReady ? "双方已就绪" : "匹配成功";
      view.root.toggleAttribute("data-starting", bothReady);
      for (const seat of view.seats) {
        const ready = isReady(seat.id);
        seat.node.toggleAttribute("data-confirmed", ready);
        const label = seat.own ? (ready ? "已就绪" : "准备") : (ready ? "对方已就绪" : "等待对方准备");
        if (seat.label.textContent !== label) seat.label.textContent = label;
        if (seat.own) {
          seat.control.setAttribute("aria-disabled", String(ready || this.entryUntil > 0 || this.input.blocked));
          seat.control.setAttribute("aria-label", `${seat.id.toUpperCase()} ${label}`);
        }
      }
    }
  }

  private confirm(id: PlayerId): void {
    if (!this.visible || this.input.blocked || this.entryUntil > 0 || this.ready.has(id)) return;
    if (this.input.online) {
      if (this.input.viewer === id) this.input.online.ready();
      return;
    }
    this.ready.add(id);
    this.render();
    if (this.ready.size === playerIds.length) {
      this.startAt = performance.now() + (matchMedia("(prefers-reduced-motion: reduce)").matches ? 180 : 650);
    }
  }

  step(): void {
    if (this.entryUntil && performance.now() >= this.entryUntil && !this.input.suspended) {
      this.entryUntil = 0;
      for (const view of this.views) view.root.removeAttribute("data-entering");
      this.render();
      this.focusFirst();
    }
    if (this.input.online) {
      this.render();
      if (this.input.online.frame?.stage === "playing") this.game.removeAttribute("data-lobby");
      return;
    }
    if (performance.now() >= this.startAt && this.input.send("start_match", "p1")) this.game.removeAttribute("data-lobby");
  }
}
