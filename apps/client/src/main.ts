import Phaser from "phaser";
import { LocalGameSession } from "@duel-miner/game-core";
import { InputAdapter } from "./input/InputAdapter";
import { ObstacleDrag } from "./input/ObstacleDrag";
import { MiningScene } from "./scenes/MiningScene";
import { LocalHud } from "./ui/LocalHud";
import { ItemTooltip } from "./ui/ItemTooltip";
import { StartScreen } from "./ui/StartScreen";
import { NetworkGameSession } from "./NetworkGameSession";
import "./style.css";

const parent = document.querySelector<HTMLElement>("#game-canvas");
const orientationNotice = document.querySelector<HTMLDialogElement>("#orientation-notice");
const ghost = document.querySelector<HTMLElement>("#placement-ghost");
const rivalGhost = document.querySelector<HTMLElement>("#rival-placement-ghost");
const tooltipRoot = document.querySelector<HTMLElement>("#item-tooltip");
const title = document.querySelector<HTMLElement>(".start-screen");
const onlineBar = document.querySelector<HTMLElement>(".online-bar");
const connection = document.querySelector<HTMLElement>("[data-connection-status]");
const leave = document.querySelector<HTMLButtonElement>("[data-leave-online]");
if (!parent || !orientationNotice || !ghost || !rivalGhost || !tooltipRoot || !title || !onlineBar || !connection || !leave) {
  throw new Error("Missing game page controls");
}

const session = new LocalGameSession();
const input = new InputAdapter(session);
const drag = new ObstacleDrag(input, ghost, rivalGhost,
  (id, x, y) => scene.dropPoint(id, x, y, true), (id, point) => scene.screenPoint(id, point));
const tooltip = new ItemTooltip(tooltipRoot);
const hud = new LocalHud(input, drag, tooltip, () => network.leave());
const network = new NetworkGameSession(session.getSnapshot(), () => {
  const frame = network.frame;
  if (!network.joining && input.online) {
    drag.cancel();
    input.online = undefined;
    hud.showPlayer();
    start.show();
  } else if (frame && frame.stage !== "waiting" && !input.online) {
    input.online = network;
    hud.showPlayer(frame.viewer);
    start.hide();
    if (frame.stage === "ready") hud.openLobby();
  }
  onlineBar.hidden = !input.online;
  orientationNotice.toggleAttribute("data-online", Boolean(input.online));
  for (const panel of orientationNotice.querySelectorAll<HTMLElement>("[data-orientation-player]")) {
    panel.hidden = Boolean(input.viewer && panel.dataset.orientationPlayer !== input.viewer);
  }
  const message = !input.online || !frame ? "" : !network.connected ? "正在重连…"
    : frame.reconnectSeconds > 0 ? `对手断线 · 等待重连 ${frame.reconnectSeconds} 秒` : `房间 ${frame.code}`;
  if (connection.textContent !== message) connection.textContent = message;
  if (input.blocked) drag.cancel();
  start.syncNetwork();
}, (preview) => drag.showRemote(preview));
const start = new StartScreen(title, input, network, () => {
  start.hide();
  hud.openLobby();
});
const scene: MiningScene = new MiningScene(input, (snapshot) => hud.render(snapshot),
  (y, zoom, actorUnit) => hud.placeBadges(y, zoom, actorUnit), () => start.sceneryMotion);
tooltip.bind(parent, (x, y) => scene.shopItemAt(x, y));
window.addEventListener("keydown", input.keyboard);
const leaveRoom = () => {
  if (network.frame?.stage !== "playing" || window.confirm("离开将结束本场比赛。确定离开房间？")) network.leave();
};
leave.addEventListener("click", leaveRoom);

const mobilePortrait = window.matchMedia("(orientation: portrait) and (pointer: coarse)");
const enforceOrientation = () => {
  input.suspended = mobilePortrait.matches;
  if (input.suspended) {
    drag.cancel();
    tooltip.clear();
  }
  if (input.suspended && !orientationNotice.open) orientationNotice.showModal();
  if (!input.suspended && orientationNotice.open) orientationNotice.close();
};
orientationNotice.addEventListener("cancel", (event) => event.preventDefault());
mobilePortrait.addEventListener("change", enforceOrientation);
enforceOrientation();

function canvasSize(host: HTMLElement): { width: number; height: number } {
  const width = Math.max(1, host.clientWidth);
  const height = Math.max(1, host.clientHeight);
  const ratio = Math.max(1, Math.min(devicePixelRatio || 1, 3, Math.sqrt(3_200_000 / (width * height))));
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

const game = new Phaser.Game({
  type: Phaser.CANVAS,
  parent,
  backgroundColor: 0x9bcbbd,
  scale: { mode: Phaser.Scale.NONE, ...canvasSize(parent) },
  scene,
});
const resizeGame = () => {
  if (!game.isRunning) return;
  const { width, height } = canvasSize(parent);
  const current = game.scale.gameSize;
  if (width !== current.width || height !== current.height) game.scale.resize(width, height);
};
const gameSizeObserver = new ResizeObserver(resizeGame);
gameSizeObserver.observe(parent);
window.addEventListener("resize", resizeGame);
network.restore();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    window.removeEventListener("keydown", input.keyboard);
    window.removeEventListener("resize", resizeGame);
    gameSizeObserver.disconnect();
    mobilePortrait.removeEventListener("change", enforceOrientation);
    orientationNotice.close();
    drag.cancel();
    tooltip.clear();
    start.destroy();
    network.dispose();
    leave.removeEventListener("click", leaveRoom);
    game.destroy(true);
  });
}
