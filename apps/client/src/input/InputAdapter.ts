import { controls } from "@duel-miner/game-config";
import type { GameSession } from "@duel-miner/game-core";
import { playerIds } from "@duel-miner/protocol";
import type { GameCommand, GameSnapshot, MatchPhase, PlayerId } from "@duel-miner/protocol";
import type { NetworkGameSession } from "../NetworkGameSession";

export class InputAdapter {
  suspended = false;
  private phase: MatchPhase | undefined;
  private readonly placementMessage = new Map<PlayerId, { text: string }>();
  private feedbackRevision = 0;
  online?: NetworkGameSession;

  constructor(private readonly local: GameSession) {}

  get session(): GameSession { return this.online ?? this.local; }
  get viewer(): PlayerId | undefined { return this.online?.viewer; }
  get players(): readonly PlayerId[] { return this.viewer ? [this.viewer] : playerIds; }
  get blocked(): boolean { return this.suspended || Boolean(this.online && !this.online.canPlay); }

  send(type: Exclude<GameCommand["type"], "place_obstacle" | "buy_offer" | "use_item" | "move_miner">, playerId: PlayerId): boolean {
    return this.dispatch({ type, playerId });
  }

  dispatch(command: GameCommand): boolean {
    return !this.blocked && this.session.dispatch(command);
  }

  canPullHook(snapshot: GameSnapshot, id: PlayerId): boolean {
    const hook = snapshot.world.hooks[id];
    return snapshot.phase === "mining" && snapshot.miner === id && Boolean(hook?.carriedIds.length)
      && (hook?.phase === "attached" || hook?.phase === "returning");
  }

  hookAction(id: PlayerId): void {
    this.send(this.canPullHook(this.session.getSnapshot(), id) ? "pull_hook" : "launch_hook", id);
  }

  sync(snapshot: GameSnapshot): void {
    if (this.phase !== snapshot.phase) {
      this.placementMessage.clear();
      this.feedbackRevision++;
    }
    this.phase = snapshot.phase;
  }

  feedback(id: PlayerId): { text: string } | undefined { return this.placementMessage.get(id); }

  clearPlacementFeedback(id: PlayerId): void { this.placementMessage.delete(id); }

  canPlace(id: PlayerId, itemId: string, x: number, y: number, instant = false): boolean {
    return !this.blocked && (instant ? this.session.canUseTarget(id, itemId, x, y) : this.session.canPlaceObstacle(id, itemId, x, y));
  }

  place(id: PlayerId, itemId: string, point: { x: number; y: number } | undefined, instant = false): void {
    const command: GameCommand | undefined = point && (instant ? { type: "use_item", playerId: id, itemId, target: { x: point.x, y: point.y } }
      : { type: "place_obstacle", playerId: id, itemId, x: point.x, y: point.y });
    this.itemFeedback(id, command, instant ? "已使用" : "已放置", "此处无法放置，已放回道具栏");
  }

  use(id: PlayerId, itemId: string): void {
    this.itemFeedback(id, { type: "use_item", playerId: id, itemId }, "已使用", "当前无法使用这件道具");
  }

  private itemFeedback(id: PlayerId, command: GameCommand | undefined, success: string, failure: string): void {
    if (this.blocked) return;
    const revision = ++this.feedbackRevision;
    const show = (accepted: boolean) => {
      if (revision === this.feedbackRevision) this.placementMessage.set(id, { text: accepted ? success : failure });
    };
    if (command && this.online) {
      if (!this.online.dispatch(command, show)) show(false);
    } else show(Boolean(command && this.dispatch(command)));
  }

  pointer(playerId: PlayerId, x: number, y: number): void {
    if (Number.isFinite(x) && Number.isFinite(y)) this.send("launch_hook", playerId);
  }

  keyboard = (event: KeyboardEvent): void => {
    if (this.blocked || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    if (event.code === "Space" && event.target instanceof HTMLButtonElement) return;
    for (const id of this.players) {
      const keys = controls[this.online ? "p1" : id];
      if (event.code !== keys.launch && event.code !== keys.ready) continue;
      event.preventDefault();
      if (event.code === keys.ready) this.send("begin_mining", id);
      else this.hookAction(id);
      return;
    }
  };
}

