import { once } from "node:events";
import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { io, type Socket } from "socket.io-client";
import { PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import { LocalGameSession } from "@duel-miner/game-core";
import type { ClientToServerEvents, GameIntent, GameSnapshot, ItemPreview, MatchPhase, RoomAdmission, RoomFrame,
  RoomRequest, ServerToClientEvents } from "@duel-miner/protocol";
import { attachGameServer } from "../src/gateway.js";
import { playerView } from "../src/player-view.js";
import { readIntent } from "../src/validation.js";

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
const cleanups: (() => unknown)[] = [];
afterEach(async () => { while (cleanups.length) await cleanups.pop()!(); });

function waitFrame(socket: Client, predicate: (frame: RoomFrame) => boolean): Promise<RoomFrame> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { socket.off("room:frame", receive); reject(new Error("Expected room frame")); }, 2000);
    function receive(frame: RoomFrame) {
      if (!predicate(frame)) return;
      clearTimeout(timer);
      socket.off("room:frame", receive);
      resolve(frame);
    }
    socket.on("room:frame", receive);
  });
}

async function harness(clientOrigin?: string) {
  let time = 0;
  const http = createServer();
  const gateway = attachGameServer(http, { clientOrigin, now: () => time, reconnectMs: 900, seed: 21 });
  cleanups.push(() => gateway.close());
  http.listen(0, "127.0.0.1");
  await once(http, "listening");
  const address = http.address();
  if (!address || typeof address === "string") throw new Error("Missing test socket address");
  const url = `http://127.0.0.1:${address.port}`;
  return {
    url,
    step(ms: number) { time += ms; gateway.step(); },
    async connect(): Promise<Client> {
      const socket: Client = io(url, { transports: ["websocket"], reconnection: false });
      cleanups.push(() => socket.disconnect());
      await once(socket, "connect");
      return socket;
    },
  };
}

async function admit(socket: Client, request: RoomRequest): Promise<Extract<RoomAdmission, { ok: true }>> {
  const result = await socket.timeout(1200).emitWithAck("room:enter", request);
  if (!result.ok) throw new Error(result.error);
  return result;
}

const inPhase = (phase: MatchPhase) => (frame: RoomFrame) => frame.snapshot?.phase === phase;
const send = (socket: Client, frame: RoomFrame, intent: GameIntent) =>
  socket.timeout(1200).emitWithAck("match:command", { phaseRevision: frame.phaseRevision, intent });

async function paired(privateRoom = false) {
  const game = await harness();
  const a = await game.connect();
  const b = await game.connect();
  const host = await admit(a, { mode: privateRoom ? "create" : "match" });
  const ready = waitFrame(a, (frame) => frame.stage === "ready");
  expect((await admit(b, privateRoom ? { mode: "join", code: host.code } : { mode: "match" })).player).toBe("p2");
  expect(host.player).toBe("p1");
  expect((await ready).code).toBe(host.code);
  await a.timeout(1200).emitWithAck("room:ready");
  const start = waitFrame(a, inPhase("round_setup"));
  game.step(700);
  const stillReady = await b.timeout(1200).emitWithAck("room:ready");
  expect(stillReady).toBe(true);
  game.step(700);
  const first = await start;
  expect(first.ready).toEqual({ p1: true, p2: true });
  return { ...game, a, b, host, first };
}

