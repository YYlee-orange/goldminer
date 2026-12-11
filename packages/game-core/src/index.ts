import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import { playerIds } from "@duel-miner/protocol";
import type { GameCommand, GameSnapshot, GuessResult, MatchPhase, PlayerId, ShopOffer } from "@duel-miner/protocol";
import { Deployment } from "./deployment.js";
import { otherPlayer, stock, Wallet } from "./economy.js";
import { guessUntilWinner } from "./guess.js";
import { HookController } from "./hook.js";
import { MiningShop } from "./mining-shop.js";
import { generateMine, randomFrom } from "./mining-world.js";
import type { MineObject } from "./mining-world.js";
import { canTargetItem, TurnEffects } from "./turn-effects.js";

const { turn, transitions, shop } = PROTOTYPE_ONLY;
const rounds = 3;
const interludes: readonly MatchPhase[] = [
  "round_setup", "rock_paper_scissors", "turn_result", "role_switch", "round_result", "overtime",
];

export interface GameSession {
  advance(seconds: number): void;
  dispatch(command: GameCommand): boolean;
  canPlaceObstacle(playerId: PlayerId, itemId: string, x: number, y: number): boolean;
  canUseTarget(playerId: PlayerId, itemId: string, x: number, y: number): boolean;
  getSnapshot(): GameSnapshot;
}

export function canPreviewTarget(state: GameSnapshot, player: PlayerId, itemId: string, x: number, y: number, instant: boolean): boolean {
  if (state.miner === player) return false;
  const available = state.players[player].inventory.find((entry) => entry.itemId === itemId)?.quantity ?? 0;
  if (instant) return state.phase === "mining" && canTargetItem(itemId, available, { x, y });
  return state.phase === "obstacle_deployment" && Deployment.preview(state.world.items, available, itemId, x, y);
}

export class LocalGameSession implements GameSession {
  private readonly random: () => number;
  private readonly wallets = { p1: new Wallet(), p2: new Wallet() };
  private phase: MatchPhase = "match_start";
  private time = 0;
  private round = 1;
  private turnNumber = 1;
  private overtime = false;
  private guess: GuessResult | null = null;
  private tieBreak: GuessResult | null = null;
  private winner: PlayerId | null = null;
  private miner: PlayerId = "p1";
  private earnings = 0;
  private mapSeed = 0;
  private objects: MineObject[] = [];
  private hook = new HookController();
  private effects: TurnEffects | null = null;
  private deploy = new Deployment();
  private sharedShop: MiningShop | null = null;
  private shopSeed = 0;
  private privateOffers: Record<PlayerId, ShopOffer[]> = { p1: [], p2: [] };
  private refreshes = { p1: 0, p2: 0 };
  private done = { p1: false, p2: false };
  private snapshot: GameSnapshot | undefined;

  constructor(seed = Math.floor(Math.random() * 0x1_0000_0000)) {
    this.random = randomFrom(seed);
  }

  private enter(phase: MatchPhase, seconds = 0): void {
    this.phase = phase;
    this.time = seconds;
  }

  private nextSeed(): number {
    return Math.floor(this.random() * 0x1_0000_0000);
  }

  private startMatch(): void {
    for (const id of playerIds) this.wallets[id].resetLottery(this.random);
    this.round = 1;
    this.turnNumber = 1;
    this.overtime = false;
    this.guess = null;
    this.tieBreak = null;
    this.winner = null;
    this.objects = [];
    this.hook = new HookController();
    this.effects = null;
    this.deploy = new Deployment();
    this.earnings = 0;
    this.sharedShop = null;
    this.privateOffers = { p1: [], p2: [] };
    this.refreshes = { p1: 0, p2: 0 };
    this.done = { p1: false, p2: false };
    this.enter("round_setup", transitions.setup);
  }

  private prepareTurn(): void {
    this.earnings = 0;
    this.mapSeed = this.nextSeed();
    this.objects = generateMine(this.mapSeed);
    this.hook = new HookController();
    this.hook.begin();
    this.effects = null;
    this.deploy = new Deployment();
    this.enter("obstacle_deployment", turn.deploymentSeconds);
  }

  private beginMining(): void {
    this.deploy.commit(this.wallets[otherPlayer(this.miner)]);
    this.hook.begin();
    this.effects = new TurnEffects(this.objects, this.hook, this.wallets[this.miner], this.random, this.overtime ? 2 : 1);
    const bonus = this.effects.begin();
    this.enter("mining", (this.overtime ? turn.miningSeconds / 2 : turn.miningSeconds) + bonus);
  }

