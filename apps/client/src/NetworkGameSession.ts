import { io, type Socket } from "socket.io-client";
import { canPreviewTarget, type GameSession } from "@duel-miner/game-core";
import type { ClientToServerEvents, GameCommand, GameSnapshot, ItemPreview, PlayerId, RoomAdmission,
  RoomError, RoomFrame, RoomRequest, ServerToClientEvents } from "@duel-miner/protocol";

const credentialKey = "duel-miner-room";
const messages: Record<RoomError, string> = {
  invalid: "房间码无效", occupied: "这个席位正在使用", unavailable: "找不到该房间",
  full: "房间已满或暂不可加入", expired: "重连窗口已结束", busy: "服务器繁忙，请稍后重试",
};
type Credential = Extract<RoomRequest, { mode: "resume" }>;

function loadCredential(): Credential | undefined {
  try {
    const data = JSON.parse(sessionStorage.getItem(credentialKey) ?? "null");
    if (data?.mode === "resume" && typeof data.code === "string" && typeof data.token === "string") return data;
  } catch { /* Storage may be unavailable. */ }
}

function storeCredential(credential?: Credential): void {
  try {
    if (credential) sessionStorage.setItem(credentialKey, JSON.stringify(credential));
    else sessionStorage.removeItem(credentialKey);
  } catch { /* Connection recovery still works in the current tab. */ }
}

export class NetworkGameSession implements GameSession {
  private readonly socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(import.meta.env.VITE_GAME_SERVER_URL?.trim() || undefined, {
    autoConnect: false, reconnectionDelay: 450, reconnectionDelayMax: 1600, timeout: 4500,
  });
  private request?: RoomRequest;
  private credential?: Credential;
  private state?: RoomFrame;
  private online = false;
  private lastMove = 0;
  private lastPreview = 0;
  private previewSent = false;
  private moveTimer = 0;
  private pendingMove?: { phaseRevision: number; intent: { type: "move_miner"; x: number } };
  error = "";

  constructor(private readonly empty: GameSnapshot, private readonly changed: () => void,
    private readonly previewChanged: (preview: ItemPreview | null) => void) {
    this.socket.on("connect", () => {
      const request = this.credential ?? this.request;
      if (request) this.enter(request);
    });
    this.socket.on("connect_error", () => {
      if (!this.credential) this.reset("暂时无法连接联机服务器");
    });
    this.socket.on("disconnect", () => {
      this.online = false;
      this.previewChanged(null);
      this.changed();
    });
    this.socket.on("room:frame", (frame) => {
      if (frame.code !== this.credential?.code) return;
      this.state = frame;
      this.changed();
    });
    this.socket.on("room:closed", () => this.reset("房间已关闭"));
    this.socket.on("match:preview", (preview) => {
      if (!preview || (this.canPlay && this.state?.snapshot?.miner === this.viewer)) this.previewChanged(preview);
    });
  }

  get frame(): RoomFrame | undefined { return this.state; }
  get connected(): boolean { return this.online; }
  get joining(): boolean { return Boolean(this.request); }
  get resuming(): boolean { return Boolean(this.credential && !this.online); }
  get viewer(): PlayerId | undefined { return this.state?.viewer; }
  get canPlay(): boolean {
    return this.online && Boolean(this.state?.connected.p1 && this.state.connected.p2);
  }

  restore(): void {
    const saved = loadCredential();
    if (saved) {
      this.credential = saved;
      this.join(saved);
    }
  }

  join(request: RoomRequest): void {
    if (this.request) return;
    this.error = "";
    this.request = request;
    this.changed();
    if (this.socket.connected) this.enter(request);
    else this.socket.connect();
  }

  private enter(request: RoomRequest): void {
    const active = this.request;
    this.socket.timeout(4500).emit("room:enter", request, (error: Error | null, result: RoomAdmission) => {
      if (this.request !== active) return;
      if (error) { this.reset("联机服务器响应超时"); return; }
      if (!result.ok) { this.reset(messages[result.error]); return; }
      this.credential = { mode: "resume", code: result.code, token: result.token };
      this.online = true;
      storeCredential(this.credential);
    });
  }

  leave(): void {
    if (this.socket.connected && this.request) this.socket.emit("room:leave");
    this.reset();
  }

  private reset(message = ""): void {
    this.request = this.credential = this.state = undefined;
    this.online = false;
    this.error = message;
    if (this.socket.connected && !message) this.changed();
    else {
      this.socket.disconnect();
      this.changed();
    }
    window.clearTimeout(this.moveTimer);
    this.pendingMove = undefined;
    storeCredential();
    this.previewChanged(null);
  }

  dispose(): void {
    this.socket.removeAllListeners();
    this.socket.disconnect();
    window.clearTimeout(this.moveTimer);
  }

  ready(): void {
    if (this.canPlay) this.socket.emit("room:ready", () => {});
  }

  preview(preview: ItemPreview | null): void {
    if (!this.canPlay) return;
    if (!preview) {
      if (this.previewSent) this.socket.emit("match:preview", null);
      this.previewSent = false;
      return;
    }
    const now = performance.now();
    if (!this.previewSent || now - this.lastPreview >= 48) {
      this.lastPreview = now;
      this.previewSent = true;
      this.socket.volatile.emit("match:preview", preview);
    }
  }

  advance(): void { /* The server owns elapsed time. */ }

  getSnapshot(): GameSnapshot { return this.state?.snapshot ?? this.empty; }

  dispatch(command: GameCommand, complete?: (accepted: boolean) => void): boolean {
    const { playerId, ...intent } = command;
    const frame = this.state;
    if (!frame || !this.canPlay || frame.stage !== "playing" || playerId !== frame.viewer
        || intent.type === "start_match" || intent.type === "test_skip_phase") return false;
    if (intent.type === "move_miner") {
      const hook = frame.snapshot?.world.hooks[playerId];
      if (frame.snapshot?.phase !== "mining" || frame.snapshot.miner !== playerId || hook?.phase !== "swinging"
          || frame.snapshot.effects?.disabledSeconds) return false;
      this.pendingMove = { phaseRevision: frame.phaseRevision, intent };
      window.clearTimeout(this.moveTimer);
      const wait = Math.max(0, 36 - (performance.now() - this.lastMove));
      if (wait === 0) this.flushMove();
      else this.moveTimer = window.setTimeout(() => this.flushMove(), wait);
      return true;
    }
    this.flushMove();
    const message = { phaseRevision: frame.phaseRevision, intent };
    this.socket.timeout(3500).emit("match:command", message, (error, accepted) => complete?.(!error && accepted));
    return true;
  }

  private flushMove(): void {
    if (!this.pendingMove) return;
    if (this.canPlay) {
      this.socket.volatile.emit("match:move", this.pendingMove);
      this.lastMove = performance.now();
    }
    this.pendingMove = undefined;
  }

  canPlaceObstacle(player: PlayerId, itemId: string, x: number, y: number): boolean {
    return this.canPlay && player === this.viewer && canPreviewTarget(this.getSnapshot(), player, itemId, x, y, false);
  }

  canUseTarget(player: PlayerId, itemId: string, x: number, y: number): boolean {
    return this.canPlay && player === this.viewer && canPreviewTarget(this.getSnapshot(), player, itemId, x, y, true);
  }
}
