const MineArt = (() => {
  const pivot = { x: 632, y: 196 };
  const ink = "#402820";

  function painter(ctx) {
    function shape(d, fill, stroke, weight = 2.5) {
      const path = new Path2D(d);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(path);
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = weight;
        ctx.stroke(path);
      }
    }

    function oval(x, y, rx, ry, fill, stroke, weight = 2) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = weight;
        ctx.stroke();
      }
    }

    function gradient(y1, y2, light, dark) {
      const color = ctx.createLinearGradient(0, y1, 0, y2);
      color.addColorStop(0, light);
      color.addColorStop(1, dark);
      return color;
    }

    return { shape, oval, gradient };
  }

  function profile(width, levels) {
    return (x) => {
      const t = Math.max(0, Math.min(levels.length - 1, x / width * (levels.length - 1)));
      const i = Math.min(levels.length - 2, Math.floor(t));
      const f = t - i;
      const a = levels[Math.max(0, i - 1)];
      const b = levels[i];
      const c = levels[i + 1];
      const d = levels[Math.min(levels.length - 1, i + 2)];
      return b + .5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * b - a - 3 * c + d)));
    };
  }

  function trace(ctx, edge, from, to) {
    ctx.moveTo(from, edge(from));
    const steps = Math.max(2, Math.ceil(Math.abs(to - from) / 7));
    for (let i = 1; i <= steps; i++) {
      const x = from + (to - from) * i / steps;
      ctx.lineTo(x, edge(x));
    }
  }

  function fillBelow(ctx, edge, width, bottom, color) {
    ctx.beginPath();
    trace(ctx, edge, 0, width);
    ctx.lineTo(width, bottom);
    ctx.lineTo(0, bottom);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function strokeEdge(ctx, edge, from, to, color, weight) {
    ctx.beginPath();
    trace(ctx, edge, from, to);
    ctx.strokeStyle = color;
    ctx.lineWidth = weight;
    ctx.stroke();
  }

  function paintAt(ctx, x, y, scale, draw) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    draw();
    ctx.restore();
  }

  function drawClouds(ctx, width, ground, unit, time = 0) {
    const { shape } = painter(ctx);
    const narrow = width < 620;
    const cloud = () => {
      shape("M-81 8 C-68 1 -52 1 -39 1 C-32 -11 -14 -16 -3 -7 C8 -10 20 -5 24 0 C47 -2 63 2 76 9 Q5 14 -81 8Z", "#f0edca");
    };
    const clouds = narrow
      ? [[.1, .47, .40], [.88, .58, .62]]
      : [[.13, .42, .65], [.36, .35, .80], [.61, .51, .54], [.91, .25, .69]];
    for (const [x, y, scale] of clouds) {
      const margin = 85 * unit;
      const position = (width * x + margin + time * (9 + scale * 6)) % (width + margin * 2) - margin;
      paintAt(ctx, position, ground * y, unit * scale, cloud);
    }
  }

  function drawSky(ctx, width, ground, unit, clouds) {
    const { oval, gradient } = painter(ctx);
    ctx.fillStyle = gradient(0, ground, "#79bfc2", "#dbe7bc");
    ctx.fillRect(0, 0, width, ground + 12 * unit);
    const narrow = width < 620;
    const sunRadius = Math.min(30 * unit, ground * .22);
    oval(width * (narrow ? .26 : .77), ground * (narrow ? .58 : .37), sunRadius, sunRadius, "#f8e4a6");
    if (clouds) drawClouds(ctx, width, ground, unit);
    const hills = [
      { levels: [-35, -38, -22, -38, -29, -16, -37, -27, -48, -34], colors: ["#aebb99", "#bdbe8c"] },
      { levels: [-17, -25, -22, -9, -13, -11, -25, -18, -13, -23], colors: ["#c9b580", "#dfbb84"] },
    ];
    for (const { levels, colors } of hills) {
      const ridgeline = profile(width, levels);
      const edge = (x) => ground + unit * ridgeline(x);
      fillBelow(ctx, edge, width, ground + 12 * unit, gradient(ground - unit * 54, ground, ...colors));
    }
  }

  function drawSurface(ctx, width, surface, unit, cacti) {
    const { shape, gradient } = painter(ctx);
    const mesa = () => {
      shape("M-110 0 C-86 -11 -64 -15 -51 -36 C-34 -56 -31 -60 -25 -78 C-22 -89 -16 -93 -2 -93 L20 -92 C35 -91 37 -75 40 -65 C44 -50 50 -40 64 -31 C79 -21 99 -20 118 0Z", gradient(-93, 0, "#c49572", "#cea777"));
      shape("M-8 -92 Q10 -87 17 -91 C13 -73 16 -57 27 -42 C38 -27 65 -17 77 0 H-76 C-46 -16 -31 -59 -8 -92Z", "#d6b181");
      shape("M26 -88 C41 -73 38 -56 52 -42 C63 -28 81 -24 96 -23 L113 -4 L74 -4 C48 -22 21 -28 26 -88Z", "#ae8061");
      shape("M-44 -46 Q-1 -35 47 -44 M-54 -33 Q-23 -24 2 -25 M31 -24 Q51 -23 71 -27", null, "#ab7d5e", 1.6);
      shape("M-26 -68 Q3 -63 36 -67 M-67 -17 Q-10 -10 55 -15", null, "#e2bd8b", 1.5);
    };

    const grass = () => {
      shape("M-3 1 Q-11 -10 -20 -9 Q-12 -5 -9 0 Q-15 -2 -22 -1 Q-13 2 -3 3 Q8 3 20 -3 Q13 -3 6 0 Q9 -8 16 -11 Q5 -9 1 0 Q0 -7 -6 -11 Q-2 -5 -3 1Z", "#7c824b");
    };
    const yucca = () => {
      shape("M-3 1Q-14 -10 -24 -12Q-9 -11 -2 -5Q-3 -17 -11 -25Q0 -22 3 -7Q6 -22 16 -27Q10 -16 8 -5Q18 -15 27 -16Q17 -7 13 0Z", "#818e58", "#657044", 1.2);
      shape("M4 -1L15 -23M0 -3L-9 -21", null, "#b4b07b", 1);
    };
    const brush = () => {
      shape("M-16 1Q-26 -7 -15 -9Q-18 -17 -9 -15Q-8 -23 0 -17Q9 -22 13 -14Q24 -16 23 -6Q25 0 14 2Z", "#8d975f", "#707744", 1.4);
      shape("M-12 -8Q-3 -12 2 -5M9 -12L13 -8", null, "#a9a570", 1.2);
    };
    const stone = () => {
      shape("M-15 1 L-12 -4 Q-6 -8 3 -7 Q11 -7 17 0 Q5 5 -15 1Z", "#be8c60", "#875d41", 1.4);
      shape("M-8 -3 Q-3 -6 3 -4", null, "#e2b387", 1.4);
    };

    // Frame the winch with distinct landmarks, preserving each prop's proportions.
    const narrow = width < 620;
    const places = narrow
      ? [[.04, -9, .57, mesa], [.92, -9, .60, mesa], [.16, 0, .57, yucca], [.26, 0, .39, brush], [.34, 1, .57, grass], [.73, 0, .62, grass], [.59, 2, .53, stone]]
      : [[.14, -7, .66, mesa], [.75, -9, .78, mesa], [.96, -10, .91, mesa], [.115, 0, .48, brush], [.21, 0, .70, yucca], [.30, 0, .81, grass], [.39, 1, .57, grass],
        [.61, 1, .67, stone], [.66, 0, .56, brush], [.73, 0, .51, yucca], [.899, 0, .56, yucca], [.97, 0, .75, stone]];
    for (const [fraction, offset, scale, draw] of places) {
      const x = width * fraction;
      paintAt(ctx, x, surface(x) + offset * unit, scale * unit, draw);
    }
    if (cacti) paintCacti(ctx, width, surface, unit, 0);
  }

  function paintCacti(ctx, width, surface, unit, time) {
    const { shape, gradient } = painter(ctx);
    const spots = width < 620 ? [[.039, .28], [.22, .39], [.67, .31], [.86, .48], [.93, .28]]
      : [[.065, .58], [.17, .42], [.261, .67], [.69, .43], [.81, .86], [.855, .46], [.952, .52]];
    for (const [fraction, scale] of spots) {
      const x = fraction * width;
      paintAt(ctx, x, surface(x), scale * unit, () => {
        ctx.rotate(time ? .025 * Math.sin(time * 1.32 + fraction * 19) : 0);
        shape("M-5 0 L-6 -16 Q-24 -15 -24 -37 Q-24 -44 -19 -43 Q-15 -43 -15 -35 Q-15 -26 -6 -25 L-7 -53 Q-7 -64 0 -64 Q7 -64 7 -54 L7 -35 Q16 -34 16 -46 Q16 -54 21 -54 Q26 -54 26 -46 Q26 -24 8 -25 L8 0Z", gradient(-64, 0, "#8e9c5c", "#677b48"), "#556540", 2.15);
        shape("M-2 -57 L0 -8 M-21 -37 Q-22 -25 -12 -22 M21 -48 Q22 -37 14 -32", null, "#afb27a", 1.6);
      });
    }
  }

  function drawSoil(ctx, width, height, ground, surface, unit) {
    const { shape, gradient } = painter(ctx);
    const depth = height - ground;
    const ridgeWidth = Math.max(width, 800 * unit);
    const ridgeOffset = (ridgeWidth - width) / 2;
    const beds = [
      { level: .045, ridge: [3, -1, 4, -2, 3, 0, -4, 1, -3], colors: ["#cc945e", "#b47b52"] },
      { level: .191, ridge: [12, 8, -5, -17, -12, 4, 9, -5, -11], colors: ["#b98155", "#ac734e"] },
      { level: .354, ridge: [-11, 4, 19, 12, -7, -3, 17, 2, -16], colors: ["#ad7250", "#9c6448"] },
      { level: .531, ridge: [17, 2, -20, -14, 3, 19, 14, -4, -19], colors: ["#a56b4e", "#8e5946"] },
      { level: .703, ridge: [-15, -5, 9, 12, -12, -17, -2, 19, 8], colors: ["#925d49", "#815244"] },
      { level: .871, ridge: [6, -11, -5, 15, 11, -8, -12, 3, -10], colors: ["#815347", "#6c463c"] },
    ];

    const edges = [surface];
    fillBelow(ctx, surface, width, height, gradient(ground, ground + depth * .085, "#e6b67d", "#c98c57"));
    beds.forEach(({ level, ridge, colors }, i) => {
      const outline = profile(ridgeWidth, ridge);
      const y = ground + depth * level;
      const edge = (x) => y + unit * outline(x + ridgeOffset);
      const nextY = ground + depth * (beds[i + 1]?.level ?? 1);
      edges.push(edge);
      fillBelow(ctx, edge, width, height, gradient(y, nextY, ...colors));
    });

    // The seam widths are independent of the height of each sandstone bed.
    const seams = [
      [[.02, .21], [.27, .42], [.65, .8], [.85, .98]],
      [[.04, .17], [.24, .40], [.53, .62], [.72, .95]],
      [[.02, .19], [.31, .49], [.54, .69], [.83, .98]],
      [[.03, .25], [.36, .45], [.57, .76], [.82, .95]],
      [[.04, .13], [.19, .38], [.46, .59], [.71, .97]],
      [[.01, .21], [.30, .5], [.57, .68], [.79, .93]],
    ];
    edges.slice(1).forEach((edge, i) => {
      strokeEdge(ctx, edge, 0, width, i === 0 ? "#99644259" : "#69433396", (i === 0 ? .85 : 1.22) * unit);
      for (const [a, b] of seams[i]) {
        const taper = (x) => Math.sin(Math.PI * (x / width - a) / (b - a));
        const warm = (x) => edge(x) + (2.8 + taper(x) * 2.4) * unit;
        const dark = (x) => edge(x) + (9 + taper(x) * (4 + i)) * unit;
        strokeEdge(ctx, warm, a * width, b * width, "#f6bd8655", 1.35 * unit);
        strokeEdge(ctx, dark, (a + .012) * width, (b - .012) * width, "#74493765", .8 * unit);
      }
    });

    // Short strata inside the beds taper to a point instead of repeating the seams.
    const deposits = [
      [1, .02, .21, .56, 6], [1, .75, .97, .52, 7],
      [2, .13, .32, .52, -6], [2, .81, .99, .82, -5],
      [3, .01, .16, .67, 7], [3, .71, .88, .56, 6],
      [4, .09, .24, .71, -5], [4, .79, .99, .68, -7],
      [5, .04, .19, .55, 6], [5, .68, .85, .65, 5],
      [6, .22, .37, .5, -5], [6, .77, .96, .49, 5],
    ];
    for (const [bed, a, b, position, rise] of deposits) {
      const start = a * width;
      const end = b * width;
      const taper = (x) => Math.sin(Math.PI * (x - start) / (end - start));
      const band = (x) => {
        const top = edges[bed](x);
        const bottom = edges[bed + 1]?.(x) ?? height;
        return top + (bottom - top) * position + unit * rise * taper(x);
      };
      ctx.beginPath();
      trace(ctx, band, start, end);
      trace(ctx, (x) => band(x) + 4.5 * unit * taper(x), end, start);
      ctx.fillStyle = "#75493636";
      ctx.fill();
      strokeEdge(ctx, band, start + 4 * unit, end - 4 * unit, "#f3bc8460", .9 * unit);
    }

    const lenses = [
      [.14, 2, .42, 1.0], [.88, 2, .35, .66], [.29, 3, .7, .55],
      [.76, 4, .55, .89], [.095, 5, .46, .75], [.91, 5, .54, .65], [.34, 6, .52, .54],
    ];
    const lens = () => {
      shape("M-52 0 Q-40 -12 -17 -14 C9 -18 28 -6 46 -3 Q31 7 9 4 Q-5 0 -12 7 Q-33 11 -52 0Z", "#6d46353c");
      shape("M-44 -1 Q-23 -12 -2 -10 Q15 -7 30 -4 M-34 5 Q-20 8 -10 4", null, "#e6aa7461", 1.25);
      shape("M-21 -5 l5 -2 m7 1 l6 0 m15 2 l7 2", null, "#6d463578", .9);
    };
    for (const [fraction, bed, offset, size] of lenses) {
      const x = fraction * width;
      const top = edges[bed](x);
      const bottom = edges[bed + 1]?.(x) ?? height;
      paintAt(ctx, x, top + (bottom - top) * offset, unit * size, lens);
    }

    const faults = [
      [.19, 1, .1, .65, "M0 0 L-8 12 L-2 23 L-12 37 L-8 43 M-2 23 L12 28 L20 38 M-8 13 L-20 22"],
      [.82, 2, 0, .88, "M0 0 L9 12 L6 23 L21 37 L20 48 M6 23 L-7 32 L-9 43 M15 31 L26 32"],
      [.35, 4, .06, .68, "M0 0 L-10 12 L-8 26 L-20 37 M-8 26 L6 31 L14 42 M-10 12 L-22 14"],
      [.68, 5, .08, .69, "M0 0 L10 15 L5 25 L14 34 L15 45 M5 25 L-8 31 L-12 36"],
    ];
    for (const [fraction, bed, offset, size, path] of faults) {
      const x = width * fraction;
      const y = edges[bed](x) + (edges[bed + 1](x) - edges[bed](x)) * offset;
      paintAt(ctx, x, y, unit * size, () => {
        ctx.translate(.9, 0);
        shape(path, null, "#ecb57e58", 2.3);
        ctx.translate(-.9, 0);
        shape(path, null, "#704534", 1.5);
      });
    }

    // Stable flecks are painted at display scale, including after a resize.
    let seed = 3707;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const count = Math.round(width * depth / (540 * unit * unit));
    for (let i = 0; i < count; i++) {
      const x = random() * width;
      const y = ground + 17 * unit + random() * Math.max(0, depth - 17 * unit);
      const size = (.38 + random() * 1.3) * unit;
      const center = Math.abs(x / width - .5) < .22;
      ctx.fillStyle = i % 3 ? (center ? "#f3bf8c20" : "#f3bf8c45") : "#663e303b";
      ctx.fillRect(x, y, size * (1 + random() * 1.4), size * .6);
    }

    strokeEdge(ctx, surface, 0, width, "#87583d", 1.65 * unit);
  }

  function groundShape(width, ground, anchor) {
    const unit = Math.max(.44, Math.min(ground / 145, 1.25));
    const groundProfile = profile(width, [1.3, -.6, 1.4, -1.2, -.4, .5, -1.7, .9, .2, -1.2]);
    const reference = groundProfile(anchor);
    const surface = (x) => ground + (groundProfile(x) - reference) * 2.8 * unit;
    return { surface, unit };
  }

  function drawCacti(ctx, width, ground, anchor, time) {
    const { surface, unit } = groundShape(width, ground, anchor);
    paintCacti(ctx, width, surface, unit, time);
  }

  function drawLandscape(ctx, width, height, ground, anchor, clouds = true, cacti = true) {
    const { surface, unit } = groundShape(width, ground, anchor);
    drawSky(ctx, width, ground, unit, clouds);
    drawSoil(ctx, width, height, ground, surface, unit);
    drawSurface(ctx, width, surface, unit, cacti);
  }

  function drawMinerHead(ctx) {
    const { shape, oval, gradient } = painter(ctx);
    shape("M-11 -1 Q4 7 16 -3 L32 6 L24 8 L29 15 L10 10 L-4 12 L-14 6Z", "#b95038", ink, 2.5);
    shape("M0 5 Q10 7 17 2", null, "#f19a62", 2);
    shape("M-27 -32 Q-14 -46 10 -40 Q24 -38 23 -22 Q32 -27 31 -17 Q30 -9 20 -9 L16 0 Q0 10 -18 2 L-25 -5 Q-39 -3 -40 -10 Q-41 -17 -31 -19Z", gradient(-37,4,"#ffdaa3","#db9466"), ink, 2.9);
    shape("M21 -23 Q28 -24 27 -18 Q26 -15 22 -15", null, "#ad704f", 1.9);
    shape("M-29 -7 Q-22 -14 -13 -10 Q-4 -7 3 -10 Q-1 -3 -8 -1 Q3 2 13 -5 L21 -13 Q23 -2 15 5 L18 6 Q9 16 -2 16 L-5 20 Q-21 14 -24 7 Q-33 9 -38 4 Q-31 2 -29 -7Z", gradient(-13,18,"#f5ebcb","#adad99"), ink, 2.55);
    shape("M-34 2 Q-26 2 -21 -4 Q-16 -1 -10 -2 M-10 10 Q-3 12 6 7", null, "#c4c1aa", 1.6);
    shape("M-33 -15 Q-31 -19 -26 -19", null, "#ffe0ad", 2.5);
    shape("M-29 -29 Q-30 -48 -15 -57 Q0 -66 17 -56 Q29 -48 29 -35 L25 -29Z", gradient(-59,-26,"#ffd67f","#d28c37"), ink, 3.1);
    shape("M-18 -36 Q-20 -51 -7 -56 M8 -57 Q18 -51 20 -40", null, "#ebae58", 2.6);
    shape("M-29 -36 Q-7 -40 26 -40 L29 -32 Q5 -28 -25 -27Z", "#755440", ink, 1.9);
    shape("M-45 -26 Q-36 -30 -21 -32 Q0 -33 28 -39 Q36 -40 34 -34 Q32 -28 16 -25 Q-5 -21 -28 -19 Q-40 -17 -46 -20 Q-49 -23 -45 -26Z", gradient(-39,-19,"#ffdb83","#d79945"), ink, 2.9);
    shape("M-42 -23 Q-31 -26 -18 -26", null, "#fff0b6", 2);
    shape("M-26 -47 L-14 -48 L-12 -34 L-25 -31Z", "#526365", ink, 2);
    oval(-26,-39,6.1,8.1,"#d0b477",ink,2);
    oval(-27,-40,3.4,5.1,"#fff0b4");
  }

  function drawPortrait(ctx) {
    ctx.save();
    ctx.translate(7, 22);
    ctx.rotate(-.12);
    drawMinerHead(ctx);
    ctx.restore();
  }

  function drawRig(ctx, angle, spoolRotation, effort = 0, seconds = 0) {
    ctx.save();
    ctx.translate(pivot.x, pivot.y);
    const { shape, oval, gradient } = painter(ctx);
    const denim = gradient(-82, -8, "#557f86", "#304f5b");
    const leather = gradient(-16, 3, "#ae704a", "#674234");
    const shirt = gradient(-98, -48, "#f6dba4", "#d39b67");
    const glove = gradient(-11, 11, "#ffc876", "#c88140");
    const stroke = Math.sin(spoolRotation);
    const rock = effort * (2.5 + stroke * 2);
    const breath = Math.sin(seconds * 2.1) * 1.1;
    const handX = 44 + Math.cos(spoolRotation) * 11;
    const handY = -43 + stroke * 15;
    oval(41, 2, 101, 5, "#6c49384a");
    // Wide planted boots. The near knee rises in front of the belted waist.
    shape("M77 -56 Q96 -61 104 -42 L118 -18 L108 -8 L94 -13 L79 -32 L62 -34Z", "#395760", ink, 3);
    shape("M105 -21 L117 -23 L123 -12 Q126 -8 134 -7 Q141 -5 138 1 Q132 5 110 3 L100 1 L101 -9Z", leather, ink, 3);
    shape("M102 -1 Q124 3 138 -1", null, "#513b32", 2.4);
    shape("M71 -60 Q90 -62 100 -51 Q104 -39 93 -32 Q87 -29 74 -31 L59 -34 Q54 -25 55 -14 L39 -11 Q32 -25 38 -42 Q41 -50 56 -51Z", denim, ink, 3.1);
    shape("M42 -38 Q45 -46 57 -45 M66 -36 Q78 -32 87 -37", null, "#86a5a1", 2);
    shape("M37 -20 L56 -19 L57 -7 L60 -3 L58 3 L21 4 Q14 3 17 -3 Q20 -8 31 -8Z", leather, ink, 3);
    shape("M18 0 Q34 2 57 -1", null, "#dfab7c", 2);
    ctx.save();
    ctx.translate(rock, breath);
    // The far sleeve and glove brace the upper bearing while the near arm winds.
    shape("M62 -91 Q46 -95 41 -82 L32 -67 L10 -62 L11 -52 Q37 -50 49 -60 L68 -76Z", "#c99767", ink, 2.8);
    shape("M17 -64 Q6 -72 -1 -65 Q-6 -58 2 -54 L16 -53 L21 -59Z", "#cc9156", ink, 2.6);
    shape("M59 -100 Q77 -107 92 -95 Q101 -89 101 -77 Q103 -66 111 -55 Q101 -44 85 -44 L64 -49 Q56 -60 54 -76 Q51 -92 59 -100Z", shirt, ink, 3.1);
    shape("M59 -99 L67 -99 Q65 -82 73 -74 L85 -75 L92 -93 L99 -87 L94 -70 Q95 -61 108 -55 Q96 -46 86 -46 L64 -50 Q57 -59 55 -75 L60 -78Z", denim, ink, 2.6);
    shape("M61 -69 L78 -66 L78 -60 Q73 -54 65 -59Z", "#517a80", "#304e57", 1.6);
    oval(68,-77,2.4,2.4,"#f0c47a");
    shape("M60 -53 Q84 -44 105 -56 L107 -51 Q88 -40 64 -46Z", "#634637", ink, 1.7);
    // Low lamp helmet, hooked nose and a single sculpted silver beard mass.
    ctx.save();
    ctx.translate(66, -103);
    ctx.rotate(-.12 + angle * .045 + effort * .045);
    drawMinerHead(ctx);
    ctx.restore();
    ctx.restore();

    // Rope drum seen in three-quarter view, with a crank on its near flange.
    shape("M-52 -1 L-43 -9 L48 -9 L54 -1 L49 5 H-49Z", gradient(-9, 5, "#c69056", "#9b6338"), ink, 2.6);
    shape("M-42 -1 L45 -1", null, "#e3ae6e", 1.85);
    shape("M-40 -6 L-28 -48 L-15 -48 L-24 -6Z M24 -5 L11 -47 L25 -49 L40 -5Z", gradient(-47, -6, "#839b94", "#556f70"), ink, 2.8);
    shape("M-34 -8 L-23 -45 M20 -43 L31 -9", null, "#b1bbb0", 2);
    shape("M-36 -45 Q-32 -58 -25 -59 L17 -62 L26 -24 L-24 -21 Q-32 -23 -36 -33Z", "#b67a43", ink, 3);
    oval(-25, -40, 12, 20, gradient(-61, -20, "#dfaa64", "#9d653b"), ink, 2.6);
    shape("M-25 -55 L19 -57 L20 -28 L-23 -25 Q-34 -32 -29 -46 Q-28 -51 -25 -55Z", gradient(-57, -24, "#73513a", "#46342c"), ink, 2);
    shape("M-21 -53 Q-28 -40 -21 -28 M-14 -54 Q-20 -41 -14 -29 M-7 -54 Q-13 -42 -7 -29 M0 -55 Q-6 -42 0 -30 M7 -56 Q1 -42 7 -30 M14 -56 Q8 -42 14 -31", null, "#ad8960", 1.8);
    oval(19, -43, 11, 21, gradient(-65, -22, "#e8ae69", "#9d6338"), ink, 2.8);
    oval(20, -43, 7, 16, "#ad7443", "#885431", 1.8);
    shape("M21 -49 L19 -37", null, "#e0a063", 1.7);
    shape("M-2 -26 Q-2 -14 0 -7 L0 1", null, "#54352b", 4.2);
    shape("M-2 -25 Q-3 -13 -1 -6 L-1 1", null, "#ddb27a", 1.25);
    shape("M-9 -7 L8 -7 L8 0 L-9 0Z", "#87998b", ink, 2);

    // Bend the elbow using two fixed-length links so the glove stays on the pin.
    shape(`M21 -43 L32 -43 L${handX} ${handY}`, null, ink, 7);
    shape(`M21 -44 L32 -44 L${handX} ${handY - 1}`, null, "#bcbaa2", 3.2);
    oval(21,-43,3.2,3.2,"#e3ca8e",ink,1.3);
    const sx = 85 + rock, sy = -85 + breath;
    const dx = handX - sx, dy = handY - sy;
    const span = Math.hypot(dx, dy);
    const bend = Math.sqrt(Math.max(0, 39 * 39 - span * span / 4));
    const ex = (sx + handX) / 2 + dy * bend / span;
    const ey = (sy + handY) / 2 - dx * bend / span;
    // Place the sleeve opening on the forearm itself. Its rim, skin and cuff
    // share one cross-section, even at the extremes of the winding stroke.
    const foreLength = Math.hypot(handX - ex, handY - ey);
    const ux = (handX - ex) / foreLength, uy = (handY - ey) / foreLength;
    const nx = -uy, ny = ux;
    const point = (x, y) => x + " " + y;
    const fore = (along, across) => point(ex + ux * along + nx * across, ey + uy * along + ny * across);
    shape(`M${fore(0,8)} Q${fore(16,10)} ${fore(foreLength,5)} L${fore(foreLength,-5)} Q${fore(18,-8)} ${fore(0,-8)}Z`,
      gradient(ey-8,ey+9,"#f4c491","#d69769"), ink, 2.4);
    const upperLength = Math.hypot(ex - sx, ey - sy);
    const ax = -(ey - sy) / upperLength, ay = (ex - sx) / upperLength;
    const upper = (x,y,w) => point(x + ax*w, y + ay*w);
    shape(`M${upper(sx,sy,10)} Q${point(sx-13,sy-7)} ${point(sx-3,sy-12)} Q${point(sx+6,sy-15)} ${upper(sx,sy,-11)} L${upper(ex,ey,-9)} Q${fore(-4,-11)} ${fore(9,-9)} L${fore(9,9)} Q${fore(1,10)} ${upper(ex,ey,8)}Z`, shirt, ink, 2.6);
    shape(`M${fore(4,-9)} Q${fore(7,-11)} ${fore(12,-8)} L${fore(12,8)} Q${fore(8,11)} ${fore(4,9)}Z`,"#f5d8a5",ink,1.7);
    shape(`M${upper(ex-2,ey-5,-5)} Q${point(ex-1,ey-8)} ${point(ex-4,ey-10)}`,null,"#be8b60",1.6);
    ctx.translate(handX,handY);
    ctx.rotate(.14 + stroke * .13);
    shape("M-8 -4 Q-12 -9 -5 -11 Q1 -12 5 -8 L12 -8 L13 4 L7 7 Q4 13 -4 10 Q-10 9 -10 4 Q-14 0 -8 -4Z", glove, ink, 2.6);
    shape("M-7 -4 Q-2 -5 2 -2 M-7 2 Q-3 2 0 4", null, "#a5693c", 1.6);
    ctx.restore();
  }

  function drawHook(ctx, angle, extension, close, magic = false) {
    ctx.save();
    ctx.translate(pivot.x, pivot.y);
    ctx.rotate(angle);
    const { shape, oval, gradient } = painter(ctx);
    shape(`M0 -2 V${extension}`, null, "#54352b", 4.9);
    shape(`M-1 -1 V${extension}`, null, "#e5ba83", 1.65);
    ctx.translate(0, extension);

    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.scale(direction, 1);
      ctx.rotate(close * .27);
      shape("M2 7 C13 6 21 11 23 21 Q25 35 9 39 Q19 31 16 23 Q14 17 3 16Z", gradient(8, 39, magic ? "#e7b5ff" : "#ccd2bd", magic ? "#7940a7" : "#778b89"), magic ? "#483053" : "#373a34", 2.5);
      shape("M8 11 Q21 14 20 24", null, magic ? "#f9ddff" : "#ededcf", 1.4);
      ctx.restore();
    }

    shape("M-5 -8 H5 L7 3 L12 10 L8 18 H-8 L-12 10 L-7 3Z", gradient(-8, 18, magic ? "#d8a1fa" : "#f1cb6e", magic ? "#8148a5" : "#b47e43"), ink, 2.5);
    oval(0, 10, 3.5, 3.5, "#6d6e5e", ink, 1.3);
    shape("M-5 -2 H5", null, "#fff1b3", 1.4);
    ctx.restore();
  }

  return { pivot, drawLandscape, drawClouds, drawCacti, drawRig, drawHook, drawPortrait };
})();

// The standalone preview and the Phaser client share these drawing functions.
globalThis.DuelMinerArt = MineArt;
