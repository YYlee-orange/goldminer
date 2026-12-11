export function drawDust(ctx: CanvasRenderingContext2D, width: number, ground: number, time: number): void {
  const gust = (time + 4) % 19;
  if (gust < 4.5) {
    ctx.lineCap = "round";
    for (let i = 0; i < 37; i++) {
      const life = (gust + i * .13) % 4.5 / 4.5;
      const x = ((i * 67.3 + gust * (146 + i % 8 * 12)) % (width + 80)) - 40;
      const y = ground - (3 + i % 13 * 2) * (1 + life * .44) + 4 * Math.sin(i + life * 6);
      ctx.strokeStyle = `rgba(243, 212, 159, ${Math.sin(Math.PI * life) * Math.sin(Math.PI * gust / 4.5) * .36})`;
      ctx.lineWidth = 1 + i % 3 * .5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 7 + i % 9 * 2, y - life * 4);
      ctx.stroke();
    }
  }
}

export function drawTumbleweed(ctx: CanvasRenderingContext2D, x: number, ground: number, radius: number, elapsed: number, variant = 0): void {
  const bouncePhase = (elapsed * (2.3 + .2 * variant)) % 1;
  const bounce = bouncePhase * (1 - bouncePhase) * (18 + 4 * Math.sin(elapsed * 3.2)) * radius / 12;
  ctx.save();
  ctx.fillStyle = `rgba(100, 68, 44, ${Math.max(.05, .28 - bounce * .028)})`;
  ctx.beginPath();
  ctx.ellipse(x, ground + 2, radius * .9, 2, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.translate(x, ground - radius - bounce);
  ctx.rotate(x / radius);
  ctx.scale(radius / 12, radius / 12);
  ctx.strokeStyle = "#856343";
  ctx.lineWidth = 1.45;
  for (let i = 0; i < 9; i++) {
    ctx.rotate(2 * Math.PI / 9);
    ctx.beginPath();
    ctx.moveTo(-5, -3);
    ctx.quadraticCurveTo(7 + variant, -13, 12 + (i + variant) % 3, 0);
    ctx.quadraticCurveTo(8, 5, 0, 7);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawWind(ctx: CanvasRenderingContext2D, width: number, ground: number, time: number): void {
  drawDust(ctx, width, ground, time);
  const roll = (time + 10) % 29;
  const x = -30 + 121 * roll + 6 * Math.sin(roll * 1.7);
  if (x <= width + 30) drawTumbleweed(ctx, x, ground, 12, roll);
}
