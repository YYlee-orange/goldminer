import { PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import { playerIds } from "@duel-miner/protocol";
import type { GameSnapshot, GuessResult, Hand, PlayerId } from "@duel-miner/protocol";
import { itemIcon } from "../rendering/item-icons";
import type { ItemTooltip } from "./ItemTooltip";

const choices = ["rock", "paper", "scissors"] as const;
const names: Record<Hand, string> = { rock: "石头", paper: "布", scissors: "剪刀" };
const dealDuration = 1280;

export class RoundOpening {
  private readonly hands: HTMLElement;
  private readonly grants: HTMLElement;
  private guess: GuessResult | null = null;
  private start = 0;
  private delay = 0;
  private frame = -1;

  constructor(private readonly root: HTMLElement, private readonly tooltip: ItemTooltip) {
    this.hands = root.querySelector("[data-opening-hands]")!;
    this.grants = root.querySelector("[data-opening-grants]")!;
  }

  show(snapshot?: GameSnapshot, viewer?: PlayerId): void {
    this.guess = snapshot?.guess ?? null;
    this.root.hidden = !this.guess;
    if (!snapshot || !this.guess) return;
    this.start = performance.now();
    this.frame = -1;
    delete this.hands.dataset.leader;
    this.delay = snapshot.round === 1 && !snapshot.overtime ? dealDuration : 0;
    this.root.dataset.openingBeat = this.delay ? "deal" : "shuffle";
    this.grants.hidden = !this.delay;
    this.grants.toggleAttribute("data-private", Boolean(viewer));
    for (const id of playerIds) {
      const award = this.grants.querySelector<HTMLElement>(`[data-grant="${id}"]`)!;
      const card = this.hands.querySelector<HTMLElement>(`[data-score-card="${id}"]`)!;
      card.querySelector<HTMLElement>(".first-stamp")!.hidden = true;
      award.replaceChildren();
      award.parentElement!.hidden = Boolean(viewer && viewer !== id);
      if (!this.delay || award.parentElement!.hidden) continue;
      const inventory = snapshot.players[id].inventory.flatMap(({ itemId, quantity }) => Array<string>(quantity).fill(itemId));
      for (const [index, itemId] of inventory.entries()) {
        const tile = document.createElement("span");
        tile.className = "grant-item";
        tile.style.setProperty("--deal-delay", `${index * 58 + 95}ms`);
        tile.setAttribute("aria-label", catalog[itemId].name);
        tile.append(itemIcon(itemId));
        award.append(tile);
        this.tooltip.bind(tile, itemId);
      }
    }
  }

  step(reduced: boolean): boolean {
    const guess = this.guess;
    if (!guess) return true;
    const elapsed = performance.now() - this.start - this.delay;
    const revealed = reduced || elapsed >= 1160;
    const frame = revealed ? 99 : Math.max(0, Math.floor(elapsed / 115));
    if (frame !== this.frame) {
      this.frame = frame;
      this.root.dataset.openingBeat = revealed ? "revealed" : elapsed < 0 ? "deal" : "shuffle";
      for (const [index, id] of playerIds.entries()) {
        const card = this.hands.querySelector<HTMLElement>(`[data-score-card="${id}"]`)!;
        const hand = revealed ? guess[id] : choices[(frame + 1 + index * 2) % choices.length];
        const graphic = card.querySelector<HTMLElement>("[data-hand-art]")!;
        graphic.replaceChildren(itemIcon(`hand_${hand}`));
        graphic.dataset.hand = hand;
        card.querySelector("[data-hand-name]")!.textContent = revealed ? names[hand] : "";
        card.querySelector<HTMLElement>(".first-stamp")!.hidden = !revealed || id !== guess.winner;
      }
      if (revealed) this.hands.dataset.leader = guess.winner;
    }
    return reduced || elapsed >= 1460;
  }
}
