const bones = new Path2D("M13 -109Q36 -135 60 -115L83 -92 M17 -105L-3 -85L-30 -86 M73 -104L98 -91L122 -111 M42 -109L43 -64 M22 -98Q42 -85 66 -104 M26 -89Q43 -79 63 -94 M29 -80Q43 -72 61 -84 M29 -65Q48 -73 63 -64L60 -46Q44 -39 30 -48Z M34 -50L15 -33L4 -9L-9 -5 M56 -50L72 -33L92 -11L110 -9");
const shadow = new Path2D("M29 -163L20 -173L32 -174L40 -185L48 -172L61 -181L65 -167L78 -166L74 -153Q88 -134 62 -115L81 -112L106 -105L117 -121L130 -112L123 -97L102 -82L77 -87L70 -62L64 -49L80 -36L98 -19L112 -21L122 -11L115 2L92 1L65 -22L49 -38L29 -20L13 1L-12 5L-19 -8L-10 -20L0 -19L12 -39L23 -50L18 -87L1 -77L-30 -75L-39 -88L-32 -101L-20 -94L-3 -96L19 -113L35 -119Q16 -133 29 -163Z");
const skull = new Path2D("M27 -146Q24 -159 42 -165Q61 -170 72 -155Q82 -140 68 -130L64 -116L40 -116L38 -128Q28 -133 27 -146Z");

export function drawShockSkeleton(ctx: CanvasRenderingContext2D, alpha: number, beat: number): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.rotate((beat - 1) * .035);
  ctx.fillStyle = "#16253c";
  ctx.strokeStyle = "#a9ebff";
  ctx.lineWidth = 2;
  ctx.fill(shadow);
  ctx.stroke(shadow);
  ctx.strokeStyle = "#fff3cc";
  ctx.lineWidth = 5;
  ctx.stroke(bones);
  ctx.fillStyle = "#fff7da";
  ctx.fill(skull);
  ctx.fillStyle = "#263249";
  for (const x of [40, 60]) {
    ctx.beginPath();
    ctx.ellipse(x, -146, 6.2, 8.3, -.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fill(new Path2D("M49 -137L53 -131L45 -131Z"));
  ctx.strokeStyle = "#4a5260";
  ctx.lineWidth = 2;
  ctx.stroke(new Path2D("M43 -124L59 -125M47 -126V-119M53 -126V-119"));
  ctx.restore();
}

export function drawLightning(ctx: CanvasRenderingContext2D, x: number, y: number, crown: number, age: number, serial: number, still: boolean): void {
  const frame = still ? 0 : Math.floor(age * 14) % 3;
  const height = Math.max(22, crown);
  const reach = still ? 1 : Math.min(1, age * 12 + .16);
  const alpha = Math.max(0, 1 - age * 1.16) * (still ? .55 : 1);
  if (alpha === 0) return;
  ctx.save();
  ctx.translate(x, y - height);
  ctx.globalAlpha = alpha;
  const side = serial % 2 ? -1 : 1;
  ctx.scale(side, reach);
  const bend = [0, 8, -6][frame];
  const ribbon = new Path2D(`M-76 0C-91 ${height * .14} -36 ${height * .17} -51 ${height * .33}
    C${-66 + bend} ${height * .47} -11 ${height * .52} -31 ${height * .66}
    C-51 ${height * .82} -6 ${height * .83} 0 ${height}
    C4 ${height * .86} -28 ${height * .80} -21 ${height * .68}
    C-4 ${height * .51} ${-52 + bend} ${height * .45} -40 ${height * .34}
    C-26 ${height * .16} -66 ${height * .12} -56 0Z`);
  ctx.fillStyle = "#8ceaff";
  ctx.shadowBlur = 15;
  ctx.shadowColor = "#61cbff";
  ctx.fill(ribbon);
  ctx.shadowBlur = 0;
  const inner = new Path2D(`M-67 0C-79 ${height * .13} -34 ${height * .17} -45 ${height * .33}
    C${-59 + bend} ${height * .47} -8 ${height * .53} -26 ${height * .67}
    C-36 ${height * .81} -7 ${height * .85} 0 ${height}`);
  ctx.strokeStyle = "#f5ffff";
  ctx.lineWidth = Math.max(1, 4 - age * 3);
  ctx.stroke(inner);
  for (let index = 0; index < 3; index++) {
    const start = height * (.31 + index * .20);
    const root = -48 + index * 11;
    const branch = (index % 2 ? -1 : 1) * (20 + bend + index * 5);
    ctx.fillStyle = index ? "#c2f7ff" : "#57bde8";
    ctx.fill(new Path2D(`M${root} ${start}q${branch} 8 ${branch * .73} 23q-4 8 4 19q-12 -7 -8 -17q4 -10 ${-branch * .73} -21Z`));
  }
  ctx.restore();
}

export function drawLightningGlow(ctx: CanvasRenderingContext2D, x: number, y: number, actorScale: number, age: number): void {
  const radius = 148 * actorScale;
  const intensity = Math.max(0, 1 - age) ** 2.1;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius);
  halo.addColorStop(0, "#daffffd1");
  halo.addColorStop(.32, "#88e8ff6e");
  halo.addColorStop(1, "#58b9ed00");
  ctx.save();
  ctx.globalAlpha = intensity;
  ctx.fillStyle = halo;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}

