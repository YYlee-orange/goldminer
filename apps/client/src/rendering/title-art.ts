import { mineArt } from "./mine-art";
import { drawDust, drawTumbleweed } from "./surface-motion";

export function titleHorizon(height: number): number { return height * .77; }

const plantShapes = [
  ["M-17 0Q-25 -9 -13 -9Q-17 -19 -8 -15Q-3 -24 4 -16Q16 -20 16 -11Q24 -9 18 -2Q3 5 -17 0Z", "#8c965e"],
  ["M-5 2Q-14 -9 -21 -10Q-14 -14 -3 -7Q-4 -22 -12 -26Q2 -22 4 -10Q14 -25 23 -23Q12 -16 9 -6Q16 -13 23 -10L10 2Z", "#77814d"],
  ["M-15 1Q-12 -6 -23 -13Q-12 -13 -6 -5Q-4 -13 -10 -22Q0 -18 1 -5Q7 -17 15 -18Q10 -10 9 -4Q16 -10 22 -9L12 1Z", "#9c995d"],
].map(([shape, color]) => ({ path: new Path2D(shape), color }));

const plants = Array.from({ length: 27 }, () => {
  const y = .746 + Math.random() * .22;
  return {
    x: .013 + Math.random() * .974,
    y,
    size: (.34 + Math.random() * .72) * (.72 + (y - .746) * 2.8),
    kind: Math.floor(Math.random() * plantShapes.length),
    phase: Math.random() * 2 * Math.PI,
    rate: .75 + Math.random() * 1.15,
    direction: Math.random() < .5 ? -1 : 1,
  };
}).sort((a, b) => a.y - b.y);

const windLanes = [
  { depth: .82, phase: 4.4, period: 15 },
  { depth: .87, phase: 10.5, period: 19 },
  { depth: .92, phase: 2.5, period: 17 },
  { depth: .955, phase: 15.2, period: 23 },
] as const;
const windSeed = Math.random() * 632.71;

function windRoll(cycle: number, lane: number): number {
  const value = Math.sin(cycle * 87.32 + lane * 14.67 + windSeed) * 11321.37;
  return value - Math.floor(value);
}

export function drawTitleDesert(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const horizon = titleHorizon(height);
  const sky = ctx.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, "#7fbdc1");
  sky.addColorStop(.72, "#d9dec1");
  sky.addColorStop(1, "#f0e4b4");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#f8e6ab";
  ctx.beginPath();
  ctx.arc(width * .77, height * .29, height * .095, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.scale(width / 1200, height / 660);
  const strata = [
    ["M0 416Q116 358 195 379Q306 302 377 362Q472 404 559 366Q648 328 724 376Q823 338 924 366Q1055 303 1200 350V660H0Z", "#b3b797"],
    ["M0 447Q102 407 194 424Q293 385 374 433Q477 399 548 434Q673 377 798 428Q944 376 1027 410Q1126 371 1200 421V660H0Z", "#c6af83"],
    ["M0 493Q79 479 123 452C152 432 160 409 173 397L187 382H231L260 404Q278 454 365 489Q451 471 550 493Q633 468 693 459Q729 446 744 421L758 412H785Q810 436 824 446Q858 464 903 476Q980 448 1012 412L1033 407L1050 376H1093Q1121 431 1150 458L1200 474V660H0Z", "#ca9a73"],
    ["M66 479Q142 455 173 397Q177 390 187 382H204Q187 419 163 437Q150 455 113 478Z M952 463Q1013 433 1037 407L1050 376H1061Q1054 420 1033 447L1004 467Z", "#dbb184"],
    ["M192 384L231 382L260 404Q278 454 365 489L319 488Q252 457 235 411Z M1080 377H1093Q1121 431 1150 458L1200 474L1149 481Q1091 450 1080 377Z", "#ad7f66"],
    ["M0 499Q140 510 264 493Q386 478 515 505Q690 516 795 494Q914 467 1020 498Q1110 513 1200 499V660H0Z", "#d7ad76"],
    ["M0 558Q214 529 413 563Q525 581 673 547Q825 521 980 569Q1104 589 1200 558V660H0Z", "#e4bb83"],
  ] as const;
  for (const [shape, color] of strata) {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(shape));
  }
  ctx.lineCap = "round";
  ctx.lineWidth = 1.55;
  ctx.strokeStyle = "#b48a688a";
  ctx.stroke(new Path2D("M158 438Q210 428 266 441M146 458Q196 449 303 466M1016 431Q1072 422 1126 434M1027 444Q1076 438 1111 446M87 611Q194 592 342 607M727 611Q820 596 918 613"));
  ctx.restore();
}

