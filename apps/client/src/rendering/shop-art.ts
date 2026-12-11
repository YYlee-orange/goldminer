const outline = "#38251f";
const privateCounter = .71;

export function drawShopKeeper(ctx: CanvasRenderingContext2D, width: number, height: number, privateShop: boolean, time: number): void {
  const unit = height / 660;
  const x = width * .82;
  const y = height * (privateShop ? privateCounter : .78) - 5 * unit;
  const scale = unit * (privateShop ? 1.23 : 1.18);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * (1 + Math.sin(time * 1.6) * .007), scale * (1 + Math.sin(time * 1.6) * .015));
  const blinking = time > 0 && time % 4.6 > 4.45;
  const shape = (path: string, fill?: string | CanvasGradient, line = outline, width = 2.8) => {
    const traced = new Path2D(path);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(traced);
    }
    ctx.strokeStyle = line;
    ctx.lineWidth = width;
    ctx.stroke(traced);
  };
  const cloth = ctx.createLinearGradient(0, -107, 0, 7);
  cloth.addColorStop(0, "#f4d9a6");
  cloth.addColorStop(1, "#b18660");
  shape("M-65 0L-61 -53Q-54 -85 -34 -98L29 -104Q58 -99 70 -63L78 0Z", cloth);
  shape("M-43 -94L-32 -97L-22 -63L28 -69L23 -101L36 -100L44 -64L62 0H-44L-34 -65Z", "#4e6d61");
  shape("M-29 -41L34 -46L35 -17Q7 -6 -26 -15Z", "#6e8574", "#3d564c", 2);
  shape("M-22 -19L-12 -34M23 -23L27 -39", undefined, "#9ba48a", 1.8);
  shape("M-28 -102L2 -94L27 -106L26 -88L8 -80L-4 -85L-22 -76L-20 -89Z", "#ae563b");
  shape("M5 -91L13 -88L8 -79L-2 -84Z", "#dc825a", outline, 2);
  shape("M-45 -88Q-62 -88 -79 -64L-98 -80L-108 -67Q-107 -51 -86 -39Q-69 -28 -48 -48L-31 -69Z", "#ebe0b7");
  shape("M-97 -78L-102 -92Q-103 -98 -108 -97L-110 -89L-120 -92Q-129 -90 -121 -83L-113 -81Q-124 -78 -118 -72L-109 -67Z", "#e8ad79");
  shape("M-127 -94L-119 -107L-109 -105L-104 -96L-115 -86L-124 -88Z", "#edb64a");
  shape("M-121 -99L-118 -104L-111 -103", undefined, "#fff0b3", 1.9);
  shape("M48 -94Q72 -88 76 -53L57 -23L34 -26L44 -52L34 -70Z", "#e2d0aa");
  shape("M58 -27L59 -10Q67 -6 67 0H35Q27 -7 35 -15L36 -28Z", "#e3a775");

  const skin = ctx.createLinearGradient(0, -168, 0, -90);
  skin.addColorStop(0, "#f7ca93");
  skin.addColorStop(1, "#d89361");
  shape("M-38 -119Q-55 -135 -46 -159Q-33 -184 -2 -179Q35 -180 38 -151L40 -137Q52 -146 57 -135Q58 -121 42 -117Q24 -94 -11 -94Q-35 -97 -38 -119Z", skin);
  shape("M-46 -160Q-57 -177 -42 -189Q-31 -206 -4 -199Q16 -207 38 -189Q54 -178 46 -150L40 -136L32 -151L18 -167Q-6 -154 -46 -160Z", "#463830");
  shape("M-44 -175Q-19 -185 -6 -195Q9 -192 19 -185M14 -189Q34 -183 42 -168", undefined, "#87654f", 3.3);
  shape("M-45 -139Q-38 -145 -26 -143M-8 -144Q2 -149 14 -146", undefined, "#624735", 4);
  if (blinking) shape("M-43 -129Q-37 -123 -31 -129M-9 -130Q-1 -124 7 -130", undefined, "#79513a", 2);
  else {
    shape("M-43 -134Q-38 -141 -32 -137Q-28 -133 -31 -124Q-37 -121 -42 -126Z M-9 -134Q-3 -143 4 -139Q10 -134 7 -124Q-1 -118 -8 -125Z", "#fff0c8", "#79513a", 2);
    shape("M-39 -131L-39 -126M-3 -132L-4 -126", undefined, "#382d27", 3.6);
  }
  shape("M11 -135Q18 -139 24 -133Q32 -118 19 -108Q6 -109 8 -121Z", "#b7d2b959", "#b48447", 3.2);
  shape("M22 -108L26 -103M15 -128L14 -120", undefined, "#f9e1a7", 2);
  shape("M-19 -133Q-26 -131 -30 -123Q-28 -117 -16 -119", "#fac995", "#925c3e", 2);
  shape("M-30 -110Q-11 -113 12 -108Q7 -90 -9 -91Q-27 -91 -30 -110Z", "#733b2c");
  shape("M-26 -108Q-10 -111 9 -107L5 -101Q-9 -99 -23 -102Z", "#fff0cb", "#8f563d", 1.4);
  shape("M-16 -118Q-4 -128 6 -119Q18 -111 27 -117Q24 -106 10 -107Q-4 -106 -13 -112Q-25 -104 -35 -111Q-40 -114 -38 -119Q-26 -113 -16 -118Z", "#543c30");
  ctx.restore();
}

