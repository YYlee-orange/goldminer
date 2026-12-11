import type Phaser from "phaser";
import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import type { FieldSnapshot } from "@duel-miner/protocol";

const turn = 2 * Math.PI;
const blastDuration = PROTOTYPE_ONLY.effects.blastSeconds;
const smokePaths = [
  "M8 29Q4 23 10 19Q7 13 14 10Q17 5 23 8Q30 3 34 10Q42 11 41 19Q47 24 41 30Q41 38 32 40Q27 46 20 41Q11 44 8 36Q2 33 8 29Z",
  "M5 29Q1 22 9 17Q5 10 15 8Q19 1 26 6Q33 2 37 9Q46 11 43 20Q50 26 43 32Q46 39 36 40Q32 47 24 43Q18 47 13 41Q5 42 4 34Z",
  "M6 25Q3 17 11 14Q10 7 18 8Q23 2 30 7Q39 3 42 13Q48 16 44 24Q49 30 42 34Q42 41 34 42Q28 47 22 42Q13 46 10 38Q3 37 6 29Z",
  "M9 28Q4 23 10 18Q9 11 16 9Q21 4 28 10Q35 6 40 13Q46 16 42 25Q48 31 40 35Q38 42 30 40Q24 45 18 40Q11 43 9 36Q3 34 9 28Z",
];

export function makeBurstTextures(textures: Phaser.Textures.TextureManager) {
  const smoke = smokePaths.map((outline, i) => {
    const key = `transform-smoke-${i}`;
    const tex = textures.createCanvas(key, 48, 48)!;
    const ctx = tex.getContext();
    const cloud = new Path2D(outline);
    ctx.fillStyle = "#e1edf4";
    ctx.strokeStyle = "#8d9eae";
    ctx.lineWidth = 1.2;
    ctx.fill(cloud);
    ctx.stroke(cloud);
    ctx.fillStyle = "#fffefa";
    ctx.fill(new Path2D("M8 27Q5 19 14 18Q8 13 16 10Q20 5 26 11Q34 6 39 15Q42 22 33 23Q39 19 33 16Q29 13 25 18Q23 22 27 24Q30 25 32 23Q31 28 25 29Q19 29 19 22Q15 24 16 30Q13 34 9 31Z"));
    ctx.strokeStyle = "#b4c4d1";
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.stroke(new Path2D(i % 2 === 0
      ? "M10 31Q14 37 20 33Q24 30 21 26Q18 23 15 26 M32 12Q39 15 37 20"
      : "M11 20Q16 15 21 19Q25 23 20 26Q17 28 15 25 M31 35Q39 35 40 29"));
    tex.refresh();
    return key;
  });
  const star = "transform-star";
  const tex = textures.createCanvas(star, 32, 32)!;
  const ctx = tex.getContext();
  const silhouette = new Path2D("M16 1Q18 13 31 16Q18 18 16 31Q13 19 1 16Q13 13 16 1Z");
  ctx.fillStyle = "#ffce48";
  ctx.fill(silhouette);
  ctx.strokeStyle = "#dc921d";
  ctx.stroke(silhouette);
  ctx.fillStyle = "#fffef0";
  ctx.fill(new Path2D("M16 9L18 14L23 16L18 18L16 23L14 18L9 16L14 14Z"));
  tex.refresh();
  return { smoke, star };
}

function spike(g: Phaser.GameObjects.Graphics, x: number, y: number, radius: number, tint: number, opacity: number) {
  const points = Array.from({ length: 16 }, (_, i) => {
    const angle = i * turn / 16;
    const reach = radius * (i % 2 ? .37 : i % 4 ? .72 : 1);
    return { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach };
  });
  g.fillStyle(tint, opacity).fillPoints(points, true);
}

export function paintBlast(g: Phaser.GameObjects.Graphics, field: FieldSnapshot, reduced: boolean): void {
  const { x, y, radius } = field;
  const age = 1 - Math.min(1, field.seconds / blastDuration);
  const growth = 1 - (1 - age) ** 3;
  const fade = Math.min(1, (1 - age) * 2.6) * (reduced ? .68 : 1);
  const phase = ((field.serial ?? 0) * .71) % turn;
  if (age < .27) {
    const intensity = (1 - age / .27) * fade;
    spike(g, x, y, radius * (.33 + growth * 1.05), 0xffbd46, intensity);
    spike(g, x, y, radius * (.20 + growth * .58), 0xffffd7, intensity);
  }
  const ring = radius * (.12 + growth * .92);
  const plume = radius * (.08 + .35 * Math.sin(age * Math.PI) * (1 - age * .63));
  for (let i = 0; i < 9; i++) {
    const angle = phase + (i + Math.sin(i * 8.2) * .22) * turn / 9;
    const spread = ring * (.86 + Math.sin(i * 5.3) * .14);
    const px = x + Math.cos(angle) * spread;
    const py = y + Math.sin(angle) * spread;
    const r = plume * (.7 + (i % 4) * .13);
    g.fillStyle(0x692d24, fade * .92).fillCircle(px, py, r * 1.12);
    g.fillStyle(0xe85b22, fade).fillCircle(px, py, r);
    g.fillStyle(0xffa338, fade).fillCircle(px - Math.cos(angle) * r * .28, py - r * .17, r * .72);
    g.fillStyle(0xffdf80, fade * (1 - age * .8)).fillCircle(px - r * .17, py - r * .27, r * .36);
  }
  if (age < .45) {
    const core = radius * .43 * (1 - age / .45);
    g.fillStyle(0xff902a, fade).fillCircle(x, y, core).fillStyle(0xffe29b, fade).fillCircle(x, y, core * .67);
    spike(g, x, y, core * 1.23, 0xfffbda, fade);
  }
  if (reduced) return;
  for (let i = 0; i < 12; i++) {
    const angle = phase + i * 2.39996;
    const reach = radius * (.42 + growth * (1 + (i % 5) * .13));
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const trail = radius * (.047 + (i % 3) * .026) * (1 - age);
    const ey = y + dy * reach + radius * .24 * age ** 2;
    g.lineStyle(Math.max(1, trail / 3), i % 3 === 0 ? 0xfff1b7 : 0xffae50, fade * (1 - age * .55))
      .lineBetween(x + dx * reach - dx * trail, ey - dy * trail, x + dx * reach, ey);
  }
}
