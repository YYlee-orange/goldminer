import type Phaser from "phaser";
import type { FieldSnapshot } from "@duel-miner/protocol";
import { PROTOTYPE_ONLY } from "@duel-miner/game-config";

const dirt = PROTOTYPE_ONLY.effects.dirt;

export function mudCovers(field: FieldSnapshot, point: { x: number; y: number }): boolean {
  if (field.kind !== "dirt" || field.seconds > dirt.seconds) return false;
  const dx = (point.x - field.x) / field.radius;
  const dy = (point.y - field.y) / field.radius;
  return dx * dx + ((dy - .01) / .91) ** 2 < 1;
}

export function makeMudTexture(textures: Phaser.Textures.TextureManager): string {
  const key = "mud-puddle";
  const tex = textures.createCanvas(key, 256, 256)!;
  const ctx = tex.getContext();
  ctx.lineCap = ctx.lineJoin = "round";
  const silhouette = new Path2D("M24 91Q9 74 33 56Q41 39 68 37Q76 17 107 17Q129 4 158 22Q177 17 194 35Q225 38 231 68Q249 84 242 111Q255 133 237 151Q240 175 215 187Q213 201 201 206Q191 209 191 223Q189 238 182 235Q177 233 180 221Q183 204 169 207Q158 211 156 230Q154 245 148 243Q141 240 145 226Q148 211 133 214Q118 216 116 231Q111 243 106 236Q102 231 106 222Q108 208 96 208Q85 205 82 221Q76 233 71 226Q67 222 72 212Q77 199 64 193Q45 187 34 171Q11 165 16 140Q3 128 15 110Q8 99 24 91Z");
  const mud = ctx.createLinearGradient(40, 19, 150, 245);
  mud.addColorStop(0, "#a97649");
  mud.addColorStop(.46, "#765036");
  mud.addColorStop(1, "#4b3329");
  ctx.fillStyle = mud;
  ctx.strokeStyle = "#402c24";
  ctx.lineWidth = 3;
  ctx.fill(silhouette);
  ctx.stroke(silhouette);
  ctx.strokeStyle = "#ce955d";
  ctx.lineWidth = 2.3;
  ctx.stroke(new Path2D("M29 92Q45 78 68 84M54 56Q68 49 87 51M106 68Q119 61 139 68M166 81Q196 72 212 91M28 130Q49 118 76 123M98 107Q120 98 141 107M161 142Q185 129 222 135M48 162Q68 155 92 164M104 180Q127 172 154 176M177 186Q196 180 210 165M149 222L148 236M185 215L183 229"));
  ctx.fillStyle = "#4d3529";
  ctx.fill(new Path2D("M58 58L76 40L91 37L108 59L90 54L84 59L73 48Z M151 44L163 29L175 35L188 48L170 46L164 37Z"));
  tex.refresh();
  return key;
}

export function drawMagnetZigs(g: Phaser.GameObjects.Graphics, field: FieldSnapshot, reduced: boolean): void {
  const remaining = Math.min(1, field.seconds * 2.4);
  const frame = reduced ? 0 : Math.floor((PROTOTYPE_ONLY.effects.magnet.seconds - field.seconds) * 8.5) % 3;
  for (let i = 0; i < 8; i++) {
    if (!reduced && (i + frame) % 5 === 0) continue;
    const angle = i * Math.PI / 4 + (frame - 1) * .11;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const length = 8 + ((i * 3 + frame * 2) % 5) * 2.1;
    const x = field.x + dx * (23 + (i % 2) * 2);
    const y = field.y + dy * (23 + (i % 2) * 2);
    g.lineStyle(2.25, 0x583a27, remaining).beginPath().moveTo(x, y)
      .lineTo(x + dx * length * .52 - dy * 3, y + dy * length * .52 + dx * 3)
      .lineTo(x + dx * length * .46 + dy * 3, y + dy * length * .46 - dx * 3)
      .lineTo(x + dx * length, y + dy * length).strokePath();
    g.lineStyle(1.25, 0xffd252, remaining).beginPath().moveTo(x, y)
      .lineTo(x + dx * length * .52 - dy * 3, y + dy * length * .52 + dx * 3)
      .lineTo(x + dx * length * .46 + dy * 3, y + dy * length * .46 - dx * 3)
      .lineTo(x + dx * length, y + dy * length).strokePath();
  }
}
