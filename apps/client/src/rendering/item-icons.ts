// Objects share the mine's warm outline and a single, upper-left light.
type Pen = (path: string, fill?: string, stroke?: string | null, width?: number) => void;
type Illustration = (pen: Pen) => void;

const ink = "#49372e", paper = "#ffedbd", brass = "#e7b560", steel = "#85a4a4";
const line = (p: Pen, path: string, color = ink, width = 1.5) => p(path, undefined, color, width);
const plane = (p: Pen, path: string, color: string) => p(path, color, null);
function phial(p: Pen, storm: boolean) {
  p(storm ? "M17 9H24V17L31 28Q34 35 27 36H14Q6 35 10 28L17 17Z" : "M15 9H23V16Q35 21 33 29Q32 36 20 36Q7 36 7 28Q7 21 15 16Z", "#d0e0cb");
  plane(p, storm ? "M14 24Q19 26 25 22L30 30Q31 34 25 34H16Q10 34 12 29Z" : "M10 25Q16 22 22 25Q26 27 31 24Q34 34 20 34Q9 34 10 25Z", storm ? "#9874a9" : "#d67a42");
  p(storm ? "M16 5H25L24 11H17Z" : "M14 5L24 4L23 11H15Z", "#bd8756");
  line(p, "M13 21L15 19", "#fff4da", 2.5);
  if (storm) plane(p,"M23 19L16 28H20L18 33L26 24H22Z",paper);
  else line(p,"M16 29Q20 32 24 29",paper,2);
}
function fieldBook(p: Pen, jewel: boolean) {
  p("M7 11L25 5Q27 4 29 7L34 27L15 35Q12 36 10 32Z", "#ccaa7b");
  p("M6 9L25 3Q27 3 28 6L32 25L13 32Q10 34 9 30Z", jewel ? "#497d87" : "#a76e4f");
  line(p,"M10 10L15 29",jewel ? "#8db4ad" : "#dcac77",2);
  line(p,"M15 33L32 27","#f8ddb2",1.5);
  p(jewel ? "M15 15L18 11L23 10L26 13L21 22Z" : "M15 21L16 16L22 13L26 17L25 20L19 23Z",jewel ? "#a5e0d8" : "#bfbcaa",ink,1.2);
}
function paintTin(p: Pen, gold: boolean) {
  p("M7 15Q5 2 21 3Q32 3 32 17",undefined,"#786958",2);
  p("M8 14Q20 8 32 14L30 31Q21 37 10 32Z","#aeb5a3");
  plane(p,"M24 15L31 14L29 31Q26 33 23 33Z","#788b84");
  p("M8 14Q20 8 32 14Q32 18 28 18L27 24Q25 27 24 23L24 18L18 19L17 22Q15 24 14 20L14 18Q8 18 8 14Z", gold ? "#f0bc52" : "#728994");
  line(p,"M12 29Q16 32 21 32","#e6dec4");
}
function magnet(p: Pen, blue: boolean) {
  p("M6 9L13 6L18 20Q20 26 25 24Q30 21 27 16L22 6L29 3L35 17Q39 29 28 34Q17 39 12 27Z", blue ? "#5b87ad" : "#ce5948");
  p("M6 9L13 6L16 13L9 16ZM22 6L29 3L32 10L25 13Z","#d6dbca",ink,1.4);
  line(p,"M14 21Q17 31 24 31",blue ? "#a5c2ca" : "#ef9d77",2);
}

function pigFrame(p: Pen, frame: number): void {
  const step = [-2, 0, 2][frame];
  p(`M11 27L${10 + step} 34Q14 37 ${15 + step} 34L17 28Z M24 28L${25 - step} 35Q29 37 30 33L30 27Z`, "#9c5e3b");
  p("M8 21Q3 19 4 15Q6 12 8 16M11 26Q6 21 10 15Q15 10 23 14Q25 8 31 9L32 16Q39 18 38 26Q36 33 28 33Q23 34 20 30Q13 32 11 26Z", "#b67449");
  p("M26 14Q27 10 30 11L30 15Z", "#e79d8d", null);
  p("M33 21Q37 19 39 23Q40 27 35 28Q31 28 31 24Z", "#e5a182", ink, 1.35);
  line(p, "M27 19L27 20M35 23L35 24", "#422c23", 1.7);
}

