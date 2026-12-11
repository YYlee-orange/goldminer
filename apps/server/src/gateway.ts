import { randomBytes, randomInt } from "node:crypto";
import type { Server as HttpServer } from "node:http";
import { Server, type Socket } from "socket.io";
import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import { LocalGameSession } from "@duel-miner/game-core";
import { playerIds, type ClientToServerEvents, type GameSnapshot, type ItemPreview, type MatchEvent,
  type PlayerId, type RoomAdmission, type RoomFrame, type RoomRequest, type ServerToClientEvents } from "@duel-miner/protocol";
import { opponent, playerView, stateEvents } from "./player-view.js";
import { readIntent, readPreview, readRoomRequest } from "./validation.js";

type Connection = Socket<ClientToServerEvents, ServerToClientEvents, {}, { seat?: Seat }>;
type Seat = { room: Room; player: PlayerId; token: string; socket?: Connection; goneAt?: number; view?: GameSnapshot };
type Room = {
  code: string;
  queue: boolean;
  seats: Partial<Record<PlayerId, Seat>>;
  ready: Record<PlayerId, boolean>;
  match: LocalGameSession;
  stage: RoomFrame["stage"];
  lastTick: number;
  lastActive: number;
  mapRevision: number;
  phaseRevision: number;
  phase: GameSnapshot["phase"];
  startAt?: number;
  forfeit: boolean;
};

const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const { reconnectSeconds, idleRoomSeconds, updateHz } = PROTOTYPE_ONLY.network;
const maxRooms = 100;
const blankReady = () => ({ p1: false, p2: false });