function drawTitlePlants(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
  const unit = height / 660;
  for (const plant of plants) {
    const { path, color } = plantShapes[plant.kind];
    const size = plant.size * unit;
    ctx.save();
    ctx.translate(plant.x * width, plant.y * height);
    ctx.scale(size * plant.direction, size);
    const sway = time ? Math.sin(plant.phase + time * plant.rate) * (plant.kind === 0 ? .08 : .15) : 0;
    ctx.transform(1, 0, sway, 1, 0, 0);
    ctx.fillStyle = color;
    ctx.fill(path);
    ctx.restore();
  }
}

export function drawTitleMotion(ctx: CanvasRenderingContext2D, width: number, height: number, time: number): void {
  const horizon = titleHorizon(height);
  const unit = Math.max(.66, height / 470);
  mineArt.drawClouds(ctx, width, horizon * .87, unit, time);
  mineArt.drawCacti(ctx, width, horizon, width * .49, time);
  drawTitlePlants(ctx, width, height, time);
  if (!time) return;
  drawDust(ctx, width, height * .89, time + 20);
  for (const [index, lane] of windLanes.entries()) {
    const cycle = Math.floor((time + lane.phase) / lane.period);
    const elapsed = (time + lane.phase) % lane.period - 2.5 * windRoll(cycle, index + 8);
    const variation = windRoll(cycle, index);
    const radius = unit * (6 + 12 * variation);
    const speed = width * (.092 + windRoll(cycle, index + 5) * .044) + 22;
    const x = -24 + speed * elapsed;
    if (elapsed >= 0 && x < width + 24) {
      drawTumbleweed(ctx, x, height * (lane.depth + (variation - .5) * .035), radius, elapsed, index);
    }
  }
}

export function drawGoldButton(ctx: CanvasRenderingContext2D): void {
  const nugget = new Path2D("M20 109Q9 83 35 66Q53 56 65 33Q77 13 113 17L151 22Q170 12 205 19Q231 24 246 48Q263 54 275 74Q287 92 280 115L295 137Q304 148 285 178Q280 208 256 222L219 236Q191 251 152 248L113 244Q67 242 51 222Q37 208 45 179L31 145Z");
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.save();
  ctx.translate(5, 7);
  ctx.fillStyle = "#4e3727";
  ctx.fill(nugget);
  ctx.restore();
  const gold = ctx.createLinearGradient(63, 30, 246, 232);
  gold.addColorStop(0, "#fff2af");
  gold.addColorStop(.38, "#ffdc73");
  gold.addColorStop(1, "#d68c30");
  ctx.fillStyle = gold;
  ctx.fill(nugget);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#634520";
  ctx.stroke(nugget);
  ctx.fillStyle = "#efbc53";
  ctx.fill(new Path2D("M40 81L67 52L103 44L125 61L88 74L52 105L32 109Z M260 61L272 84L264 106L286 140L274 177L255 207L222 218L236 185L243 130L224 101Z"));
  ctx.fillStyle = "#cd8330";
  ctx.fill(new Path2D("M55 196L77 214L124 226L152 229L206 223L256 206L249 223L218 234L151 246L109 241L73 231L52 219Z"));
  ctx.strokeStyle = "#fff4be";
  ctx.lineWidth = 5;
  ctx.stroke(new Path2D("M57 64Q77 34 105 33M45 90L54 80M205 36Q225 37 234 49"));
  ctx.strokeStyle = "#b7792c";
  ctx.lineWidth = 2.5;
  ctx.stroke(new Path2D("M63 198L81 207L98 209M243 190L252 172M245 114L251 125"));
}