function batFrame(p: Pen, frame: number): void {
  const rise = [8, 15, 24][frame];
  p(`M17 19L16 10L21 15L25 10L25 19Q31 ${rise} 38 ${rise}L36 ${rise + 11}Q31 ${rise + 7} 28 28Q24 26 21 34L17 29Q13 ${rise + 10} 7 ${rise + 14}Q6 ${rise + 9} 2 ${rise + 11}L3 ${rise}Q10 ${rise} 17 19Z`, "#856f96");
  line(p, "M18 21H18.2M22 21H22.2", paper, 1.7);
}

function skull(p: Pen, ghost: boolean): void {
  p("M6 16Q6 5 20 5Q35 5 35 17Q35 24 28 27L27 35H13L12 27Q6 24 6 16Z", ghost ? "#a76bdb" : "#e9d4ab", ghost ? "#673d99" : ink);
  p("M10 17Q14 12 19 17L17 23L11 22ZM22 17Q27 12 31 17L30 22L24 23ZM20 22L23 27H17Z", ghost ? "#4d326a" : ink, null);
  line(p, "M17 31V35M23 31V35M11 12Q14 8 21 8", ghost ? "#cfb1f6" : "#9a7b59", 1.4);
}
const drawings: Record<string, Illustration> = {
  dynamite(p) {
    line(p,"M23 11Q22 5 29 6Q33 6 32 3","#785b39",2);
    p("M9 13L15 9L30 28L24 33Z","#b84837");
    p("M15 10L21 6L35 25L29 30Z","#dd6745");
    p("M5 17L11 12L26 31L19 36Z","#cf573b");
    p("M11 23L25 13L29 18L15 28Z","#dfb573",ink,1.4);
  },
  strength_potion:p=>phial(p,false), lightning_potion:p=>phial(p,true),
  lucky_clover(p) {
    line(p,"M20 20Q20 30 12 36","#677947",3);
    p("M19 19C10 20 5 17 6 12Q7 7 12 10Q10 4 16 4Q22 4 21 16C23 7 28 4 32 7Q35 10 31 14Q37 13 36 18Q35 24 24 22Q33 24 32 30Q31 35 26 32Q24 37 20 33Q17 30 20 24Q14 32 9 29Q5 26 9 23Q5 21 9 18Z","#7ca45a");
    line(p,"M12 14L20 21L28 14M21 23L25 28","#b9c979",1.6);
  },
  stone_collection_book:p=>fieldBook(p,false),diamond_collection_book:p=>fieldBook(p,true),
  pocket_watch(p) {
    p("M17 8C12 2 23 0 24 5Q25 9 21 11Z",undefined,ink,2.2);
    p("M20 9C36 8 40 31 23 35C6 39 0 17 14 11Z",brass);
    p("M18 13C31 9 37 29 23 32C11 36 5 18 18 13Z",paper,ink,1.3);
    line(p,"M20 15V22L26 25",ink,2.3);
  },
  lightning_rod(p) {
    p("M8 32L23 28L33 32L19 36Z","#959a88");
    p("M17 31L21 9L25 9L21 32Z",steel);
    p("M20 4L14 18L20 16L16 24L29 10L23 12L26 4Z",brass);
  },
  scanner_radar(p) {
    p("M8 12L15 6Q23 2 30 10Q35 16 32 24L33 29L22 35L12 30Q5 27 5 20Z","#8b9a87");
    p("M17 10C30 4 35 22 23 27C10 32 4 16 17 10Z","#4f786b");
    line(p,"M12 18Q13 12 19 12M20 19L26 13","#d8df91",1.8);
    p("M19 29L27 26L29 30L21 33Z",brass,ink,1.2);
  },
  sonic_emitter(p) {
    p("M12 23L17 21L20 32L16 35Q14 35 13 32Z","#996948");
    p("M6 17L14 16L26 7L30 28L15 24L8 25Z",steel);
    p("M26 7Q31 5 33 17Q36 30 30 29Q26 24 25 16Q24 9 26 7Z","#516c70");
    line(p,"M35 12Q39 17 37 22",brass,2);
  },
  chain_hook(p) {
    p("M11 3L16 5L12 15Q10 21 15 23Q20 23 21 15L25 18Q24 29 15 29Q5 28 6 19Z", "#d5ac65");
    p("M25 9L30 11L24 23Q21 29 25 31Q31 33 33 23L37 26Q35 39 25 37Q16 35 18 27Z", steel);
    p("M20 20L21 15L25 18L23 24L20 27L17 28L18 24Z", "#d5ac65");
    line(p, "M23 29Q24 34 29 33M8 22Q10 26 13 26", "#fff1c7", 1.15);
  },
  transmutation_hook(p) {
    p("M18 10L25 12L21 23Q18 32 25 31Q31 29 29 22Q37 26 32 33Q26 40 17 35Q11 31 14 23Z","#997da6");
    p("M11 3L13 8L17 10L13 12L10 17L9 12L4 10L9 8Z",brass,ink,1.1);
    line(p,"M17 25Q15 31 21 33","#debbd2");
  },
  rock(p) {
    p("M4 26L8 15L16 8Q20 6 25 7L33 13L36 25L30 32L16 35L7 32Z","#a9afa2");
    plane(p,"M8 29L19 25L27 17L33 14L35 25L29 31L16 34Z","#81918a");
    line(p,"M10 19L16 13L23 11","#d6d6bb",2);
  },
  bone(p) {
    p("M8 23Q3 23 4 18Q5 14 9 15Q8 10 13 10Q18 10 17 16L25 21Q28 17 32 20Q35 22 32 25Q38 26 35 30Q32 34 28 30Q25 34 22 30Q20 28 21 25L13 20Q12 24 8 23Z","#efdab1");
    line(p,"M16 17L23 22","#fff2ce",2);
  },
  skull: p => skull(p, false),
  curse_skull: p => skull(p, true),
  tnt_barrel(p) {
    p("M10 9Q20 5 29 9Q35 20 30 32Q20 38 10 32Q5 20 10 9Z","#ba6146");
    p("M9 10Q20 5 30 10Q28 16 9 14Z","#b68c63");
    p("M8 26Q18 31 32 26L31 31Q19 36 9 31Z","#88948a");
    p("M14 20Q14 16 20 16Q27 16 26 21L23 23V26H18V23Q14 23 14 20Z",paper,null);
    line(p,"M17 20H18M22 20H23",ink,2);
  },
  small_mine(p) {
    p("M4 26L9 20Q21 13 31 20L37 27L34 31Q18 36 4 30Z","#84917a");
    p("M13 15Q20 10 28 15V21Q20 25 13 20Z","#bd6950");
    line(p,"M8 26Q18 30 31 26","#c3c6a4",1.8);
  },
  cursed_coin(p) {
    p("M18 6C36 2 42 31 22 35C5 40 -1 12 18 6Z",brass);
    p("M17 9C30 5 36 29 21 32C9 35 3 14 17 9Z","#f0ca78",ink,1.2);
    p("M13 19Q11 13 18 12Q26 11 27 18Q28 22 23 24L23 28L17 28L16 24Q13 24 13 19Z","#ac8052",null);
    line(p,"M15 18L18 19M22 18L24 16","#654b37",2);
  },
  empty_lucky_bag(p) {
    p("M11 5L18 8L25 4L29 7L24 15Q29 19 33 25Q38 36 21 36Q4 37 6 28Q7 22 15 15Z","#d3a16a");
    plane(p,"M24 17Q36 27 31 32Q26 36 15 34Q28 32 26 25Z","#b78054");
    line(p,"M14 15Q19 17 25 14","#70523a",2.4);
    line(p,"M16 23Q17 19 22 20Q28 22 22 26Q20 27 20 29M20 32H20.1",paper,2.3);
  },
  gold_paint:p=>paintTin(p,true),gray_paint:p=>paintTin(p,false),
  loaded_spring(p) {
    p("M7 28L25 25L34 29L32 34L13 37L7 33Z","#9f7956");
    line(p,"M14 29C36 26 32 20 20 22C5 24 9 29 24 24C38 19 29 15 18 17C5 20 11 23 23 18Q36 13 22 11",ink,4.5);
    line(p,"M14 29C36 26 32 20 20 22C5 24 9 29 24 24C38 19 29 15 18 17C5 20 11 23 23 18Q36 13 22 11",steel,2.5);
    p("M6 8L25 5L33 8L32 12L13 15L7 12Z","#c59564");
  },
  pig: p => pigFrame(p, 1),
  bat: p => batFrame(p, 1),
  smoke_bomb(p) {
    p("M19 14Q17 10 20 8Q19 4 24 5Q26 1 31 4Q36 7 32 10Q27 9 25 12L23 15Z","#b7b5a2",ink,1.25);
    p("M14 14L23 12L25 17Q36 23 30 32Q25 39 15 35Q5 32 8 24Q9 19 15 17Z","#647574");
    line(p,"M12 26Q12 22 16 21","#afbeac",2);
  },
  flash_bomb(p) {
    p("M15 10L25 9L26 16Q34 20 31 29Q29 36 20 36Q9 36 8 27Q7 20 15 16Z","#ddc795");
    p("M14 7L25 6L26 12L14 13Z","#a58655");
    p("M20 17L22 22L28 23L23 26L24 31L19 28L15 31L16 25L12 22L18 22Z","#c68c3d",null);
  },
  red_magnet:p=>magnet(p,false),blue_magnet:p=>magnet(p,true),
  dirt_block(p) {
    p("M4 18L9 11L20 8L31 11L36 20L32 29L23 34L9 31Z","#b07b52");
    plane(p,"M6 18L11 12L20 9L30 12L25 18L15 16L11 20Z","#d2a16d");
    plane(p,"M22 23L31 18L34 20L31 28L23 32Z","#946646");
    line(p,"M10 24L13 25M18 20L20 19","#845e43");
  },
  crown(p) {
    p("M5 13L13 20L20 7L27 20L35 13L32 30Q20 34 8 30Z","#f6bb42");
    plane(p,"M20 10L24 23L31 20L29 27H20Z","#dc9034");
    p("M8 28Q20 31 32 28L31 33Q20 37 9 33Z","#c68638");
    p("M20 20L23 24L20 28L17 24Z","#ce573b",ink,1.15);
    line(p,"M9 17L13 23L18 13",paper,1.6);
  },
  hand_rock(p) {
    p("M11 35L9 23Q6 20 9 15L12 12Q12 7 17 8Q20 4 24 8Q29 5 31 11Q36 11 36 18L33 29L27 35Z", "#efb77d", ink, 2);
    line(p,"M12 13L16 20M20 9L22 17M28 10L29 17M10 23Q11 18 17 19L23 24L20 28L14 26", "#9a5c43", 1.7);
  },
  hand_paper(p) {
    p("M15 36L12 29L5 22Q2 18 5 16Q8 15 13 21L12 8Q12 4 15 4Q18 4 18 7L19 17L20 5Q21 1 24 3Q26 4 25 8L25 17L28 7Q29 4 32 6L32 9L30 20L34 13Q37 11 37 15L34 26Q33 31 28 36Z", "#efb77d", ink, 2);
    line(p,"M14 22Q20 20 24 27M26 20L28 23", "#9a5c43", 1.7);
  },
  hand_scissors(p) {
    p("M13 36L10 27Q7 22 11 19L15 18L11 7Q9 1 14 2Q16 2 17 6L22 17L25 6Q27 1 30 3Q32 4 30 10L28 18Q35 17 35 24L32 30L27 36Z", "#efb77d", ink, 2);
    line(p,"M15 19L20 23M28 19Q23 20 22 25L26 27L31 25M12 27Q15 25 20 29", "#9a5c43", 1.7);
  },
};