export function attachGameServer(http: HttpServer, options: {
  readonly clientOrigin?: string;
  readonly now?: () => number;
  readonly reconnectMs?: number;
  readonly seed?: number;
} = {}) {
  const configuredOrigin = options.clientOrigin?.trim();
  const clientOrigin = configuredOrigin ? URL.parse(configuredOrigin)?.origin : undefined;
  if (configuredOrigin && (!clientOrigin || clientOrigin === "null"
      || !/^https?:\/\//.test(clientOrigin)
      || (configuredOrigin !== clientOrigin && configuredOrigin !== `${clientOrigin}/`))) {
    throw new Error("GAME_CLIENT_ORIGIN must be the site's HTTP(S) origin without the repository path");
  }
  const now = options.now ?? (() => performance.now());
  const grace = options.reconnectMs ?? reconnectSeconds * 1000;
  const rooms = new Map<string, Room>();
  const io = new Server<ClientToServerEvents, ServerToClientEvents, {}, { seat?: Seat }>(http, {
    maxHttpBufferSize: 8192,
    cors: clientOrigin ? { origin: clientOrigin } : undefined,
    allowRequest: (request, accept) => {
      const origin = request.headers.origin;
      let allowed = !origin;
      if (origin) {
        try {
          allowed = clientOrigin
            ? origin === clientOrigin
            : new URL(origin).host === request.headers.host;
        } catch { allowed = false; }
      }
      accept(null, allowed);
    },
  });

  function broadcast(room: Room, reliable = false, extra?: { recipient: PlayerId; event: MatchEvent }): void {
    const state = room.stage === "playing" || room.stage === "finished" ? room.match.getSnapshot() : null;
    const connected = { p1: Boolean(room.seats.p1?.socket), p2: Boolean(room.seats.p2?.socket) };
    const deadline = Math.min(...Object.values(room.seats).map((seat) => seat.goneAt ?? Infinity));
    const remaining = Number.isFinite(deadline) && room.stage !== "finished" ? Math.max(0, Math.ceil((deadline - now()) / 1000)) : 0;
    for (const seat of Object.values(room.seats)) {
      if (!seat.socket) continue;
      const snapshot = state && playerView(state, seat.player, room.mapRevision);
      const events = snapshot ? stateEvents(seat.view, snapshot, room.forfeit) : [];
      if (extra?.recipient === seat.player) events.push(extra.event);
      seat.view = snapshot ?? undefined;
      const frame: RoomFrame = {
        code: room.code, stage: room.stage, viewer: seat.player, connected, ready: { ...room.ready },
        reconnectSeconds: remaining, forfeit: room.forfeit, phaseRevision: room.phaseRevision, snapshot, events,
      };
      if (reliable || events.length > 0) seat.socket.emit("room:frame", frame);
      else seat.socket.volatile.emit("room:frame", frame);
    }
  }

  function syncPhase(room: Room): boolean {
    const state = room.match.getSnapshot();
    if (room.phase === state.phase) return false;
    room.phase = state.phase;
    room.phaseRevision++;
    if (state.phase === "obstacle_deployment" || state.phase === "mining_shop") room.mapRevision++;
    if (state.phase === "match_result") {
      room.stage = "finished";
      room.ready = blankReady();
      room.lastActive = now();
    }
    for (const seat of Object.values(room.seats)) seat.socket?.emit("match:preview", null);
    return true;
  }

  function present(room: Room): boolean { return Boolean(room.seats.p1?.socket && room.seats.p2?.socket); }

  function scheduleStart(room: Room): void {
    if (present(room) && room.ready.p1 && room.ready.p2) room.startAt ??= now() + 650;
  }

  function close(room: Room): void {
    for (const seat of Object.values(room.seats)) {
      if (!seat.socket) continue;
      seat.socket.data.seat = undefined;
      seat.socket.emit("room:closed");
    }
    rooms.delete(room.code);
  }

  function winByForfeit(room: Room, winner: PlayerId): void {
    if (!room.match.forfeit(winner)) return;
    room.forfeit = true;
    syncPhase(room);
  }

  function tick(room: Room, timestamp: number): void {
    const elapsed = Math.max(0, timestamp - room.lastTick);
    room.lastTick = timestamp;
    const expired = Object.values(room.seats).some((seat) => seat.goneAt !== undefined && seat.goneAt <= timestamp);
    if (room.stage === "playing" && expired) {
      const winner = playerIds.find((player) => room.seats[player]?.socket);
      if (!winner) { close(room); return; }
      winByForfeit(room, winner);
      broadcast(room, true);
      return;
    }
    if (room.stage === "playing") {
      if (present(room)) room.match.advance(elapsed / 1000);
      broadcast(room, syncPhase(room));
      return;
    }
    if ((room.stage !== "finished" && expired) || timestamp - room.lastActive >= idleRoomSeconds * 1000) {
      close(room);
      return;
    }
    if (room.startAt !== undefined && room.startAt <= timestamp && present(room)) {
      room.startAt = undefined;
      room.stage = "playing";
      room.forfeit = false;
      room.match.dispatch({ type: "start_match", playerId: "p1" });
      syncPhase(room);
      broadcast(room, true);
      return;
    }
    if (room.stage === "ready" && !present(room)) broadcast(room);
  }

  function openRoom(queue: boolean): Room | undefined {
    if (rooms.size >= maxRooms) return;
    let code: string;
    do { code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join(""); }
    while (rooms.has(code));
    const match = new LocalGameSession(options.seed ?? randomInt(0x1_0000_0000));
    const room: Room = {
      code, queue, seats: {}, ready: blankReady(), stage: "waiting", match,
      lastTick: now(), lastActive: now(), phase: "match_start", mapRevision: 0, phaseRevision: 0, forfeit: false,
    };
    rooms.set(code, room);
    return room;
  }

  function join(socket: Connection, request: RoomRequest): RoomAdmission {
    if (socket.data.seat) return { ok: false, error: "occupied" };
    let room: Room | undefined;
    let seat: Seat | undefined;
    if (request.mode === "join" || request.mode === "resume") {
      room = rooms.get(request.code);
      if (!room) return { ok: false, error: request.mode === "resume" ? "expired" : "unavailable" };
      const timestamp = now();
      if (request.mode === "resume") {
        seat = Object.values(room.seats).find((candidate) => candidate.token === request.token);
        if (!seat || (seat.goneAt !== undefined && seat.goneAt <= timestamp)) return { ok: false, error: "expired" };
        if (seat.socket) {
          seat.socket.data.seat = undefined;
          seat.socket.emit("room:closed");
          seat.socket.disconnect(true);
        }
      } else if (room.stage !== "waiting" || !room.seats.p1?.socket) return { ok: false, error: "full" };
    } else {
      if (request.mode === "match") room = [...rooms.values()].find((candidate) =>
        candidate.queue && candidate.stage === "waiting" && candidate.seats.p1?.socket);
      room ??= openRoom(request.mode === "match");
    }
    if (!room) return { ok: false, error: "busy" };
    if (!seat) {
      const player = room.seats.p1 ? "p2" : "p1";
      seat = { room, player, token: randomBytes(32).toString("hex") };
      room.seats[player] = seat;
    }
    seat.goneAt = undefined;
    seat.view = undefined;
    seat.socket = socket;
    socket.data.seat = seat;
    room.lastActive = room.lastTick = now();
    if (room.stage === "waiting" && present(room)) room.stage = "ready";
    scheduleStart(room);
    return { ok: true, code: room.code, player: seat.player, token: seat.token };
  }

  function leave(socket: Connection, explicit: boolean): void {
    const seat = socket.data.seat;
    if (!seat) return;
    const { room, player } = seat;
    const peer = room.seats[opponent(player)];
    socket.data.seat = undefined;
    seat.socket = undefined;
    seat.goneAt = now() + (explicit ? 0 : grace);
    room.lastTick = room.lastActive = now();
    room.startAt = undefined;
    peer?.socket?.emit("match:preview", null);
    if (explicit && room.stage !== "finished") {
      if (room.stage === "playing" && peer?.socket) winByForfeit(room, peer.player);
      else { close(room); return; }
    }
    broadcast(room, true);
  }

  io.on("connection", (socket) => {
    let quota = 90;
    let windowStart = now();
    const acceptPacket = () => {
      const timestamp = now();
      if (timestamp - windowStart >= 1000) { windowStart = timestamp; quota = 90; }
      return quota-- > 0;
    };
    socket.on("room:enter", (raw, ack) => {
      if (typeof ack !== "function" || !acceptPacket()) return;
      const request = readRoomRequest(raw);
      const result = request ? join(socket, request) : { ok: false, error: "invalid" } as const;
      ack(result);
      if (result.ok) broadcast(socket.data.seat!.room, true);
    });
    socket.on("room:leave", () => leave(socket, true));
    socket.on("room:ready", (ack) => {
      const seat = socket.data.seat;
      if (!seat || !acceptPacket() || !present(seat.room) || !["ready", "finished"].includes(seat.room.stage)) {
        if (typeof ack === "function") ack(false);
        return;
      }
      const { room, player } = seat;
      room.ready[player] = true;
      room.lastActive = now();
      scheduleStart(room);
      if (typeof ack === "function") ack(true);
      broadcast(room, true);
    });
    const command = (raw: unknown, ack?: (accepted: boolean) => void, moveOnly = false) => {
      const message = readIntent(raw);
      const seat = socket.data.seat;
      if (!seat || !message || !acceptPacket() || seat.room.stage !== "playing" || !present(seat.room)
          || seat.room.phaseRevision !== message.phaseRevision || (moveOnly && message.intent.type !== "move_miner")) {
        if (typeof ack === "function") ack(false);
        return;
      }
      const { room, player } = seat;
      const intent = message.intent;
      const offer = intent.type === "buy_offer"
        ? room.match.getSnapshot().offers[player].find(({ id }) => id === intent.offerId) : undefined;
      const applied = room.match.dispatch({ ...intent, playerId: player });
      if (typeof ack === "function") ack(applied);
      if (!applied) return;
      let event: MatchEvent | undefined;
      if (intent.type === "use_item") event = { type: "item", player, itemId: intent.itemId };
      if (offer) event = { type: "purchase", player, itemId: offer.itemId, price: offer.price };
      if (intent.type !== "move_miner" && intent.type !== "pull_hook") broadcast(room, syncPhase(room), event && { recipient: player, event });
    };
    socket.on("match:command", command);
    socket.on("match:move", (raw) => command(raw, undefined, true));
    socket.on("match:preview", (raw) => {
      const preview = readPreview(raw);
      const seat = socket.data.seat;
      if (!seat || preview === undefined || !acceptPacket() || seat.room.stage !== "playing" || !present(seat.room)) return;
      const { room, player } = seat;
      const peer = room.seats[opponent(player)]?.socket;
      if (!preview) peer?.emit("match:preview", null);
      else if (room.match.canUseTarget(player, preview.itemId, preview.x, preview.y)) peer?.volatile.emit("match:preview", preview);
    });
    socket.on("disconnect", () => leave(socket, false));
  });

  const step = () => { const timestamp = now(); for (const room of rooms.values()) tick(room, timestamp); };
  const timer = setInterval(step, 1000 / updateHz);
  timer.unref();
  http.once("close", () => clearInterval(timer));
  return { step, close: () => { clearInterval(timer); return io.close(); } };
}
