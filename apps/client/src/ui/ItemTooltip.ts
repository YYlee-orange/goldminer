import { EFFECT_RULES as rules, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";

const summaries: Record<string, string> = {
  dynamite: "炸掉钩子当前抓住的东西，让空钩回收。",
  strength_potion: "本局加快拖着物品回收的速度。",
  lucky_clover: "本局自然幸运袋更容易开出道具。",
  stone_collection_book: "持有时，石头收益增加，可叠加。",
  diamond_collection_book: "持有时，钻石收益增加，可叠加。",
  pocket_watch: `下一次挖矿时自动使用，增加 ${rules.watchSeconds} 秒。`,
  lightning_rod: "下一次挖矿时自动使用，本局免疫雷击。",
  scanner_radar: `向地下扫描，标出矿物真实价值 ${rules.radarRevealSeconds} 秒。`,
  sonic_emitter: `装备后钩爪会周期性发出声波驱赶动物，每次放钩消耗一发，共 ${rules.sonicShots} 发。`,
  chain_hook: `下一发最多抓住 ${rules.chainCapacity} 件物品。`,
  transmutation_hook: "下一发抓到的石头变成金块，金块变成石头。",
  rock: "部署一块回收较慢的大石头，占住矿工的钩子。",
  bone: "部署低价值的骨头，消耗矿工的回收时间。",
  tnt_barrel: "被钩到或碰到拖行物品时爆炸，可连锁引爆其他桶。",
  small_mine: "只有阻挠方看得到。拖行物碰到地雷时会被炸掉。",
  cursed_coin: `拾取后触发诅咒，之后成功回收时扣 ${rules.curseSeconds} 秒。`,
  empty_lucky_bag: "被拖回时没有收益。与诅咒金币重叠部署可合成特殊袋。",
  gold_paint: "拖到石头上，让它看起来像金块。",
  gray_paint: "拖到金块上，让它看起来像石头。",
  loaded_spring: "钩爪碰到弹簧时会弹回。",
  pig: "放出跑动的小猪，遇障碍掉头，顺路叼走一块黄金或宝石。",
  bat: "放出在矿场内飞动的蝙蝠，可抢先接住钩子。",
  smoke_bomb: "在投放处升起一团烟雾，遮挡挖矿方视野。",
  flash_bomb: "让挖矿方白屏，随后短暂出现眩晕重影。",
  red_magnet: "吸引附近的钩子，改变出钩方向和绳长。",
  blue_magnet: "推开附近的钩子，改变出钩方向和绳长。",
  lightning_potion: "落雷让挖矿方短暂眩晕，并放掉当前载荷。",
  dirt_block: "在目标处形成泥土区，减慢经过的钩子并遮住矿物。",
};

type Target = { id: string; x: number; y: number };

export class ItemTooltip {
  private source?: HTMLElement;
  private target?: Target;
  private timer?: number;

  constructor(private readonly tip: HTMLElement) {}

  clear(source?: HTMLElement): void {
    if (source && this.source !== source) return;
    window.clearTimeout(this.timer);
    this.timer = undefined;
    this.source?.removeAttribute("aria-describedby");
    this.source = undefined;
    this.target = undefined;
    if (this.tip.matches(":popover-open")) this.tip.hidePopover();
  }

  refresh(): void {
    if (this.source && (!this.source.isConnected || this.source.closest("[hidden]"))) this.clear();
  }

  bind(source: HTMLElement, item: string | ((x: number, y: number) => string | undefined)): void {
    let touch: { x: number; y: number; held: boolean } | undefined;
    let suppressClick = false;
    const schedule = (x: number, y: number, delay: number, onShow?: () => void) => {
      const id = typeof item === "string" ? item : item(x, y);
      if (this.source === source && this.target?.id === id) return;
      this.clear();
      if (!id || !summaries[id]) return;
      this.source = source;
      this.target = { id, x, y };
      this.timer = window.setTimeout(() => {
        if (!source.isConnected || source.closest("[hidden]")) return this.clear(source);
        this.show(source, this.target!, typeof item === "string");
        onShow?.();
      }, delay);
    };
    source.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse" && !event.buttons) schedule(event.clientX, event.clientY, 320);
    });
    source.addEventListener("pointermove", (event) => {
      if (touch) {
        if (Math.hypot(touch.x - event.clientX, touch.y - event.clientY) > 7) {
          touch = undefined;
          this.clear(source);
        }
      } else if (event.pointerType === "mouse" && !event.buttons) {
        schedule(event.clientX, event.clientY, 320);
      } else this.clear(source);
    });
    source.addEventListener("pointerdown", (event) => {
      this.clear(source);
      suppressClick = false;
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      touch = { x: event.clientX, y: event.clientY, held: false };
      schedule(touch.x, touch.y, 520, () => {
        if (touch) touch.held = suppressClick = true;
      });
    });
    source.addEventListener("pointerup", () => {
      if (!touch) return;
      const held = touch.held;
      touch = undefined;
      if (held) this.timer = window.setTimeout(() => this.clear(source), 1250);
      else this.clear(source);
    });
    for (const type of ["pointerleave", "pointercancel", "blur"]) {
      source.addEventListener(type, () => {
        touch = undefined;
        this.clear(source);
      });
    }
    source.addEventListener("click", (event) => {
      if (!suppressClick) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      suppressClick = false;
    }, true);
    source.addEventListener("focusin", (event) => {
      if (event.target instanceof Element && event.target.matches(":focus-visible")) schedule(0, 0, 150);
    });
    source.addEventListener("contextmenu", (event) => {
      if (touch || suppressClick) event.preventDefault();
    });
  }

  private show(source: HTMLElement, { id, x, y }: Target, attached: boolean): void {
    this.tip.querySelector("strong")!.textContent = catalog[id].name;
    this.tip.querySelector("span")!.textContent = summaries[id];
    source.setAttribute("aria-describedby", this.tip.id);
    this.tip.showPopover();
    const anchor = attached ? source.getBoundingClientRect() : new DOMRect(x - 8, y - 8, 16, 16);
    const { offsetWidth, offsetHeight } = this.tip;
    const left = anchor.right + offsetWidth + 12 <= innerWidth ? anchor.right + 8 : anchor.left - offsetWidth - 8;
    this.tip.style.left = `${Math.max(6, left)}px`;
    this.tip.style.top = `${Math.max(6, Math.min(innerHeight - offsetHeight - 6, anchor.top + (anchor.height - offsetHeight) / 2))}px`;
  }
}
