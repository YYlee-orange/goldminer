import type { InputAdapter } from "../input/InputAdapter";
import type { NetworkGameSession } from "../NetworkGameSession";
import { drawGoldButton, drawTitleDesert, drawTitleMotion } from "../rendering/title-art";

const dotBeatMs = 235;

export class StartScreen {
  private readonly canvas: HTMLCanvasElement;
  private readonly backdrop = document.createElement("canvas");
  private readonly start: HTMLButtonElement;
  private readonly cancel: HTMLButtonElement;
  private readonly settingsButton: HTMLButtonElement;
  private readonly settings: HTMLDialogElement;
  private readonly scenery: HTMLInputElement;
  private readonly roomPanel: HTMLDialogElement;
  private readonly roomButton: HTMLButtonElement;
  private readonly localButton: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly label: HTMLElement;
  private readonly dots: HTMLElement;
  private readonly reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly events = new AbortController();
  private readonly resize: ResizeObserver;
  private raf = 0;
  private lastFrame = 0;
  private motionFrame = -Infinity;
  private time = 0;
  private search: number | null = null;
  private dotCount = 0;
  private size = { width: 0, height: 0 };

  constructor(private readonly root: HTMLElement, private readonly input: InputAdapter,
    private readonly network: NetworkGameSession, private readonly playLocal: () => void) {
    root.hidden = false;
    root.parentElement!.setAttribute("data-menu", "");
    root.parentElement!.removeAttribute("data-lobby");
    this.canvas = root.querySelector("[data-title-desert]")!;
    this.start = root.querySelector("[data-match-go]")!;
    this.cancel = root.querySelector("[data-match-cancel]")!;
    this.settingsButton = root.querySelector("[data-settings-open]")!;
    this.settings = root.querySelector("[data-settings-panel]")!;
    this.scenery = root.querySelector("[data-scenery-motion]")!;
    this.roomPanel = root.querySelector("[data-room-panel]")!;
    this.roomButton = root.querySelector("[data-open-room]")!;
    this.localButton = root.querySelector("[data-local-play]")!;
    this.status = root.querySelector("[data-match-status]")!;
    this.label = this.start.querySelector("[data-match-label]")!;
    this.dots = this.start.querySelector("[data-match-dots]")!;
    const goldCanvas = this.start.querySelector("canvas")!;
    const iconDensity = Math.min(3, devicePixelRatio || 1);
    goldCanvas.width = Math.ceil(320 * iconDensity);
    goldCanvas.height = Math.ceil(265 * iconDensity);
    const gold = goldCanvas.getContext("2d");
    if (gold) {
      gold.setTransform(goldCanvas.width / 320, 0, 0, goldCanvas.height / 265, 0, 0);
      drawGoldButton(gold);
    }
    const { signal } = this.events;
    this.start.addEventListener("click", () => { if (!this.input.suspended) network.join({ mode: "match" }); }, { signal });
    this.cancel.addEventListener("click", () => network.leave(), { signal });
    this.localButton.addEventListener("click", () => { if (!this.input.suspended) this.playLocal(); }, { signal });
    this.settingsButton.addEventListener("click", () => this.settings.showModal(), { signal });
    this.roomButton.addEventListener("click", () => this.roomPanel.showModal(), { signal });
    const join = this.roomPanel.querySelector<HTMLFormElement>("[data-room-join]")!;
    const code = join.elements.namedItem("code") as HTMLInputElement;
    code.addEventListener("input", () => { code.value = code.value.toUpperCase(); }, { signal });
    join.addEventListener("submit", (event) => {
      event.preventDefault();
      this.roomPanel.close();
      network.join({ mode: "join", code: code.value });
    }, { signal });
    this.roomPanel.querySelector("[data-create-room]")!.addEventListener("click", () => {
      this.roomPanel.close();
      network.join({ mode: "create" });
    }, { signal });
    this.roomPanel.querySelector("[data-close-room]")!.addEventListener("click", () => this.roomPanel.close(), { signal });
    this.scenery.addEventListener("change", () => this.paint(), { signal });
    this.reduced.addEventListener("change", () => this.paint(), { signal });
    this.resize = new ResizeObserver(() => this.layout());
    this.resize.observe(root);
    this.raf = requestAnimationFrame(this.step);
  }

