import type { GameCommand, GameSnapshot, HookPhase, MatchPhase, PlayerId } from "./index.js";

export type RoomRequest =
  | { readonly mode: "match" | "create" }
  | { readonly mode: "join"; readonly code: string }
  | { readonly mode: "resume"; readonly code: string; readonly token: string };

export type RoomError = "invalid" | "occupied" | "unavailable" | "full" | "expired" | "busy";
export type RoomAdmission =
  | { readonly ok: true; readonly code: string; readonly player: PlayerId; readonly token: string }
  | { readonly ok: false; readonly error: RoomError };

type WithoutPlayer<T> = T extends GameCommand ? Omit<T, "playerId"> : never;
export type GameIntent = WithoutPlayer<Exclude<GameCommand, { type: "start_match" | "test_skip_phase" }>>;
export interface IntentMessage {
  readonly phaseRevision: number;
  readonly intent: GameIntent;
}

export interface ItemPreview {
  readonly itemId: string;
  readonly x: number;
  readonly y: number;
}

export type MatchEvent =
  | { readonly type: "phase"; readonly phase: MatchPhase }
  | { readonly type: "map"; readonly revision: number }
  | { readonly type: "hook"; readonly player: PlayerId; readonly phase: HookPhase }
  | { readonly type: "grab" | "claim" | "drop"; readonly player: PlayerId; readonly objectId: number }
  | { readonly type: "purchase"; readonly player: PlayerId; readonly itemId: string; readonly price: number }
  | { readonly type: "item"; readonly player: PlayerId; readonly itemId: string }
  | { readonly type: "cash"; readonly player: PlayerId; readonly cash: number }
  | { readonly type: "settlement"; readonly player: PlayerId; readonly earned: number }
  | { readonly type: "finish"; readonly winner: PlayerId; readonly forfeit: boolean };

export interface RoomFrame {
  readonly code: string;
  readonly stage: "waiting" | "ready" | "playing" | "finished";
  readonly viewer: PlayerId;
  readonly ready: Readonly<Record<PlayerId, boolean>>;
  readonly connected: Readonly<Record<PlayerId, boolean>>;
  readonly reconnectSeconds: number;
  readonly forfeit: boolean;
  readonly phaseRevision: number;
  readonly snapshot: GameSnapshot | null;
  readonly events: readonly MatchEvent[];
}

export interface ClientToServerEvents {
  "room:enter": (request: RoomRequest, ack: (admission: RoomAdmission) => void) => void;
  "room:leave": () => void;
  "room:ready": (ack: (accepted: boolean) => void) => void;
  "match:command": (message: IntentMessage, ack: (accepted: boolean) => void) => void;
  "match:move": (message: { phaseRevision: number; intent: { type: "move_miner"; x: number } }) => void;
  "match:preview": (preview: ItemPreview | null) => void;
}

export interface ServerToClientEvents {
  "room:frame": (frame: RoomFrame) => void;
  "room:closed": () => void;
  "match:preview": (preview: ItemPreview | null) => void;
}