const icons = new Map<string, HTMLCanvasElement>();
const iconUrls = new Map<string, string>();
export function paintItem(ctx: CanvasRenderingContext2D, id: string, size = 40): void {
  ctx.lineCap = ctx.lineJoin = "round";
  const matrix = new DOMMatrix().scale(size / 40);
  const pen: Pen = (d, fill, stroke = ink, width = 1.75) => {
    const path = new Path2D();
    path.addPath(new Path2D(d), matrix);
    if (fill) { ctx.fillStyle = fill; ctx.fill(path); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(path); }
  };
  const animal = /^(pig|bat)-([0-2])$/.exec(id);
  if (animal) (animal[1] === "pig" ? pigFrame : batFrame)(pen, Number(animal[2]));
  else (drawings[id] ?? drawings.dirt_block)(pen);
}

function drawIcon(id: string, pixels: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = pixels;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Unable to draw item");
  ctx.scale(pixels / 40, pixels / 40);
  paintItem(ctx, id);
  return canvas;
}

export function itemIconCanvas(id: string): HTMLCanvasElement {
  let canvas = icons.get(id);
  if (!canvas) {
    canvas = drawIcon(id, 80);
    icons.set(id, canvas);
  }
  return canvas;
}

export function itemIcon(id: string, className = ""): HTMLImageElement {
  let url = iconUrls.get(id);
  if (!url) {
    url = drawIcon(id, 240).toDataURL();
    iconUrls.set(id, url);
  }
  const image = document.createElement("img");
  image.src = url;
  image.alt = "";
  image.className = className;
  image.draggable = false;
  return image;
}
