import { playerIds } from "@duel-miner/protocol";
import type { PlayerId } from "@duel-miner/protocol";
import { itemIcon } from "../rendering/item-icons";

export type ScoreComparison = { label: string } & (
  | { p1: string; p2: string; prefix?: never }
  | { p1: number; p2: number; prefix: "$" | "+" }
);

const counterDelay = 195;
const countDuration = 1000;
const reelDuration = 180;
const countSettled = counterDelay + countDuration + reelDuration;
const crownDelay = 290;
const int = new Intl.NumberFormat("zh-CN");
const mod10 = (value: number) => (value % 10 + 10) % 10;

interface Digit {
  chars: HTMLSpanElement[];
  track: HTMLSpanElement;
  from: number;
  to: number;
  started: number;
  value: number;
}

// Rolling digit windows adapted from the supplied Man ScoreFeedback and ScoreHUD.
class ScoreReels {
  readonly root = document.createElement("span");
  private readonly digits: Digit[] = [];

  constructor(prefix: string) {
    this.root.className = "score-reel";
    this.root.setAttribute("aria-hidden", "true");
    const sign = document.createElement("span");
    sign.className = "score-sign";
    sign.textContent = prefix;
    this.root.append(sign);
  }

  private position(digit: Digit, now: number): number {
    const remaining = 1 - Math.min(1, (now - digit.started) / reelDuration);
    return digit.to + (digit.from - digit.to) * remaining ** 3;
  }

  retarget(value: number, now: number, staticValue: boolean): void {
    const values = String(value).split("").reverse();
    for (const [index, text] of values.entries()) {
      const next = Number(text);
      let digit = this.digits[index];
      if (!digit) {
        const cell = document.createElement("span");
        cell.className = "score-digit";
        const track = document.createElement("span");
        const chars = Array.from({ length: 3 }, () => document.createElement("span"));
        if (index > 0) cell.classList.add("score-digit-new");
        track.append(...chars);
        cell.append(track);
        if (index > 0 && index % 3 === 0) {
          const separator = document.createElement("span");
          separator.className = "score-separator";
          separator.textContent = ",";
          this.root.insertBefore(separator, this.root.children[1] ?? null);
        }
        this.root.insertBefore(cell, this.root.children[1] ?? null);
        digit = { chars, track, from: 0, to: 0, started: now, value: 0 };
        this.digits.push(digit);
      }
      if (staticValue) {
        digit.from = digit.to = digit.value = next;
      } else if (next !== digit.value) {
        const from = this.position(digit, now);
        digit.from = from;
        digit.to = from + mod10(next - mod10(from));
        digit.started = now;
        digit.value = next;
      }
    }
    this.root.toggleAttribute("data-long", values.length >= 5);
  }

  paint(now: number): void {
    for (const digit of this.digits) {
      const position = this.position(digit, now);
      const base = Math.floor(position);
      for (const [index, char] of digit.chars.entries()) {
        const text = String(mod10(base + index - 1));
        if (char.textContent !== text) char.textContent = text;
      }
      digit.track.style.transform = `translateY(${-1 - (position - base)}em)`;
    }
  }
}

function scoreCard(root: HTMLElement, id: PlayerId) {
  const card = root.querySelector<HTMLElement>(`[data-score-card="${id}"]`)!;
  const crown = document.createElement("span");
  crown.className = "score-crown";
  crown.setAttribute("role", "img");
  crown.setAttribute("aria-label", `${id.toUpperCase()} 胜利`);
  crown.hidden = true;
  crown.append(itemIcon("crown"));
  const burst = document.createElement("span");
  burst.className = "score-burst";
  burst.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 14; index++) {
    const spark = document.createElement("i");
    spark.style.setProperty("--angle", `${index * 360 / 14}deg`);
    spark.style.setProperty("--reach", `${31 + (index * 13) % 38}px`);
    burst.append(spark);
  }
  card.append(crown, burst);
  return {
    card, crown,
    label: card.querySelector<HTMLElement>("[data-score-label]")!,
    value: card.querySelector<HTMLElement>("[data-score-value]")!,
  };
}

export class ResultScores {
  private readonly cards: Record<PlayerId, ReturnType<typeof scoreCard>>;
  private pending?: {
    start: number;
    nextSample: number;
    values: Record<PlayerId, number>;
    reels: Record<PlayerId, ScoreReels>;
    winner?: PlayerId;
  };

  constructor(private readonly root: HTMLElement) {
    this.cards = { p1: scoreCard(root, "p1"), p2: scoreCard(root, "p2") };
  }

  show(comparison: ScoreComparison | undefined, winner: PlayerId | undefined, reduced: boolean): void {
    this.pending = undefined;
    this.root.hidden = !comparison;
    delete this.root.dataset.leader;
    for (const { card, crown } of Object.values(this.cards)) {
      delete card.dataset.crowned;
      crown.hidden = true;
    }
    if (!comparison) return;
    for (const id of playerIds) this.cards[id].label.textContent = comparison.label;
    if (!comparison.prefix) {
      for (const id of playerIds) this.cards[id].value.textContent = comparison[id];
      return;
    }

    const values = { p1: comparison.p1, p2: comparison.p2 };
    const reels = { p1: new ScoreReels(comparison.prefix), p2: new ScoreReels(comparison.prefix) };
    const now = performance.now();
    for (const id of playerIds) {
      const readable = document.createElement("span");
      readable.className = "score-readable";
      readable.textContent = `${comparison.prefix}${int.format(values[id])}`;
      reels[id].root.toggleAttribute("data-moving", !reduced && values[id] > 0);
      reels[id].retarget(0, now, true);
      reels[id].paint(now);
      this.cards[id].value.replaceChildren(readable, reels[id].root);
    }
    this.pending = { start: now, nextSample: counterDelay, values, reels, winner };
    if (reduced) this.step(true);
  }

  step(reduced: boolean): void {
    const current = this.pending;
    if (!current) return;
    const now = performance.now();
    const elapsed = now - current.start;
    const { values, reels, winner } = current;
    if (reduced || elapsed >= current.nextSample) {
      const progress = Math.min(1, Math.max(0, (elapsed - counterDelay) / countDuration));
      const exact = reduced || elapsed >= countSettled;
      for (const id of playerIds) {
        const value = exact ? values[id] : Math.floor(values[id] * (1 - (1 - progress) ** 2));
        reels[id].retarget(value, now, exact);
      }
      current.nextSample = elapsed >= counterDelay + countDuration ? Infinity
        : Math.min(elapsed + 100, counterDelay + countDuration);
    }
    for (const id of playerIds) reels[id].paint(now);
    if (!reduced && elapsed < countSettled) return;

    if (values.p1 !== values.p2) this.root.dataset.leader = values.p1 > values.p2 ? "p1" : "p2";
    if (!reduced && winner && elapsed < countSettled + crownDelay) return;
    if (winner) {
      const { card, crown } = this.cards[winner];
      crown.hidden = false;
      card.dataset.crowned = "";
    }
    this.pending = undefined;
  }
}
