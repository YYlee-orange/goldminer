import type { GameIntent, IntentMessage, ItemPreview, RoomRequest } from "@duel-miner/protocol";

const roomCode = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/;
const resumeToken = /^[0-9a-f]{64}$/;
const itemKey = /^[a-z_]{1,40}$/;
const actionKeys = {
  continue: ["type"], begin_mining: ["type"], launch_hook: ["type"], pull_hook: ["type"], end_shop: ["type"], refresh_shop: ["type"],
  move_miner: ["type", "x"], place_obstacle: ["type", "itemId", "x", "y"],
  use_item: ["type", "itemId", "target"], buy_offer: ["type", "offerId"],
} as const satisfies Record<GameIntent["type"], readonly string[]>;

const object = (input: unknown): input is Record<string, unknown> =>
  input !== null && typeof input === "object" && Object.getPrototypeOf(input) === Object.prototype;
const keys = (input: Record<string, unknown>, allowed: readonly string[]) =>
  Object.keys(input).every((key) => allowed.includes(key));
const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const integer = (value: unknown): value is number => finite(value) && Number.isSafeInteger(value) && value >= 0;
const item = (value: unknown): value is string => typeof value === "string" && itemKey.test(value);
const point = (value: Record<string, unknown>) => finite(value.x) && finite(value.y);

export function readRoomRequest(input: unknown): RoomRequest | undefined {
  if (!object(input)) return;
  const { mode, code, token } = input;
  if ((mode === "match" || mode === "create") && keys(input, ["mode"])) return { mode };
  if (typeof code !== "string" || !roomCode.test(code)) return;
  if (mode === "join" && keys(input, ["mode", "code"])) return { mode, code };
  if (mode === "resume" && typeof token === "string" && resumeToken.test(token) && keys(input, ["mode", "code", "token"])) {
    return { mode, code, token };
  }
}

export function readIntent(input: unknown): IntentMessage | undefined {
  if (!object(input) || !keys(input, ["phaseRevision", "intent"]) || !integer(input.phaseRevision) || !object(input.intent)) return;
  const { intent, phaseRevision } = input;
  const { type } = intent;
  if (typeof type !== "string" || !Object.hasOwn(actionKeys, type) || !keys(intent, actionKeys[type as GameIntent["type"]])) return;
  switch (type) {
    case "move_miner": if (!finite(intent.x)) return; break;
    case "place_obstacle": if (!item(intent.itemId) || !point(intent)) return; break;
    case "buy_offer": if (!integer(intent.offerId)) return; break;
    case "use_item":
      if (!item(intent.itemId) || (intent.target !== undefined &&
        (!object(intent.target) || !keys(intent.target, ["x", "y"]) || !point(intent.target)))) return;
      break;
  }
  return { phaseRevision, intent: intent as GameIntent };
}

export function readPreview(input: unknown): ItemPreview | null | undefined {
  if (input === null) return null;
  if (object(input) && keys(input, ["itemId", "x", "y"]) && item(input.itemId) && finite(input.x) && finite(input.y)) {
    return { itemId: input.itemId, x: input.x, y: input.y };
  }
}
