export const playerIds = ["p1", "p2"] as const;
export type PlayerId = (typeof playerIds)[number];
export type PlayerRole = "miner" | "saboteur" | "shopper";
export type MatchPhase =
  | "match_start" | "round_setup" | "rock_paper_scissors" | "obstacle_deployment"
  | "mining" | "turn_result" | "role_switch" | "round_result"
  | "mining_shop" | "obstacle_shop" | "overtime" | "match_result";
export type HookPhase = "idle" | "swinging" | "extending" | "attached" | "returning";
export type MineralKind = "gold" | "rock" | "diamond" | "emerald" | "ruby";
export type MineKind = MineralKind | "bone" | "cursed_coin" | "empty_lucky_bag" | "cursed_lucky_bag" | "lucky_bag"
  | "tnt_barrel" | "small_mine" | "loaded_spring" | "pig" | "bat" | "product";
export type Hand = "rock" | "paper" | "scissors";

export interface InventoryEntry {
  readonly itemId: string;
  readonly quantity: number;
  readonly reserved: number;
}

export interface PlayerSnapshot {
  readonly role: PlayerRole;
  readonly cash: number;
  readonly inventory: readonly InventoryEntry[];
}

export interface MineObjectSnapshot {
  readonly id: number;
  readonly kind: MineKind;
  readonly itemId?: string;
  readonly appearance?: MineralKind;
  readonly direction?: number;
  readonly loot?: Exclude<MineralKind, "rock">;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly weight: number;
  readonly value: number;
  readonly carried: boolean;
}

export interface HookSnapshot {
  readonly phase: HookPhase;
  readonly angle: number;
  readonly length: number;
  readonly carrying: number | null;
  readonly carriedIds: readonly number[];
  readonly x: number;
  readonly y: number;
}

export type FieldKind = "smoke" | "dirt" | "red_magnet" | "blue_magnet" | "blast" | "magic" | "spring" | "radar" | "sonic" | "lightning" | "curse" | "strength";
export interface FieldSnapshot {
  readonly kind: FieldKind;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly seconds: number;
  readonly serial?: number;
}
export interface TurnEffectsSnapshot {
  readonly fields: readonly FieldSnapshot[];
  readonly revealed: readonly { id: number; value: number }[];
  readonly active: readonly { itemId: string; count: number }[];
  readonly disabledSeconds: number;
  readonly curseTimeLost?: number;
  readonly flash: { serial: number; seconds: number } | null;
}

export interface GuessResult {
  readonly p1: Hand;
  readonly p2: Hand;
  readonly winner: PlayerId;
}

export interface ShopOffer {
  readonly id: number;
  readonly itemId: string;
  readonly price: number;
  readonly sold: boolean;
}

export interface GameSnapshot {
  readonly phase: MatchPhase;
  readonly remainingSeconds: number;
  readonly round: number;
  readonly turn: number;
  readonly overtime: boolean;
  readonly miner: PlayerId;
  readonly guess: GuessResult | null;
  readonly winner: PlayerId | null;
  readonly tieBreak: GuessResult | null;
  readonly turnEarnings: number;
  readonly effects: TurnEffectsSnapshot | null;
  readonly players: Readonly<Record<PlayerId, PlayerSnapshot>>;
  readonly finishedShopping: Readonly<Record<PlayerId, boolean>>;
  readonly offers: Readonly<Record<PlayerId, readonly ShopOffer[]>>;
  readonly shopRefreshes: Readonly<Record<PlayerId, number>>;
  readonly world: {
    readonly seed: number;
    readonly items: readonly MineObjectSnapshot[];
    readonly hooks: Readonly<Partial<Record<PlayerId, HookSnapshot>>>;
    readonly placementEffects?: readonly FieldSnapshot[];
  };
}

type SimpleCommand = "start_match" | "continue" | "begin_mining" | "launch_hook" | "pull_hook" | "end_shop" | "test_skip_phase" | "refresh_shop";
export type GameCommand =
  | { [T in SimpleCommand]: { readonly type: T; readonly playerId: PlayerId } }[SimpleCommand]
  | { readonly type: "move_miner"; readonly playerId: PlayerId; readonly x: number }
  | { readonly type: "place_obstacle"; readonly playerId: PlayerId; readonly itemId: string; readonly x: number; readonly y: number }
  | { readonly type: "use_item"; readonly playerId: PlayerId; readonly itemId: string; readonly target?: { x: number; y: number } }
  | { readonly type: "buy_offer"; readonly playerId: PlayerId; readonly offerId: number };

export * from "./network.js";