  private finishRound(): void {
    if (this.round < rounds && !this.overtime) {
      this.sharedShop = new MiningShop(this.random, this.guess?.winner ?? "p1");
      this.shopSeed = this.nextSeed();
      this.done = { p1: false, p2: false };
      this.enter("mining_shop", shop.miningSeconds);
      return;
    }

    const difference = this.wallets.p1.cash - this.wallets.p2.cash;
    if (difference === 0 && !this.overtime) {
      this.overtime = true;
      this.enter("overtime", transitions.overtime);
    } else {
      if (difference === 0) this.tieBreak = guessUntilWinner(this.random);
      this.winner = this.tieBreak?.winner ?? (difference > 0 ? "p1" : "p2");
      this.enter("match_result");
    }
  }

  private nextPhase(): void {
    switch (this.phase) {
      case "round_setup":
        this.guess = guessUntilWinner(this.random);
        this.miner = this.guess.winner;
        this.enter("rock_paper_scissors", transitions.guess);
        break;
      case "rock_paper_scissors":
        this.turnNumber = 1;
        this.prepareTurn();
        break;
      case "obstacle_deployment":
        this.beginMining();
        break;
      case "mining":
        this.hook.stop();
        this.effects = null;
        this.wallets[this.miner].cash += this.earnings;
        this.enter("turn_result", transitions.turnResult);
        break;
      case "turn_result":
        if (this.turnNumber === 1) this.enter("role_switch", transitions.roleSwitch);
        else this.enter("round_result", transitions.roundResult);
        break;
      case "role_switch":
        this.turnNumber = 2;
        this.miner = otherPlayer(this.miner);
        this.prepareTurn();
        break;
      case "round_result":
        this.finishRound();
        break;
      case "mining_shop":
        this.sharedShop = null;
        this.privateOffers = {
          p1: stock(this.random, shop.offers, false),
          p2: stock(this.random, shop.offers, false),
        };
        this.done = { p1: false, p2: false };
        this.refreshes = { p1: shop.refreshes, p2: shop.refreshes };
        this.enter("obstacle_shop", shop.obstacleSeconds);
        break;
      case "obstacle_shop":
        this.privateOffers = { p1: [], p2: [] };
        this.refreshes = { p1: 0, p2: 0 };
        this.round++;
        this.enter("round_setup", transitions.setup);
        break;
      case "overtime":
        this.enter("round_setup", transitions.setup);
        break;
    }
  }

  dispatch(command: GameCommand): boolean {
    const { playerId, type } = command;
    if (!playerIds.includes(playerId)) return false;
    switch (type) {
      case "start_match":
        if (this.phase !== "match_start" && this.phase !== "match_result") return false;
        this.startMatch();
        break;
      case "continue":
        if (!interludes.includes(this.phase)) return false;
        this.nextPhase();
        break;
      case "test_skip_phase":
        if (!PROTOTYPE_ONLY.testing.skipPhases || this.time <= 0) return false;
        this.nextPhase();
        break;
      case "begin_mining":
        if (this.phase !== "obstacle_deployment" || playerId === this.miner) return false;
        this.beginMining();
        break;
      case "place_obstacle":
        if (this.phase !== "obstacle_deployment" || playerId === this.miner ||
            !this.deploy.place(this.objects, this.wallets[playerId], command.itemId, command.x, command.y)) return false;
        break;
      case "launch_hook":
        if (this.phase === "mining" && playerId === this.miner) {
          if (!this.effects?.launch()) return false;
        } else if (!this.sharedShop?.hooks[playerId].launch()) {
          return false;
        }
        break;
      case "move_miner":
        if (this.phase !== "mining" || playerId !== this.miner || !this.effects?.move(command.x)) return false;
        break;
      case "pull_hook":
        if (this.phase !== "mining" || playerId !== this.miner || !this.effects?.pullHook()) return false;
        break;
      case "use_item":
        if (!this.effects?.use(command.itemId, this.wallets[playerId], playerId === this.miner, command.target)) return false;
        break;
      case "end_shop":
        if (this.phase !== "mining_shop" && this.phase !== "obstacle_shop") return false;
        this.done[playerId] = true;
        if (this.done.p1 && this.done.p2) this.nextPhase();
        break;
      case "buy_offer": {
        if (this.phase !== "obstacle_shop") return false;
        const offers = this.privateOffers[playerId];
        const offer = offers.find((candidate) => candidate.id === command.offerId);
        if (!offer || offer.sold || !this.wallets[playerId].buy(offer.itemId, offer.price)) return false;
        offers[offers.indexOf(offer)] = { ...offer, sold: true };
        break;
      }
      case "refresh_shop": {
        if (this.phase !== "obstacle_shop" || this.refreshes[playerId] === 0 || this.done[playerId]) return false;
        this.refreshes[playerId]--;
        const offset = (shop.refreshes - this.refreshes[playerId]) * shop.offers;
        this.privateOffers[playerId] = stock(this.random, shop.offers, false).map((offer) => ({ ...offer, id: offer.id + offset }));
        break;
      }
      default:
        return false;
    }
    this.snapshot = undefined;
    return true;
  }

