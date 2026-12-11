const diamond = { value: 260, weight: .48, radius: 13, spawnWeight: 2 } as const;
const weightFactor = .46;

function mineralSize(size: number, returnRatio: number) {
  // HookController uses the same weight curve for natural minerals, cargo and buffs.
  return {
    radius: diamond.radius * size,
    weight: ((1 + diamond.weight * weightFactor) / returnRatio - 1) / weightFactor,
  } as const;
}

const gold = { ...diamond, value: 100, spawnWeight: 6 } as const;
const rock = { value: 15, ...mineralSize(1, 2 / 3), spawnWeight: 3 } as const;
const emerald = { ...diamond, value: 220, weight: .6, spawnWeight: 1.3 } as const;
const ruby = { ...diamond, value: 235, weight: .65, spawnWeight: 1.3 } as const;
const productSlots = [
  [-52, 162], [144, 222], [-211, 253], [-45, 270], [250, 310],
  [-244, 349], [105, 354], [-79, 397], [220, 411],
] as const;

/** Playtest values. All distances are world units and timings are in seconds. */
export const PROTOTYPE_ONLY = {
  lottery: { itemsPerPlayer: 14 },
  turn: { deploymentSeconds: 180, miningSeconds: 90 },
  transitions: { setup: .3, guess: 30, turnResult: 30, roleSwitch: 20, roundResult: 30, overtime: 30 },
  testing: { skipPhases: true },
  network: { reconnectSeconds: 20, idleRoomSeconds: 300, updateHz: 30 },
  effects: {
    step: .02, strength: { multiplier: 1.75 },
    lucky: { normalChance: .32, cloverChance: .60, reward: 220, radius: 19, weight: 4, bags: 1 },
    radar: { speed: 350, range: 680 }, sonic: { range: 158, push: 215, waveSeconds: .62, interval: .9 },
    tnt: { radius: 105 }, landmine: { radius: 36 }, spring: { fallSpeed: 250 },
    animal: {
      pig: { radius: 17, weight: .6, value: 5, speed: 72 },
      bat: { radius: 14, weight: .42, value: 5, sweepSeconds: 16, bobRadius: 24 },
    },
    smoke: { radius: 153, seconds: 18 }, magnet: { radius: 176, seconds: 9, force: 7.4, pullSpeed: 245 },
    dirt: { radius: 109, seconds: 12, flightSeconds: .44 }, flashSeconds: 1.7, flashAfterimageSeconds: 4.4,
    lightningVisualSeconds: 1.35, curseVisualSeconds: 2.65, strengthSurgeSeconds: .8,
    blastSeconds: .78, dynamiteVisualRadius: 62, transformationSeconds: .86,
  },
  shop: {
    miningSeconds: 300, obstacleSeconds: 300, products: productSlots.length, productSlots, offers: 6, refreshes: 3,
    productRadius: 18, productWeight: .85, originOffset: 176, simulationStep: .01,
  },
  map: {
    width: 1800,
    height: 540,
    surfaceY: 92,
    itemCount: 32,
    hazards: ["tnt_barrel", "loaded_spring", "pig", "bat"],
    edgePadding: 20,
    minItemDepth: 100,
    spacing: 9,
    attemptsPerItem: 80,
    largeOreChance: .20,
  },
  hook: {
    restLength: 43,
    maxLength: 610,
    radius: 8,
    swingArc: 1.02,
    swingSpeed: 1.65,
    extensionSpeed: 335,
    returnSpeed: 263,
    travel: 235,
    weightFactor,
    gripSeconds: .14,
    pull: { maxBoost: .5, tapsToMax: 5, decayPerSecond: 4 },
  },
  items: { gold, rock, diamond, emerald, ruby },
  mineralSizes: {
    gold: [gold, { ...gold, ...mineralSize(1.75, 2 / 3), value: 180 },
      { ...gold, ...mineralSize(2.5, 1 / 4), value: 320 }, { ...gold, ...mineralSize(3.1, 1 / 6), value: 480 }],
    rock: [rock, { ...rock, ...mineralSize(1.75, 1 / 3), value: 25 }, { ...rock, ...mineralSize(2.5, 1 / 5), value: 40 }],
    diamond: [diamond],
    emerald: [emerald],
    ruby: [ruby],
  },
} as const;

export const EFFECT_RULES = {
  stoneBookIncrease: 2, diamondBookIncrease: .5, watchSeconds: 10,
  radarRevealSeconds: 6, sonicShots: 5, chainCapacity: 2, curseSeconds: 8,
  lightningSeconds: 3, dirtSpeed: .3,
} as const;
