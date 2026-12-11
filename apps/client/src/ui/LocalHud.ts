import { EFFECT_RULES, PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import { playerIds } from "@duel-miner/protocol";
import type { GameSnapshot, MatchPhase, PlayerId } from "@duel-miner/protocol";
import type { InputAdapter } from "../input/InputAdapter";
import type { ObstacleDrag } from "../input/ObstacleDrag";
import { itemIcon } from "../rendering/item-icons";
import { MatchLobby } from "./MatchLobby";
import { ResultScores } from "./ResultScores";
import type { ScoreComparison } from "./ResultScores";
import { RoundOpening } from "./RoundOpening";
import type { ItemTooltip } from "./ItemTooltip";

const labels: Record<MatchPhase, string> = {
  match_start: "待开赛", round_setup: "准备本轮", rock_paper_scissors: "猜拳定先手",
  obstacle_deployment: "部署障碍", mining: "挖矿中", turn_result: "本局结束",
  role_switch: "交换角色", round_result: "本轮结束", mining_shop: "挖矿商店",
  obstacle_shop: "阻挠商店", overtime: "加时赛", match_result: "比赛结束",
};
const hands = { rock: "石头", paper: "布", scissors: "剪刀" };
const name = (id: PlayerId) => id.toUpperCase();
const number = new Intl.NumberFormat("zh-CN");
const arrivalStages = new Set<MatchPhase>(["obstacle_deployment", "mining", "mining_shop", "obstacle_shop"]);
const keeperLines = [
  "好眼光！", "给你包好啦！", "带上它，下井用得着。", "挑得准，挖得也准！", "拿稳了，祝你满载！",
] as const;

function element<T extends HTMLElement>(root: ParentNode, selector: string): T {
  const match = root.querySelector<T>(selector);
  if (!match) throw new Error(`Missing element ${selector}`);
  return match;
}

function setText(node: HTMLElement, next: string): void {
  if (node.textContent !== next) node.textContent = next;
}

function button(action: () => void): HTMLButtonElement {
  const control = document.createElement("button");
  control.type = "button";
  control.className = "pressable";
  control.addEventListener("click", action);
  return control;
}

function createPanel(id: PlayerId, template: HTMLTemplateElement, root: HTMLElement, input: InputAdapter) {
  const fragment = template.content.cloneNode(true) as DocumentFragment;
  const section = element(fragment, ".player-view");
  section.dataset.player = id;
  section.setAttribute("aria-label", `${name(id)} 视口`);
  element(section, "[data-player-label]").textContent = `${name(id)}（我）`;
  const result = element(section, "[data-interlude]");
  const resultTitle = element(result, "[data-result-title]");
  resultTitle.id = `result-title-${id}`;
  element(result, ".match-panel").setAttribute("aria-labelledby", resultTitle.id);
  for (const label of section.querySelectorAll<HTMLElement>(`[data-result-seat="${id}"]`)) {
    label.prepend("我 · ");
    label.dataset.self = "";
  }
  const launch = element<HTMLButtonElement>(section, "[data-launch]");
  const ready = element<HTMLButtonElement>(section, "[data-ready]");
  const end = element<HTMLButtonElement>(section, "[data-end-shop]");
  const refresh = element<HTMLButtonElement>(section, "[data-refresh-shop]");
  refresh.addEventListener("click", () => input.send("refresh_shop", id));
  launch.addEventListener("click", () => input.hookAction(id));
  ready.addEventListener("click", () => input.send("begin_mining", id));
  end.addEventListener("click", () => input.send("end_shop", id));
  const hud = {
    lobby: element(section, ".match-lobby"),
    section,
    result,
    resultTitle,
    grip: element<HTMLButtonElement>(section, "[data-miner-grip]"),
    shopYou: element(section, "[data-shop-you]"),
    refresh,
    role: element(section, "[data-role]"),
    playerLabel: element(section, "[data-player-label]"),
    round: element(section, "[data-round]"),
    phase: element(section, "[data-phase]"),
    time: element(section, "[data-time]"),
    cash: element(section, "[data-cash]"),
    rewards: element(section, "[data-rewards]"),
    arrival: element(section, "[data-stage-arrival]"),
    flash: element(section, "[data-flash-screen]"),
    flashGhost: element<HTMLCanvasElement>(section, "[data-flash-ghost]"),
    watch: element(section, "[data-watch-bonus]"),
    curseLoss: element(section, "[data-curse-loss]"),
    inventory: element(section, "[data-inventory-rail]"),
    inventoryTitle: element(section, "[data-inventory-title]"),
    inventoryList: element(section, "[data-inventory-list]"),
    inventoryEmpty: element(section, "[data-no-obstacles]"),
    passives: element(section, "[data-passives]"),
    shelf: element(section, "[data-shelf]"),
    shelfList: element(section, "[data-shelf-list]"),
    feedback: element(section, "[data-feedback]"),
    bubble: element(section, "[data-keeper-bubble]"),
    launch, ready, end,
    inventoryKey: "",
    passivesKey: "",
    shelfKey: "",
    lastEarnings: 0,
    lastFeedback: undefined as ReturnType<InputAdapter["feedback"]>,
    stunned: false,
    watchActive: false,
    curseSeen: 0,
    curseTick: undefined as { amount: number; start: number } | undefined,
    lastCash: 0,
    shopPhase: undefined as MatchPhase | undefined,
    lastKeeperLine: -1,
  };
  root.append(fragment);
  return hud;
}

interface Presentation {
  title: string;
  context?: string;
  detail?: string;
  emphasis?: string;
  comparison?: ScoreComparison;
  winner?: PlayerId;
  action: string;
}

function interlude(state: GameSnapshot): Presentation | null {
  const round = state.overtime ? "加时赛" : `第 ${state.round} 轮`;
  const cash = {
    label: "剩余现金",
    prefix: "$",
    p1: state.players.p1.cash,
    p2: state.players.p2.cash,
  } as const;
  switch (state.phase) {
    case "rock_paper_scissors":
      return state.guess && { title: "猜拳定先手", context: round, action: "进入部署" };
    case "turn_result":
      return {
        title: `第 ${state.turn} 局结算`, context: round,
        comparison: {
          label: "本局所得",
          prefix: "+",
          p1: state.miner === "p1" ? state.turnEarnings : 0,
          p2: state.miner === "p2" ? state.turnEarnings : 0,
        },
        action: state.turn === 1 ? "交换角色" : "查看本轮结算",
      };
    case "role_switch":
      return { title: "交换角色", context: `${round} · 第 2 局`,
        comparison: { label: "下一局", p1: state.miner === "p1" ? "阻挠方" : "挖矿方", p2: state.miner === "p2" ? "阻挠方" : "挖矿方" },
        action: "进入新矿场" };
    case "round_result":
      return { title: `${round}结算`, comparison: cash, action: !state.overtime && state.round < 3 ? "进入商店" : "查看赛果" };
    case "overtime":
      return { title: "进入加时赛", detail: "双方现金相同。各挖一局，挖矿时长减半，收益翻倍。", action: "继续" };
    case "match_result":
      return {
        title: "比赛结算",
        comparison: cash,
        detail: state.tieBreak ? `决胜猜拳 · P1 ${hands[state.tieBreak.p1]}，P2 ${hands[state.tieBreak.p2]}` : undefined,
        winner: state.winner ?? undefined,
        action: "再来一场",
      };
    default:
      return null;
  }
}

export class LocalHud {
  private readonly panels: Record<PlayerId, ReturnType<typeof createPanel>>;
  private readonly lobby: MatchLobby;
  private readonly results: Record<PlayerId, ReturnType<LocalHud["createResult"]>>;
  private readonly skip = element(document, "#test-skip");
  private readonly wipe = element(document, "#scene-wipe");
  private readonly game = element(document, ".game");
  private readonly reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  private readonly canvasHost = element(document, "#game-canvas");
  private zoom = 1;
  private snapshot?: GameSnapshot;
  private dialogPhase: MatchPhase | undefined;
  private phase: MatchPhase = "match_start";

  constructor(private readonly input: InputAdapter, private readonly drag: ObstacleDrag, private readonly tooltip: ItemTooltip,
    private readonly leaveOnline: () => void) {
    const root = element(document, "#player-views");
    root.replaceChildren();
    const template = element<HTMLTemplateElement>(document, "#player-hud");
    this.panels = { p1: createPanel("p1", template, root, input), p2: createPanel("p2", template, root, input) };
    this.lobby = new MatchLobby(this.game, { p1: this.panels.p1.lobby, p2: this.panels.p2.lobby }, input);
    this.results = { p1: this.createResult("p1"), p2: this.createResult("p2") };
    for (const id of playerIds) this.bindMiner(id);
    this.skip.addEventListener("click", () => this.input.send("test_skip_phase", "p1"));
  }

  openLobby(): void {
    this.game.removeAttribute("data-menu");
    this.lobby.open();
  }

  showPlayer(viewer?: PlayerId): void {
    if (viewer) this.game.dataset.viewer = viewer;
    else delete this.game.dataset.viewer;
    for (const id of playerIds) this.panels[id].section.hidden = Boolean(viewer && viewer !== id);
    delete this.game.dataset.phase;
    this.dialogPhase = undefined;
    this.game.removeAttribute("data-lobby");
    this.tooltip.clear();
  }

  private createResult(id: PlayerId) {
    const { result } = this.panels[id];
    const action = element<HTMLButtonElement>(result, "[data-restart]");
    action.addEventListener("click", () => {
      if (this.input.suspended || this.lobby.visible) return;
      if (this.phase === "match_result") {
        if (this.input.online && !this.input.online.canPlay) {
          this.leaveOnline();
          return;
        }
        for (const panel of Object.values(this.panels)) panel.result.hidden = true;
        this.lobby.open();
      } else {
        if (this.input.send("continue", id) && !this.input.online) {
          for (const panel of Object.values(this.panels)) panel.result.hidden = true;
        }
      }
    });
    return {
      action,
      scores: new ResultScores(element(result, "[data-result-scores]")),
      opening: new RoundOpening(element(result, "[data-round-opening]"), this.tooltip),
    };
  }

  private bindMiner(id: PlayerId): void {
    const { grip } = this.panels[id];
    let drag: { pointer: number; clientX: number; worldX: number } | undefined;
    const move = (x: number) => this.input.dispatch({ type: "move_miner", playerId: id, x });
    grip.addEventListener("pointerdown", (event) => {
      const hook = this.snapshot?.world.hooks[id];
      if (drag || !hook || event.button !== 0 || this.input.suspended || hook.phase !== "swinging") return;
      drag = { pointer: event.pointerId, clientX: event.clientX, worldX: hook.x };
      grip.setPointerCapture(event.pointerId);
    });
    grip.addEventListener("pointermove", (event) => {
      if (drag?.pointer === event.pointerId && !move(drag.worldX + (event.clientX - drag.clientX) / this.zoom)) {
        grip.releasePointerCapture(event.pointerId);
      }
    });
    grip.addEventListener("lostpointercapture", () => { drag = undefined; });
    grip.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const hook = this.snapshot?.world.hooks[id];
      if (hook && move(hook.x + (event.key === "ArrowLeft" ? -16 : 16))) event.preventDefault();
    });
  }

  placeBadges(groundY: number, zoom: number, actorUnit: number): void {
    this.zoom = zoom;
    this.game.style.setProperty("--ground", `${groundY}px`);
    this.game.style.setProperty("--actor-unit", String(actorUnit));
  }

  private renderFlash(hud: ReturnType<typeof createPanel>, id: PlayerId, seconds: number): void {
    const { flashSeconds, flashAfterimageSeconds } = PROTOTYPE_ONLY.effects;
    const light = Math.max(0, seconds - flashAfterimageSeconds) / flashSeconds;
    const reduced = this.reducedMotion.matches;
    hud.flash.hidden = light === 0;
    hud.flash.style.opacity = (Math.min(1, light * 2.25) * (reduced ? .3 : .96)).toFixed(3);
    const ghost = hud.flashGhost;
    const scene = this.canvasHost.querySelector("canvas");
    const remaining = seconds > 0 && seconds <= flashAfterimageSeconds ? seconds / flashAfterimageSeconds : 0;
    ghost.hidden = reduced || remaining === 0 || !scene;
    if (ghost.hidden || !scene) return;
    const split = this.input.online ? scene.height : Math.floor(scene.height / 2);
    const y = this.input.online || id === "p1" ? 0 : split;
    const height = this.input.online || id === "p1" ? split : scene.height - split;
    const w = Math.max(1, Math.floor(scene.width / 2));
    const h = Math.max(1, Math.floor(height / 2));
    if (ghost.width !== w || ghost.height !== h) { ghost.width = w; ghost.height = h; }
    const ctx = ghost.getContext("2d");
    if (!ctx || height < 1) return;
    ctx.clearRect(0, 0, w, h);
    const strength = remaining ** 1.35;
    const offset = (2 + strength * 15) * scene.width / Math.max(1, scene.clientWidth);
    ctx.globalAlpha = strength * .68;
    ctx.drawImage(scene, 0, y, scene.width, height, -offset, -offset * .22, w, h);
    ctx.globalAlpha = strength * .48;
    ctx.drawImage(scene, 0, y, scene.width, height, offset * .72, offset * .18, w, h);
  }

  private brieflyShow(node: HTMLElement, milliseconds: number, bounce = false): void {
    node.getAnimations().forEach((animation) => animation.cancel());
    const reduced = this.reducedMotion.matches;
    node.animate([
      { opacity: 0, transform: reduced ? "none" : `translateY(${bounce ? 9 : -6}px) scale(${bounce ? .88 : .99})` },
      { opacity: 1, transform: reduced || !bounce ? "none" : "translateY(-2px) scale(1.035)", offset: .12 },
      { opacity: 1, transform: "none", offset: .24 },
      { opacity: 1, transform: "none", offset: .75 },
      { opacity: 0, transform: reduced ? "none" : "translateY(-4px)" },
    ], { duration: milliseconds, easing: "ease-out" });
  }

  private renderClock(hud: ReturnType<typeof createPanel>, snapshot: GameSnapshot): void {
    const lost = snapshot.effects?.curseTimeLost ?? 0;
    const now = performance.now();
    const duration = 720;
    const pending = () => hud.curseTick
      ? hud.curseTick.amount * Math.max(0, 1 - (now - hud.curseTick.start) / duration) : 0;
    if (lost > hud.curseSeen) {
      const deducted = lost - hud.curseSeen;
      hud.curseTick = { amount: pending() + deducted, start: now };
      setText(hud.curseLoss, `−${deducted} 秒`);
      this.brieflyShow(hud.curseLoss, 1250, true);
    } else if (!lost) {
      hud.curseTick = undefined;
    }
    hud.curseSeen = lost;
    const remainder = pending();
    hud.time.toggleAttribute("data-curse-tick", remainder > 0);
    const seconds = Math.ceil(snapshot.remainingSeconds + (this.reducedMotion.matches ? 0 : remainder));
    setText(hud.time, `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`);
  }

  private renderPanel(id: PlayerId, snapshot: GameSnapshot): void {
    const hud = this.panels[id];
    const player = snapshot.players[id];
    const deployment = snapshot.phase === "obstacle_deployment";
    const miningShop = snapshot.phase === "mining_shop";
    const obstacleShop = snapshot.phase === "obstacle_shop";
    const deployer = deployment && id !== snapshot.miner;
    const mining = snapshot.phase === "mining";
    const isMiner = id === snapshot.miner;
    const canLaunch = miningShop || (snapshot.phase === "mining" && id === snapshot.miner);

    setText(hud.playerLabel, miningShop ? name(id) : `${name(id)}（我）`);
    hud.role.hidden = miningShop;
    setText(hud.role, snapshot.phase === "rock_paper_scissors" ? "等待出拳" : player.role === "miner" ? "挖矿方" : player.role === "saboteur" ? "阻挠方"
      : obstacleShop ? "采购方" : id === "p1" ? "左侧矿工" : "右侧矿工");
    const ownHook = snapshot.world.hooks[id];
    hud.section.style.setProperty("--miner-offset", `${ownHook ? (ownHook.x - PROTOTYPE_ONLY.map.width / 2) * this.zoom : 0}px`);
    hud.grip.hidden = !mining || !isMiner || ownHook?.phase !== "swinging" || Boolean(snapshot.effects?.disabledSeconds);
    hud.shopYou.hidden = !miningShop;
    hud.refresh.hidden = !obstacleShop;
    hud.refresh.disabled = snapshot.finishedShopping[id] || snapshot.shopRefreshes[id] === 0;
    setText(hud.refresh, `刷新商品 ${snapshot.shopRefreshes[id]}/${PROTOTYPE_ONLY.shop.refreshes}`);
    setText(hud.round, snapshot.overtime ? `加时 · ${snapshot.turn}/2`
      : mining || deployment ? `第 ${snapshot.round} 轮 · ${snapshot.turn}/2` : `第 ${snapshot.round} 轮`);
    setText(hud.phase, labels[snapshot.phase]);
    this.renderClock(hud, snapshot);
    const collected = snapshot.phase === "mining" && id === snapshot.miner ? snapshot.turnEarnings : 0;
    setText(hud.cash, number.format(player.cash + collected));
    if (collected > hud.lastEarnings && !this.input.suspended) {
      const reward = document.createElement("span");
      reward.textContent = `+$${number.format(collected - hud.lastEarnings)}`;
      reward.addEventListener("animationend", () => reward.remove(), { once: true });
      hud.rewards.replaceChildren(reward);
    } else if (!mining && hud.lastEarnings > 0) {
      hud.rewards.replaceChildren();
    }
    hud.lastEarnings = collected;

    this.renderFlash(hud, id, isMiner ? snapshot.effects?.flash?.seconds ?? 0 : 0);
    const watchActive = mining && isMiner && Boolean(snapshot.effects?.active.some(({ itemId }) => itemId === "pocket_watch"));
    if (watchActive && !hud.watchActive) {
      hud.watch.replaceChildren(itemIcon("pocket_watch"), `+${EFFECT_RULES.watchSeconds} 秒`);
      this.brieflyShow(hud.watch, 1900, true);
    }
    hud.watchActive = watchActive;
    const canPull = this.input.canPullHook(snapshot, id);
    hud.launch.hidden = !canLaunch;
    hud.launch.disabled = this.input.blocked || (!canPull && snapshot.world.hooks[id]?.phase !== "swinging")
      || (mining && isMiner && Boolean(snapshot.effects?.disabledSeconds));
    setText(element(hud.launch, "[data-hook-action]"), canPull ? "拉钩" : "放钩");
    setText(element(hud.launch, "span"), this.input.online || id === "p1" ? "空格" : "↓");
    hud.ready.hidden = !deployer;
    hud.ready.disabled = this.input.blocked;
    hud.end.hidden = !miningShop && !obstacleShop;
    hud.end.disabled = this.input.blocked || snapshot.finishedShopping[id];
    setText(hud.end, snapshot.finishedShopping[id] ? "已准备结束" : "结束商店");

    const usable = player.inventory.filter(({ itemId, quantity }) => {
      const item = catalog[itemId];
      return quantity > 0 && (deployer ? item.category === "fixed"
        : mining && (isMiner ? item.category === "mining" && !item.passive && item.mode !== "next_turn" : item.category === "instant"));
    });
    hud.inventory.hidden = snapshot.phase === "match_start" || miningShop || obstacleShop;
    hud.inventory.toggleAttribute("data-empty", usable.length === 0);
    setText(hud.inventoryTitle, deployer ? "部署道具" : mining ? (isMiner ? "挖矿道具" : "即时道具") : "道具栏");
    hud.inventoryEmpty.hidden = usable.length > 0;
    const inventoryKey = JSON.stringify([usable, deployer]);
    if (hud.inventoryKey !== inventoryKey) {
      hud.inventoryKey = inventoryKey;
      const scroll = hud.inventoryList.scrollTop;
      hud.inventoryList.replaceChildren(...usable.map(({ itemId, quantity }) => {
        const line = document.createElement("li");
        const info = catalog[itemId];
        const draggable = deployer || info.mode === "target";
        const handle = draggable ? document.createElement("div") : button(() => this.input.use(id, itemId));
        handle.className = "item-handle";
        handle.dataset.item = itemId;
        this.tooltip.bind(handle, itemId);
        if (draggable) {
          handle.dataset.obstacle = itemId;
          this.drag.bind(handle, id, itemId, !deployer);
        } else {
          handle.classList.add("pressable");
          handle.setAttribute("aria-label", `使用${info.name}`);
        }
        handle.append(itemIcon(itemId));
        const count = document.createElement("span");
        count.className = "item-quantity";
        count.textContent = `×${quantity}`;
        line.setAttribute("aria-label", `${info.name} ×${quantity}`);
        line.append(handle, count);
        return line;
      }));
      hud.inventoryList.scrollTop = scroll;
    }
    const passives = mining && isMiner ? [...new Set([
      ...player.inventory.filter((item) => item.quantity > 0 && catalog[item.itemId].passive).map(({ itemId }) => itemId),
      ...(snapshot.effects?.active ?? []).map(({ itemId }) => itemId),
    ])] : [];
    hud.passives.hidden = passives.length === 0 || !hud.flash.hidden;
    const sonic = snapshot.effects?.active.find(({ itemId }) => itemId === "sonic_emitter")?.count;
    const passivesKey = JSON.stringify([passives, sonic]);
    if (hud.passivesKey !== passivesKey) {
      hud.passivesKey = passivesKey;
      hud.passives.replaceChildren(...passives.map((itemId) => {
        const line = document.createElement("li");
        line.setAttribute("aria-label", catalog[itemId].name);
        line.append(itemIcon(itemId));
        if (itemId === "sonic_emitter") {
          const count = document.createElement("small");
          count.textContent = String(sonic);
          line.append(count);
          line.setAttribute("aria-label", `声波发射器 · 剩余 ${sonic} 次`);
        }
        this.tooltip.bind(line, itemId);
        return line;
      }));
    }

    const feedback = this.input.feedback(id);
    const stunned = mining && isMiner && Boolean(snapshot.effects?.disabledSeconds);
    if ((stunned && !hud.stunned) || (feedback && feedback !== hud.lastFeedback)) {
      setText(hud.feedback, stunned ? "雷击眩晕" : feedback?.text ?? "");
      this.brieflyShow(hud.feedback, 1450);
    }
    hud.stunned = stunned;
    hud.lastFeedback = feedback;

    const shopping = miningShop || obstacleShop;
    if (shopping && hud.shopPhase === snapshot.phase && player.cash < hud.lastCash) {
      const choice = Math.floor(Math.random() * (keeperLines.length - Number(hud.lastKeeperLine >= 0)));
      hud.lastKeeperLine = hud.lastKeeperLine >= 0 && choice >= hud.lastKeeperLine ? choice + 1 : choice;
      setText(hud.bubble, keeperLines[hud.lastKeeperLine]);
      this.brieflyShow(hud.bubble, 2700, true);
    }
    hud.shopPhase = shopping ? snapshot.phase : undefined;
    hud.lastCash = player.cash;

    hud.shelf.hidden = !obstacleShop;
    if (obstacleShop) {
      const offers = snapshot.offers[id];
      const key = JSON.stringify([offers, player.cash]);
      if (hud.shelfKey !== key) {
        hud.shelfKey = key;
        hud.shelfList.replaceChildren(...offers.map((offer) => {
          const label = catalog[offer.itemId].name;
          const slot = document.createElement("div");
          slot.className = "counter-slot";
          const product = button(() => {
            this.input.dispatch({ type: "buy_offer", playerId: id, offerId: offer.id });
          });
          product.dataset.offer = String(offer.id);
          product.toggleAttribute("data-sold", offer.sold);
          product.disabled = offer.sold || player.cash < offer.price;
          if (product.disabled) slot.tabIndex = 0;
          const title = document.createElement("span");
          title.textContent = label;
          product.setAttribute("aria-label", `${label}，${offer.sold ? "已售" : offer.price + " 元"}`);
          const price = document.createElement("small");
          price.textContent = offer.sold ? "已售" : `$${number.format(offer.price)}`;
          const tray = document.createElement("span");
          tray.className = "offer-tray";
          tray.append(itemIcon(offer.itemId));
          const tag = document.createElement("span");
          tag.className = "offer-tag";
          tag.append(price, title);
          product.append(tray, tag);
          slot.append(product);
          this.tooltip.bind(slot, offer.itemId);
          return slot;
        }));
      }
    }
  }

  render(snapshot: GameSnapshot): void {
    if (this.game.hasAttribute("data-menu")) return;
    this.snapshot = snapshot;
    const phaseChanged = this.game.dataset.phase !== snapshot.phase;
    this.phase = snapshot.phase;
    if (this.lobby.visible) {
      this.lobby.step();
      return;
    }
    if (phaseChanged) {
      this.game.dataset.phase = this.phase;
      this.tooltip.clear();
      for (const panel of Object.values(this.panels)) {
        for (const transient of [panel.arrival, panel.feedback, panel.bubble, panel.watch, panel.curseLoss]) {
          transient.getAnimations().forEach((animation) => animation.cancel());
        }
      }
    }
    this.drag.sync(snapshot);
    for (const id of this.input.players) this.renderPanel(id, snapshot);
    this.tooltip.refresh();
    if (phaseChanged && arrivalStages.has(this.phase)) {
      const shop = this.phase === "mining_shop" || this.phase === "obstacle_shop";
      if (this.phase !== "mining" && !this.reducedMotion.matches) {
        this.wipe.animate([
          { opacity: 1, transform: "scaleX(1)" },
          { opacity: .8, transform: "scaleX(.72)", offset: .24 },
          { opacity: 0, transform: "scaleX(0)" },
        ], { duration: 390, easing: "cubic-bezier(.22,.7,.29,1)" });
      }
      for (const id of this.input.players) {
        const panel = this.panels[id];
        const miner = id === snapshot.miner;
        const instruction = this.phase === "obstacle_deployment" ? (miner ? "等待对手布置障碍" : "把右侧道具拖进矿场")
          : this.phase === "mining" ? (miner ? "收钩后可按住矿工左右拖动" : "用右侧道具阻挠对手")
          : this.phase === "mining_shop" ? "钩回商品付款，碰对方钩子可击落商品" : "点选台面商品购买";
        setText(element(panel.arrival, "strong"), shop ? labels[this.phase] : `${labels[this.phase]} · ${panel.role.textContent}`);
        setText(element(panel.arrival, "span"), instruction);
        this.brieflyShow(panel.arrival, 2380);
      }
    }
    const result = this.input.suspended ? null : interlude(snapshot);
    const presentation = result && this.input.online?.frame?.forfeit && this.phase === "match_result"
      ? { ...result, detail: "对手离开或重连超时" } : result;
    this.skip.hidden = Boolean(this.input.online) || !PROTOTYPE_ONLY.testing.skipPhases || this.input.suspended
      || Boolean(presentation) || snapshot.remainingSeconds <= 0 || snapshot.phase === "round_setup";
    const nextInterlude = presentation ? this.phase : undefined;
    if (this.dialogPhase !== nextInterlude) {
      this.dialogPhase = nextInterlude;
      for (const id of this.input.players) {
        const { section, result, resultTitle } = this.panels[id];
        const { scores, opening, action } = this.results[id];
        for (const child of section.children) {
          if (child instanceof HTMLElement && child !== result && child !== this.panels[id].lobby) {
            child.inert = Boolean(presentation);
          }
        }
        result.hidden = !presentation;
        opening.show(this.phase === "rock_paper_scissors" && presentation ? snapshot : undefined, this.input.viewer);
        scores.show(presentation?.comparison, presentation?.winner, this.reducedMotion.matches);
        if (!presentation) continue;
        result.dataset.phase = this.phase;
        setText(resultTitle, presentation.title);
        setText(element(result, "[data-match-context]"), `${name(id)}（我）${presentation.context ? ` · ${presentation.context}` : ""}`);
        for (const [selector, value] of [
          ["[data-result-miner]", presentation.detail], ["[data-result-cash]", presentation.emphasis],
        ] as const) {
          const node = element(result, selector);
          setText(node, value ?? "");
          node.hidden = !value;
        }
        setText(action, presentation.action);
      }
    }
    for (const id of this.input.players) {
      const { action, opening, scores } = this.results[id];
      const ready = opening.step(this.reducedMotion.matches);
      action.disabled = !ready || (this.input.blocked && this.phase !== "match_result");
      if (this.phase === "match_result" && this.input.online) {
        setText(action, this.input.online.canPlay ? "再来一场" : "返回开始页");
      }
      scores.step(this.reducedMotion.matches);
    }
  }
}