  get sceneryMotion(): boolean { return this.scenery.checked; }

  syncNetwork(): void {
    if (this.root.hidden) return;
    this.setSearching(this.network.joining);
    const frame = this.network.frame;
    const message = this.network.error || (this.network.resuming ? "正在重连…"
      : frame?.stage === "waiting" ? `房间码 ${frame.code} · 等待对手加入` : "");
    if (this.status.textContent !== message) this.status.textContent = message;
  }

  show(): void {
    this.root.hidden = false;
    this.root.parentElement!.setAttribute("data-menu", "");
    this.resize.observe(this.root);
    this.lastFrame = 0;
    this.raf = requestAnimationFrame(this.step);
    this.syncNetwork();
    this.start.focus({ preventScroll: true });
  }

  hide(): void {
    this.root.hidden = true;
    this.root.parentElement!.removeAttribute("data-menu");
    this.resize.disconnect();
    this.settings.close();
    this.roomPanel.close();
    cancelAnimationFrame(this.raf);
  }

  private setSearching(on: boolean): void {
    if (on === (this.search !== null)) return;
    this.search = on ? 0 : null;
    this.dotCount = 0;
    this.dots.textContent = "";
    this.root.toggleAttribute("data-matching", on);
    this.label.textContent = on ? "匹配中" : "开始匹配";
    this.start.disabled = on;
    this.roomButton.disabled = on;
    this.localButton.disabled = on;
    this.settingsButton.disabled = on;
    this.cancel.hidden = !on;
    (on ? this.cancel : this.start).focus({ preventScroll: true });
  }

  private layout(): void {
    const { clientWidth: width, clientHeight: height } = this.root;
    if (width < 1 || height < 1) return;
    const density = Math.min(2, devicePixelRatio || 1);
    this.size = { width, height };
    this.backdrop.width = this.canvas.width = Math.ceil(width * density);
    this.backdrop.height = this.canvas.height = Math.ceil(height * density);
    const ctx = this.backdrop.getContext("2d")!;
    ctx.setTransform(this.canvas.width / width, 0, 0, this.canvas.height / height, 0, 0);
    drawTitleDesert(ctx, width, height);
    this.paint();
  }

  private paint(): void {
    const { width, height } = this.size;
    if (!width || !height || this.root.hidden) return;
    const ctx = this.canvas.getContext("2d")!;
    ctx.resetTransform();
    ctx.drawImage(this.backdrop, 0, 0);
    ctx.scale(this.canvas.width / width, this.canvas.height / height);
    drawTitleMotion(ctx, width, height, this.sceneryMotion && !this.reduced.matches ? this.time / 1000 : 0);
  }

  private step = (now: number): void => {
    const delta = this.lastFrame && !this.input.suspended ? Math.min(120, now - this.lastFrame) : 0;
    this.lastFrame = now;
    this.time += delta;
    if (this.search !== null) {
      this.search += delta;
      const next = Math.floor(this.search / dotBeatMs) % 4;
      if (next !== this.dotCount) {
        this.dotCount = next;
        this.dots.textContent = ".".repeat(next);
      }
    }
    if (this.sceneryMotion && !this.reduced.matches && now - this.motionFrame >= 34) {
      this.motionFrame = now;
      this.paint();
    }
    this.raf = requestAnimationFrame(this.step);
  };

  destroy(): void {
    this.events.abort();
    this.resize.disconnect();
    cancelAnimationFrame(this.raf);
    this.settings.close();
    this.roomPanel.close();
  }
}