describe("P4 online rooms", () => {
  it("allows the configured Pages origin on polling and WebSocket and rejects a different origin", async () => {
    const origin = "https://miner-studio.github.io";
    const { url } = await harness(`${origin}/`);
    const polling = `${url}/socket.io/?EIO=4&transport=polling`;
    const allowed = await fetch(polling, { headers: { Origin: origin } });
    expect(allowed.status).toBe(200);
    expect(allowed.headers.get("access-control-allow-origin")).toBe(origin);
    expect(await allowed.text()).toMatch(/^0\{/);

    const other = "https://other-studio.github.io";
    const denied = await fetch(polling, { headers: { Origin: other } });
    expect(denied.status).toBe(403);
    await denied.text();

    for (const [requestOrigin, allowedEvent] of [[origin, "connect"], [other, "connect_error"]] as const) {
      const socket = io(url, {
        autoConnect: false, reconnection: false, timeout: 1500, transports: ["websocket"],
        extraHeaders: { Origin: requestOrigin },
      });
      cleanups.push(() => socket.disconnect());
      const event = Promise.race([
        once(socket, "connect").then(() => "connect"),
        once(socket, "connect_error").then(() => "connect_error"),
      ]);
      socket.connect();
      expect(await event).toBe(allowedEvent);
    }
  });

  it("rejects a Pages repository URL where the site origin is required", () => {
    expect(() => attachGameServer(createServer(), { clientOrigin: "https://miner-studio.github.io/goldminer/" }))
      .toThrow("GAME_CLIENT_ORIGIN");
  });

  it("advances a complete authoritative match and enforces visibility and input ownership", async () => {
    const { a, b, step, first, connect, host } = await paired(true);
    const extra = await connect();
    expect(await extra.timeout(1200).emitWithAck("room:enter", { mode: "join", code: host.code }))
      .toEqual({ ok: false, error: "full" });
    expect(await send(extra, first, { type: "continue" })).toBe(false);
    expect(first.snapshot?.players.p1.inventory.reduce((sum, entry) => sum + entry.quantity, 0)).toBe(14);
    expect(first.snapshot?.players.p2.inventory).toEqual([]);

    const guess = waitFrame(a, inPhase("rock_paper_scissors"));
    step(1000);
    let frame = await guess;
    const miner = frame.snapshot!.miner;
    const playing = miner === "p1" ? a : b;
    const rival = miner === "p1" ? b : a;
    const mine = waitFrame(playing, inPhase("obstacle_deployment"));
    const field = waitFrame(rival, inPhase("obstacle_deployment"));
    expect(await send(a, frame, { type: "continue" })).toBe(true);
    const hidden = await mine;
    const visible = await field;
    expect(hidden.snapshot?.world.items).toEqual([]);
    expect(hidden.snapshot?.world.seed).toBe(visible.snapshot?.world.seed);
    expect(visible.snapshot?.world.seed).toBe(1);
    expect(visible.snapshot?.world.items.length).toBeGreaterThan(20);
    expect(await send(playing, hidden, { type: "begin_mining" })).toBe(false);
    expect(await send(rival, frame, { type: "continue" })).toBe(false);
    const start = waitFrame(playing, inPhase("mining"));
    const observing = waitFrame(rival, inPhase("mining"));
    expect(await send(rival, visible, { type: "begin_mining" })).toBe(true);
    frame = await start;
    expect(frame.snapshot?.remainingSeconds).toBe(90);
    expect((await observing).snapshot?.world.hooks).toEqual(frame.snapshot?.world.hooks);
    expect(await send(rival, frame, { type: "launch_hook" })).toBe(false);
    expect(await send(playing, frame, { type: "use_item", itemId: "unknown" })).toBe(false);

    const { map, hook } = PROTOTYPE_ONLY;
    const item = frame.snapshot!.world.items.filter(({ value, x }) => value >= 100 && Math.abs(x - map.width / 2) <= hook.travel)
      .sort((left, right) => left.y - right.y)[0];
    expect(item).toBeDefined();
    expect(await send(playing, frame, { type: "move_miner", x: item.x })).toBe(true);
    expect(await send(playing, frame, { type: "pull_hook" })).toBe(false);
    expect(await send(playing, frame, { type: "launch_hook" })).toBe(true);
    const loaded = waitFrame(playing, (next) => next.snapshot?.world.hooks[miner]?.carrying === item.id);
    step((item.y - map.surfaceY - hook.restLength - hook.radius - item.radius) / hook.extensionSpeed * 1000 + 40);
    frame = await loaded;
    expect(await send(rival, frame, { type: "pull_hook" })).toBe(false);
    expect(await send(playing, frame, { type: "pull_hook" })).toBe(true);
    const earned = waitFrame(rival, (next) => (next.snapshot?.turnEarnings ?? 0) > 0);
    step(12_000);
    frame = await earned;
    expect(frame.snapshot?.turnEarnings).toBe(item.value);

    const phases: MatchPhase[] = [];
    let minedTurns = 1;
    let endingCash = item.value;
    let bought = false;
    for (let i = 0; i < 60 && frame.stage !== "finished"; i++) {
      const before = frame;
      const next = waitFrame(rival, (update) => update.phaseRevision > before.phaseRevision);
      const buying = before.snapshot?.phase === "mining_shop" && !bought
        ? waitFrame(playing, inPhase("obstacle_shop")) : undefined;
      step((before.snapshot!.remainingSeconds + .001) * 1000);
      frame = await next;
      const phase = frame.snapshot!.phase;
      phases.push(phase);
      if (phase === "mining") minedTurns++;
      if (phase === "turn_result") expect(frame.events.some((event) => event.type === "settlement")).toBe(true);
      if (phase === "obstacle_shop") {
        expect(frame.snapshot?.offers[frame.viewer].length).toBeGreaterThan(0);
        const other = frame.viewer === "p1" ? "p2" : "p1";
        expect(frame.snapshot?.offers[other]).toEqual([]);
        if (buying) {
          const own = await buying;
          const offer = own.snapshot!.offers[miner].find(({ price }) => price < endingCash);
          if (offer) {
            const receipt = waitFrame(playing, (update) =>
              update.events.some((event) => event.type === "purchase" && event.itemId === offer.itemId));
            expect(await send(playing, own, { type: "buy_offer", offerId: offer.id })).toBe(true);
            endingCash -= offer.price;
            expect((await receipt).snapshot?.players[miner].cash).toBe(endingCash);
            expect(await send(playing, own, { type: "buy_offer", offerId: offer.id })).toBe(false);
            bought = true;
          }
        }
      }
    }
    expect(phases.filter((phase) => phase === "mining_shop")).toHaveLength(2);
    expect(phases.filter((phase) => phase === "obstacle_shop")).toHaveLength(2);
    expect(minedTurns).toBe(6);
    expect(bought).toBe(true);
    expect(frame.snapshot?.winner).toBe(miner);
    expect(frame.snapshot?.players[miner].cash).toBe(endingCash);
    expect(frame.events).toContainEqual({ type: "finish", winner: miner, forfeit: false });
  });

  it("releases canceled matchmaking seats", async () => {
    const { connect } = await harness();
    const a = await connect();
    const b = await connect();
    const c = await connect();
    const canceled = await admit(a, { mode: "match" });
    a.emit("room:leave");
    const privateRoom = await admit(a, { mode: "create" });
    expect(privateRoom.code).not.toBe(canceled.code);
    const waiting = await admit(b, { mode: "match" });
    expect(waiting.player).toBe("p1");
    expect(waiting.code).not.toBe(canceled.code);
    expect(await admit(c, { mode: "match" })).toMatchObject({ player: "p2", code: waiting.code });
  });

  it("pauses for a lost connection, resumes the same seat, then applies the reconnect deadline", async () => {
    const { a, b, connect, host, first, step } = await paired();
    const disconnected = waitFrame(b, (frame) => !frame.connected.p1);
    a.disconnect();
    const paused = await disconnected;
    expect(paused.snapshot?.remainingSeconds).toBe(first.snapshot?.remainingSeconds);
    expect(await send(b, paused, { type: "continue" })).toBe(false);
    step(450);
    const returning = await connect();
    const resumed = waitFrame(returning, (frame) => frame.connected.p1 && frame.connected.p2);
    const resume = { mode: "resume", code: host.code, token: host.token } as const;
    expect(await admit(returning, resume)).toEqual(host);
    const state = await resumed;
    expect(state.snapshot?.remainingSeconds).toBe(paused.snapshot?.remainingSeconds);
    const lostAgain = waitFrame(b, (frame) => !frame.connected.p1);
    returning.disconnect();
    await lostAgain;
    const finished = waitFrame(b, (frame) => frame.stage === "finished");
    step(920);
    const result = await finished;
    expect(result.events).toContainEqual({ type: "finish", winner: "p2", forfeit: true });
    const late = await connect();
    expect(await late.timeout(1200).emitWithAck("room:enter", resume)).toEqual({ ok: false, error: "expired" });
  });

  it("validates instant-item previews and applies a valid release once", async () => {
    const { a, b, step } = await paired();
    const guess = waitFrame(a, inPhase("rock_paper_scissors"));
    step(1000);
    const phase = await guess;
    const miner = phase.snapshot!.miner === "p1" ? a : b;
    const rival = miner === a ? b : a;
    const setup = waitFrame(rival, inPhase("obstacle_deployment"));
    expect(await send(a, phase, { type: "continue" })).toBe(true);
    const ready = await setup;
    const own = waitFrame(rival, inPhase("mining"));
    const other = waitFrame(miner, inPhase("mining"));
    expect(await send(rival, ready, { type: "begin_mining" })).toBe(true);
    const playing = await own;
    await other;
    const entry = playing.snapshot!.players[playing.viewer].inventory.find(({ itemId }) => catalog[itemId].mode === "target");
    expect(entry).toBeDefined();
    const valid = { itemId: entry!.itemId, x: 700, y: 235 };
    const previews: (ItemPreview | null)[] = [];
    miner.on("match:preview", (preview) => previews.push(preview));
    rival.emit("match:preview", { ...valid, y: -500 });
    rival.emit("match:preview", { ...valid, itemId: "tnt_barrel" });
    rival.emit("match:preview", valid);
    rival.emit("match:preview", null);
    await expect.poll(() => previews).toEqual([valid, null]);

    const { x, y, itemId } = valid;
    expect(await send(rival, playing, { type: "use_item", itemId, target: { x, y: -500 } })).toBe(false);
    const used = waitFrame(rival, (frame) => frame.events.some((event) => event.type === "item" && event.itemId === itemId));
    const visible = waitFrame(miner, (frame) => Boolean(frame.snapshot?.effects?.fields.some((field) => field.x === x && field.y === y)
      || frame.snapshot?.world.items.some((item) => item.x === x && item.y === y && item.itemId === itemId)));
    expect(await send(rival, playing, { type: "use_item", itemId, target: { x, y } })).toBe(true);
    const remaining = (await used).snapshot!.players[playing.viewer].inventory.find((item) => item.itemId === itemId)?.quantity ?? 0;
    expect(remaining).toBe(entry!.quantity - 1);
    await visible;
  });
});

describe("network data boundaries", () => {
  it("filters mines, disguise contents, private goods and radar intel before serialization", () => {
    const shape = { x: 160, y: 200, radius: 13, weight: 3, value: 180, carried: false };
    const base = new LocalGameSession(19).getSnapshot();
    const state: GameSnapshot = {
      ...base, phase: "mining", miner: "p2",
      world: { ...base.world, seed: 8231, items: [
        { ...shape, id: 0, kind: "small_mine" }, { ...shape, id: 1, kind: "rock", appearance: "gold" },
        { ...shape, id: 2, kind: "cursed_lucky_bag", itemId: "cursed_coin" },
      ] },
      offers: { p1: [{ id: 3, itemId: "rock", price: 10, sold: false }], p2: [] },
      effects: { active: [], disabledSeconds: 0, fields: [
        { kind: "smoke", x: 1, y: 2, seconds: 5, radius: 8 },
      ], flash: null, revealed: [{ id: 0, value: 9 }, { id: 1, value: 15 }] },
    };
    const miner = playerView(state, "p2", 1);
    const rival = playerView(state, "p1", 1);
    expect(miner.world.seed).toBe(1);
    expect(miner.world.items.map(({ kind, value }) => [kind, value])).toEqual([["gold", 0], ["lucky_bag", 0]]);
    expect(miner.offers.p1).toEqual([]);
    expect(miner.effects?.revealed).toEqual([{ id: 1, value: 15 }]);
    expect(rival.world.items).toEqual(state.world.items);
    expect(rival.effects?.revealed).toEqual([]);
    expect(rival.effects?.fields).toEqual([]);
  });

  it("only accepts data present in the command schema", () => {
    expect(readIntent({ phaseRevision: 2, intent: { type: "launch_hook", playerId: "p2" } })).toBeUndefined();
    expect(readIntent({ phaseRevision: 2, intent: { type: "buy_offer", offerId: 2, cash: 500 } })).toBeUndefined();
    expect(readIntent({ phaseRevision: 2, intent: { type: "test_skip_phase" } })).toBeUndefined();
    expect(readIntent({ phaseRevision: 2, intent: { type: "move_miner", x: Infinity } })).toBeUndefined();
    expect(readIntent({ phaseRevision: 2, intent: { type: "launch_hook" } })?.intent).toEqual({ type: "launch_hook" });
  });
});