export function drawStrengthAura(ctx: CanvasRenderingContext2D, seconds: number, surge: number, power: number, effort: number): void {
  ctx.save();
  ctx.translate(44, 1);
  const pulse = .98 + Math.sin(seconds * 6) * .047;
  const size = (.68 + (power - 1) * .42) * pulse * (1 + surge * .52 + effort * .14);
  ctx.scale(size, size);
  ctx.globalAlpha *= .58 + .24 * surge;
  const aura = ctx.createLinearGradient(0, -210, 0, 14);
  aura.addColorStop(0, "#ffeb621f");
  aura.addColorStop(.45, "#ffb34380");
  aura.addColorStop(1, "#ff9b3178");
  ctx.fillStyle = aura;
  ctx.strokeStyle = "#ffe27c9e";
  ctx.lineWidth = 2.7;
  const bend = Math.sin(seconds * 13) * 10;
  const flame = new Path2D(`M-91 6Q-108 -33 -83 -70L-85 -108L-57 -91Q-56 -135 -37 -158L-31 -130Q-16 -164 ${bend} -197Q22 -169 27 -131L46 -163Q68 -140 62 -101L92 -125Q78 -94 88 -73Q116 -37 91 6Q0 29 -91 6Z`);
  ctx.fill(flame);
  ctx.stroke(flame);
  ctx.fillStyle = "#fff3a630";
  ctx.fill(new Path2D("M-64 4Q-77 -35 -52 -77L-51 -56L-26 -113L-23 -83L3 -136L28 -88L43 -103L47 -59L63 -82Q79 -29 64 2Z"));
  ctx.restore();
}

export function drawHookSparks(ctx: CanvasRenderingContext2D, x: number, y: number, seconds: number): void {
  ctx.save();
  ctx.fillStyle = "#f1c9ff";
  for (let i = 0; i < 4; i++) {
    const cycle = (seconds * .87 + i * .23) % 1;
    const angle = i * 2.4 + cycle * .5;
    const px = x + Math.cos(angle) * (12 + 8 * cycle);
    const py = y + Math.sin(angle) * (10 + 7 * cycle);
    const size = Math.sin(Math.PI * cycle) * (2.7 + i % 2);
    ctx.globalAlpha = Math.min(.83, size / 2);
    ctx.fill(new Path2D(`M${px} ${py - size}l${size * .26} ${size * .74} ${size * .74} ${size * .26} -${size * .74} ${size * .26} -${size * .26} ${size * .74} -${size * .26} -${size * .74} -${size * .74} -${size * .26} ${size * .74} -${size * .26}Z`));
  }
  ctx.restore();
}