  advance(seconds: number): void {
    if (!Number.isFinite(seconds) || seconds <= 0 || this.time <= 0) return;
    this.snapshot = undefined;
    while (seconds > 0 && this.time > 0) {
      const elapsed = Math.min(seconds, this.time, this.effects ? PROTOTYPE_ONLY.effects.step : Infinity);
      const result = this.effects?.advance(elapsed);
      if (this.phase === "obstacle_deployment") {
        this.deploy.advance(elapsed);
        this.hook.advance(this.objects, elapsed);
      }
      if (result) this.earnings += result.earned * (this.overtime ? 2 : 1);
      this.sharedShop?.advance(elapsed, this.wallets);
      this.time = Math.max(0, this.time - elapsed - (result?.penalty ?? 0));
      seconds -= elapsed;
      if (this.time === 0) this.nextPhase();
    }
  }

  canPlaceObstacle(playerId: PlayerId, itemId: string, x: number, y: number): boolean {
    return this.phase === "obstacle_deployment" && playerId === otherPlayer(this.miner)
      && this.deploy.canPlace(this.objects, this.wallets[playerId], itemId, x, y);
  }

  canUseTarget(playerId: PlayerId, itemId: string, x: number, y: number): boolean {
    return playerId === otherPlayer(this.miner) && Boolean(this.effects?.canTarget(itemId, this.wallets[playerId], { x, y }));
  }

  forfeit(winner: PlayerId): boolean {
    if (this.phase === "match_start" || this.phase === "match_result") return false;
    if (this.phase === "mining") this.wallets[this.miner].cash += this.earnings;
    this.hook.stop();
    this.effects = null;
    this.sharedShop = null;
    this.privateOffers = { p1: [], p2: [] };
    this.winner = winner;
    this.tieBreak = null;
    this.enter("match_result");
    this.snapshot = undefined;
    return true;
  }

  getSnapshot(): GameSnapshot {
    if (this.snapshot) return this.snapshot;
    const shopping = this.phase === "mining_shop" || this.phase === "obstacle_shop";
    const view = (id: PlayerId) => this.wallets[id].snapshot(
      shopping ? "shopper" : id === this.miner ? "miner" : "saboteur",
      this.phase === "obstacle_deployment" && id !== this.miner ? this.deploy.reserved : undefined,
    );
    const sharedShop = this.sharedShop;
    const objects = sharedShop?.products ?? (this.phase === "obstacle_shop" ? [] : this.objects);
    const hooks = sharedShop
      ? { p1: sharedShop.hooks.p1.getSnapshot(), p2: sharedShop.hooks.p2.getSnapshot() }
      : this.phase === "obstacle_shop" ? {} : { [this.miner]: this.hook.getSnapshot() };
    return this.snapshot = Object.freeze({
      phase: this.phase, remainingSeconds: this.time, round: this.round,
      turn: this.turnNumber, overtime: this.overtime, miner: this.miner,
      guess: this.guess, winner: this.winner, tieBreak: this.tieBreak, turnEarnings: this.earnings, effects: this.effects?.snapshot() ?? null,
      players: Object.freeze({ p1: view("p1"), p2: view("p2") }),
      offers: Object.freeze({
        p1: Object.freeze(this.privateOffers.p1.map((offer) => Object.freeze({ ...offer }))),
        p2: Object.freeze(this.privateOffers.p2.map((offer) => Object.freeze({ ...offer }))),
      }),
      finishedShopping: Object.freeze({ ...this.done }),
      shopRefreshes: Object.freeze({ ...this.refreshes }),
      world: Object.freeze({
        seed: sharedShop ? this.shopSeed : this.mapSeed,
        items: Object.freeze(objects.map((object) => Object.freeze({ ...object }))),
        hooks: Object.freeze(hooks),
        placementEffects: this.phase === "obstacle_deployment" ? this.deploy.effects() : undefined,
      }),
    });
  }
}