export function drawShop(ctx: CanvasRenderingContext2D, width: number, height: number, ledge: number, privateShop: boolean): void {
  const unit = height / 660;
  const wall = ctx.createLinearGradient(0, 0, 0, height);
  wall.addColorStop(0, privateShop ? "#263b38" : "#402c22");
  wall.addColorStop(1, privateShop ? "#557068" : "#79533f");
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, width, height);

  const plank = 94 * unit;
  for (let x = 0; x < width; x += plank) {
    ctx.fillStyle = "#231b1735";
    ctx.fillRect(x, 0, 3 * unit, height);
    ctx.fillStyle = "#f0c68a14";
    ctx.fillRect(x + 3 * unit, 0, 2 * unit, height);
    ctx.fillStyle = "#2b221c45";
    ctx.fillRect(x + 19 * unit, ledge + height * .29, 3 * unit, 3 * unit);
  }
  const aisle = ctx.createLinearGradient(0, ledge, 0, height);
  aisle.addColorStop(0, "#e1ad7124");
  aisle.addColorStop(1, "#24191438");
  ctx.fillStyle = aisle;
  ctx.fillRect(width * .28, ledge, width * .42, height - ledge);

  for (const x of [width * .065, width * .935]) {
    ctx.fillStyle = "#30251d9e";
    ctx.fillRect(x - 14 * unit, ledge, 28 * unit, height);
    ctx.strokeStyle = "#a07a594d";
    ctx.lineWidth = 3 * unit;
    ctx.strokeRect(x - 7 * unit, ledge, 14 * unit, height);
    ctx.beginPath();
    ctx.moveTo(x, ledge + 52 * unit);
    ctx.lineTo(x + (x < width / 2 ? 1 : -1) * 47 * unit, ledge);
    ctx.lineWidth = 13 * unit;
    ctx.strokeStyle = "#473127";
    ctx.stroke();
  }
  ctx.fillStyle = privateShop ? "#62725e" : "#a87850";
  ctx.fillRect(0, ledge, width, 15 * unit);
  ctx.fillStyle = "#251a18";
  ctx.fillRect(0, ledge + 14 * unit, width, 4 * unit);

  // The hooks and merchandise stay in the open center aisle.
  const shelves = width * .155;
  for (const row of [.48, .65]) {
    const y = height * row;
    ctx.fillStyle = "#281e197c";
    ctx.fillRect(shelves - 64 * unit, y - 56 * unit, 141 * unit, 59 * unit);
    for (let i = 0; i < 3; i++) {
      const x = shelves + (i * 27 - 31) * unit;
      const jar = (18 + (i * 9) % 17) * unit;
      ctx.fillStyle = ["#8e825b", "#a57a51", "#6f8581"][i];
      ctx.beginPath();
      ctx.roundRect(x, y - jar, 18 * unit, jar, 4 * unit);
      ctx.fill();
      ctx.fillStyle = "#d3af7a";
      ctx.fillRect(x + 2 * unit, y - jar - 3 * unit, 12 * unit, 4 * unit);
      ctx.fillStyle = "#e5c99438";
      ctx.fillRect(x + 3 * unit, y - jar + 6 * unit, 3 * unit, jar * .44);
    }
    ctx.fillStyle = "#ac7950";
    ctx.fillRect(shelves - 67 * unit, y, 146 * unit, 7 * unit);
  }

  for (const x of [width * .235, width * .72]) {
    const y = ledge + 72 * unit;
    ctx.fillStyle = "#30231a";
    ctx.fillRect(x - 2 * unit, ledge, 4 * unit, 58 * unit);
    ctx.fillRect(x - 13 * unit, y - 15 * unit, 26 * unit, 31 * unit);
    ctx.fillStyle = "#efb365";
    ctx.fillRect(x - 9 * unit, y - 11 * unit, 18 * unit, 22 * unit);
  }

  const counter = height * (privateShop ? privateCounter : .78);
  const counterLeft = width * (privateShop ? .04 : .72);
  const counterWidth = width * .934 - counterLeft;
  const counterFront = ctx.createLinearGradient(0, counter, 0, height);
  counterFront.addColorStop(0, privateShop ? "#557065" : "#855940");
  counterFront.addColorStop(1, privateShop ? "#283f3a" : "#473127");
  ctx.fillStyle = counterFront;
  ctx.fillRect(counterLeft, counter, counterWidth, height - counter);
  for (const x of [.16, .50, .83]) {
    ctx.fillStyle = "#2a21195c";
    ctx.fillRect(counterLeft + x * counterWidth, counter + 10 * unit, 4 * unit, height - counter);
  }
  ctx.fillStyle = "#d4a875";
  ctx.fillRect(counterLeft - 10 * unit, counter - 5 * unit, counterWidth + 20 * unit, 9 * unit);
  ctx.fillStyle = "#594032";
  ctx.fillRect(counterLeft - 6 * unit, counter + 4 * unit, counterWidth + 12 * unit, 8 * unit);
}

