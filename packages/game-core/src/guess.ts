import type { GuessResult } from "@duel-miner/protocol";

const hands = ["rock", "paper", "scissors"] as const;

export function guessUntilWinner(random: () => number): GuessResult {
  for (;;) {
    const p1 = Math.floor(random() * hands.length);
    const p2 = Math.floor(random() * hands.length);
    if (p1 !== p2) return Object.freeze({ p1: hands[p1], p2: hands[p2], winner: (p1 + 2) % 3 === p2 ? "p1" : "p2" });
  }
}

