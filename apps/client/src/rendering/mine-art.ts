import "../../../../flash-art-prototype/art.js";

interface MineArt {
  readonly pivot: { x: number; y: number };
  drawLandscape(ctx: CanvasRenderingContext2D, width: number, height: number, ground: number, anchor: number, clouds?: boolean, cacti?: boolean): void;
  drawClouds(ctx: CanvasRenderingContext2D, width: number, ground: number, unit: number, time: number): void;
  drawRig(ctx: CanvasRenderingContext2D, angle: number, spoolRotation: number, effort: number, seconds: number): void;
  drawCacti(ctx: CanvasRenderingContext2D, width: number, ground: number, anchor: number, seconds: number): void;
  drawPortrait(ctx: CanvasRenderingContext2D): void;
  drawHook(ctx: CanvasRenderingContext2D, angle: number, extension: number, grip: number, magic?: boolean): void;
}

export const mineArt = (globalThis as typeof globalThis & { DuelMinerArt: MineArt }).DuelMinerArt;
