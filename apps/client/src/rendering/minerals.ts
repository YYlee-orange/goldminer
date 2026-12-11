import type Phaser from "phaser";
import { PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG as catalog } from "@duel-miner/game-config";
import type { MineKind, MineralKind } from "@duel-miner/protocol";
import { itemIconCanvas, paintItem } from "./item-icons";

const illustrated = ["cursed_coin", "empty_lucky_bag"] as const;
export const oreTextureDensity = 4;

const artwork = {
  gold: {
    outline: "M-12 5 Q-15 1 -10 -4 L-7 -10 Q-5 -12 -1 -11 Q2 -14 6 -11 L11 -7 L13 0 Q12 8 4 11 L-5 12Z",
    light: "#ffe283", dark: "#c48b38",
    facet: "M-10 -4L-6 -9L-2 -10L2 -7L-4 -2L-11 1Z",
    details: "M-9 -2L-5 -7L-2 -8 M4 8L8 5L10 2",
    detailColor: "#fff1aa",
  },
  diamond: {
    outline: "M-12 -5 L-8 -11 H8 L12 -5 L0 13Z",
    light: "#e0fbf1", dark: "#3b899e",
    facet: "M-8 -11H1L-4 -5H-12Z M-5 -4L0 11L4 -4Z",
    details: "M-12 -5 H12 M-8 -11 L-5 -5 L0 13 L5 -5 L8 -11",
    detailColor: "#438699",
  },
  emerald: {
    outline: "M-6 -12H6L12 -6V6L6 12H-6L-12 6V-6Z",
    light: "#bdf2a1", dark: "#287753",
    facet: "M-6 -12H6L3 -7H-3L-7 -3V3L-12 6V-6Z",
    details: "M-3 -7H3L7 -3V3L3 7H-3L-7 3V-3ZM6 12L3 7M12 -6L7 -3M-6 -12L-3 -7",
    detailColor: "#447b57",
  },
  ruby: {
    outline: "M-10 -8L-3 -12H7L12 -5L11 5L4 12L-5 11L-12 2Z",
    light: "#ffc0a4", dark: "#9c3142",
    facet: "M-10 -8L-3 -12H7L3 -6L-5 -4L-12 2Z",
    details: "M-5 -4L3 -6L7 -1L4 6L-3 7L-7 2ZM12 -5L7 -1M4 12L4 6M-12 2L-7 2",
    detailColor: "#a33e46",
  },
  rock: {
    outline: "M-13 5 L-10 -5 L-5 -11 L5 -12 L11 -7 L13 1 L10 9 L3 12 L-8 10Z",
    light: "#c3bcb1", dark: "#716d68",
    facet: "M-10 -5L-5 -10L5 -11L8 -8L2 -6L-4 -4L-10 1Z",
    details: "M-9 -5L-4 -4L-2 2L5 4L9 1 M-8 7L-3 8",
    detailColor: "#e0d5bf",
  },
} satisfies Record<MineralKind, {
  outline: string; light: string; dark: string; facet: string; details: string; detailColor: string;
}>;

const mediumGold = {
  outline: "M-13 4L-10 -5L-6 -10L1 -12L7 -9L10 -9L13 -2L11 7L5 11L-3 12L-9 9Z",
  facet: "M-11 -1L-7 -8L0 -11L5 -8L3 -3L-4 -1L-8 4Z",
  details: "M-10 0L-6 -6L0 -8 M3 -3L8 -5L10 0 M-7 7L-3 9L1 9",
};
const largeGold = {
  outline: "M-13 3L-11 -4L-7 -7L-5 -11L2 -12L6 -9L10 -8L13 -3L12 5L7 10L1 12L-7 10L-11 7Z",
  facet: "M-12 3L-9 -4L-6 -6L-3 -10L2 -11L7 -7L4 -2L-1 1L-8 4Z",
  details: "M-9 -1L-5 -5L-2 -9 M3 -1L8 -4L10 -1 M-7 7L0 8L5 6 M5 8L9 5",
};
const largeRock = {
  outline: "M-13 4L-10 -4L-7 -6L-4 -11L4 -12L10 -8L13 -1L11 7L6 11L-3 12L-10 9Z",
  facet: "M-11 2L-8 -5L-3 -10L4 -11L9 -7L4 -5L1 -2L-6 -1Z",
  details: "M-8 -4L-4 -3L1 -4L5 -7 M-4 -3L-5 2L-1 5L5 5L9 2 M-9 7L-5 8",
};
const boulder = {
  outline: "M-13 2L-11 -7L-5 -11L3 -12L8 -8L12 -5L13 2L10 9L4 12L-5 11L-11 7Z",
  facet: "M-11 1L-9 -6L-4 -10L3 -11L7 -7L4 -3L-2 -4L-6 0Z",
  details: "M-11 3L-6 0L-1 4L4 3L8 -2L12 -1 M-6 0L-4 6L-7 9 M4 3L5 8L9 9",
};
const massiveGold = {
  outline: "M-13 4L-11 -4L-7 -5L-6 -10L0 -12L6 -10L8 -6L12 -4L13 1L11 8L5 11L-1 12L-9 10Z",
  facet: "M-12 4L-10 -3L-6 -4L-5 -9L0 -11L5 -9L6 -6L4 -1L-1 -2L-5 2Z",
  details: "M-10 1L-6 0L-4 -4L1 -5L4 -8 M2 2L7 -2L10 0 M-7 7L-1 8L2 5L6 7L9 5",
};