export function drawShopLights(ctx: CanvasRenderingContext2D, width: number, height: number, ledge: number, time: number): void {
  const unit = height / 660;
  for (const fraction of [.235, .72]) {
    const x = width * fraction;
    const y = ledge + 72 * unit;
    const sway = time ? Math.sin(time * 4.3 + fraction * 14) * .23 + Math.sin(time * 9) * .065 : 0;
    const halo = (71 + (time ? 7 * Math.sin(time * 4 + fraction * 18) : 0)) * unit;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, halo);
    glow.addColorStop(0, "#ffcd775e");
    glow.addColorStop(1, "#ffcd7700");
    ctx.fillStyle = glow;
    ctx.fillRect(x - halo, y - halo, 2 * halo, 2 * halo);
    ctx.save();
    ctx.translate(x, y + 7 * unit);
    ctx.scale(unit, unit);
    ctx.rotate(sway);
    ctx.fillStyle = "#fff3a3";
    ctx.fill(new Path2D("M0 1C-7 -1 -5 -8 -1 -10Q2 -13 1 -17Q9 -8 5 -2Q3 1 0 1Z"));
    ctx.fillStyle = "#fffde1";
    ctx.fill(new Path2D("M0 0Q-4 -3 1 -9Q5 -4 2 0Z"));
    ctx.restore();
  }
}
