import { PROTOTYPE_ONLY, PROTOTYPE_ONLY_CATALOG } from "@duel-miner/game-config";
import type { MineObjectSnapshot, MineralKind } from "@duel-miner/protocol";

const { map, hook, items: catalog, mineralSizes, effects: { lucky, animal } } = PROTOTYPE_ONLY;
const kinds = Object.keys(catalog) as MineralKind[];
const totalWeight = kinds.reduce((sum, kind) => sum + catalog[kind].spawnWeight, 0);

export type MineObject = { -readonly [Field in keyof MineObjectSnapshot]: MineObjectSnapshot[Field] };

export function randomFrom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function generateMine(seed: number): MineObject[] {
  const random = randomFrom(seed);
  const result: MineObject[] = [];
  const itemCount = map.itemCount + map.hazards.length;
  for (let attempt = 0; attempt < map.attemptsPerItem * itemCount && result.length < itemCount; attempt++) {
    let roll = random() * totalWeight;
    const kind = kinds.find((candidate) => (roll -= catalog[candidate].spawnWeight) < 0) ?? kinds[0];
    const isBag = result.length < lucky.bags;
    const hazard = map.hazards[result.length - lucky.bags - 2];
    const isBone = !hazard && !isBag && (result.length <= lucky.bags + 1 || random() < .08);
    const variants = mineralSizes[kind];
    const sizeRoll = random();
    const large = sizeRoll < map.largeOreChance;
    const size = variants.length === 1 ? 0 : large ? variants.length - 1
      : Math.floor((sizeRoll - map.largeOreChance) / (1 - map.largeOreChance) * (variants.length - 1));
    const hazardStats = hazard === "pig" || hazard === "bat" ? animal[hazard]
      : hazard && PROTOTYPE_ONLY_CATALOG[hazard].placement;
    const { radius, weight, value } = hazardStats ?? (isBag ? { ...lucky, value: 0 } : isBone
      ? large ? { radius: 26, weight: 3.2, value: 12 } : PROTOTYPE_ONLY_CATALOG.bone.placement!
      : variants[size]);
    const maxDepth = map.height - map.surfaceY - map.edgePadding - radius;
    // Sample across four depth bands so even an unlucky seed stocks the lower mine.
    const depth = map.minItemDepth + (result.length % 4 + random()) / 4 * (maxDepth - map.minItemDepth);
    const extent = hook.travel + Math.min(
      depth * Math.tan(hook.swingArc),
      Math.sqrt(Math.max(0, hook.maxLength ** 2 - depth ** 2)),
    ) - radius;
    if (extent <= 0) continue;

    const across = Math.min(extent, map.width / 2 - map.edgePadding - radius);
    const x = map.width / 2 + (random() * 2 - 1) * across;
    const y = map.surfaceY + depth;
    const overlaps = result.some((other) =>
      Math.hypot(x - other.x, y - other.y) < radius + other.radius + map.spacing,
    );
    if (!overlaps) result.push({ id: result.length, kind: hazard ?? (isBag ? "lucky_bag" : isBone ? "bone" : kind),
      itemId: hazard ?? (isBone && (result.length === lucky.bags + 1 || (result.length > lucky.bags + 1 && random() < .42)) ? "skull" : undefined),
      x, y, radius, weight, value, carried: false });
  }
  return result;
}