export function isOre(kind: MineKind): kind is MineralKind {
  return Object.hasOwn(PROTOTYPE_ONLY.items, kind);
}

export function boneTexture(textures: Phaser.Textures.TextureManager, skull: boolean, radius: number): string {
  const id = skull ? "skull" : "bone";
  const key = `${id}-${radius}`;
  if (textures.exists(key)) return key;
  const width = radius * 2.36;
  const side = Math.ceil(width * oreTextureDensity);
  const tex = textures.createCanvas(key, side, side)!;
  const ctx = tex.getContext();
  ctx.scale(oreTextureDensity, oreTextureDensity);
  paintItem(ctx, id, width);
  tex.refresh();
  return key;
}

export function mineralTexture(kind: MineKind): string {
  return `mineral-${kind.endsWith("lucky_bag") ? "empty_lucky_bag" : kind}`;
}

export function createMineralTextures(textures: Phaser.Textures.TextureManager): void {
  for (const kind of illustrated) {
    const key = mineralTexture(kind);
    if (textures.exists(key)) continue;
    const radius = catalog[kind].placement!.radius;
    const size = (radius + 3) * 4;
    const texture = textures.createCanvas(key, size, size);
    if (!texture) throw new Error(`Could not create mineral texture ${key}`);
    texture.getContext().drawImage(itemIconCanvas(kind), 0, 0, size, size);
    texture.refresh();
  }
}

export function oreTexture(textures: Phaser.Textures.TextureManager, kind: MineralKind, radius: number): string {
  const key = `${mineralTexture(kind)}-${radius}`;
  if (textures.exists(key)) return key;

  const ratio = radius / PROTOTYPE_ONLY.items.diamond.radius;
  const art = artwork[kind];
  const shape = kind === "gold" && ratio >= 3 ? massiveGold : kind === "gold" && ratio >= 2 ? largeGold
    : kind === "gold" && ratio >= 1.5 ? mediumGold : kind === "rock" && ratio >= 2.5 ? boulder
    : kind === "rock" && ratio >= 1.5 ? largeRock : art;
  const size = Math.ceil((radius + 3) * 2 * oreTextureDensity);
  const texture = textures.createCanvas(key, size, size);
  if (!texture) throw new Error(`Could not create mineral texture ${key}`);

  // Scale the path before painting. The outline and facet strokes stay in world units.
  const scale = new DOMMatrix().scale(ratio);
  const sizedPath = (path: string) => {
    const sized = new Path2D();
    sized.addPath(new Path2D(path), scale);
    return sized;
  };
  const ctx = texture.getContext();
  ctx.setTransform(oreTextureDensity, 0, 0, oreTextureDensity, size / 2, size / 2);
  ctx.lineCap = ctx.lineJoin = "round";
  const fill = ctx.createLinearGradient(0, -radius, radius * .65, radius);
  fill.addColorStop(0, art.light);
  fill.addColorStop(1, art.dark);
  const outline = sizedPath(shape.outline);
  ctx.fillStyle = fill;
  ctx.fill(outline);
  ctx.fillStyle = kind === "rock" ? "#d8ccba80" : kind === "emerald" ? "#ecffd58a" : kind === "ruby" ? "#ffddb888" : "#fff2b984";
  ctx.fill(sizedPath(shape.facet));
  ctx.strokeStyle = "#4c3429";
  ctx.lineWidth = 2;
  ctx.stroke(outline);
  ctx.strokeStyle = art.detailColor;
  ctx.lineWidth = 1.15;
  ctx.stroke(sizedPath(shape.details));
  texture.refresh();
  return key;
}
