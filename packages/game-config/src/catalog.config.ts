import { PROTOTYPE_ONLY } from "./mining.config.js";

type ItemClass = "mining" | "fixed" | "instant";

interface ItemEntry {
  readonly name: string;
  readonly category: ItemClass;
  readonly price: number;
  readonly passive?: boolean;
  readonly placement?: { radius: number; weight: number; value: number };
  readonly mode?: "next_turn" | "target";
}

/** P2 prices, drop weights (equal entry weights) and placement sizes are test values. */
const { radius, weight, value } = PROTOTYPE_ONLY.mineralSizes.rock[1];

export const PROTOTYPE_ONLY_CATALOG: Readonly<Record<string, ItemEntry>> = {
  dynamite: { name: "炸药", category: "mining", price: 55 },
  strength_potion: { name: "力量药水", category: "mining", price: 75 },
  lucky_clover: { name: "幸运草", category: "mining", price: 65 },
  stone_collection_book: { name: "石头收藏书", category: "mining", price: 95, passive: true },
  diamond_collection_book: { name: "钻石收藏书", category: "mining", price: 130, passive: true },
  pocket_watch: { name: "怀表", category: "mining", price: 105, mode: "next_turn" },
  lightning_rod: { name: "避雷针", category: "mining", price: 75, mode: "next_turn" },
  scanner_radar: { name: "探测雷达", category: "mining", price: 85 },
  sonic_emitter: { name: "声波发射器", category: "mining", price: 95 },
  chain_hook: { name: "连携钩", category: "mining", price: 115 },
  transmutation_hook: { name: "魔法钩子", category: "mining", price: 95 },
  rock: { name: "石头", category: "fixed", price: 25, placement: { radius, weight, value } },
  bone: { name: "骨头", category: "fixed", price: 30, placement: { radius: 17, weight: 1.65, value: 5 } },
  tnt_barrel: { name: "炸药桶", category: "fixed", price: 95, placement: { radius: 27, weight: 0, value: 0 } },
  small_mine: { name: "小型地雷", category: "fixed", price: 90, placement: { radius: 13, weight: 0, value: 0 } },
  cursed_coin: { name: "诅咒金币", category: "fixed", price: 85, placement: { radius: 13, weight: .7, value: 180 } },
  empty_lucky_bag: { name: "空幸运袋", category: "fixed", price: 45, placement: { radius: 19, weight: 1.15, value: 0 } },
  gold_paint: { name: "金色颜料", category: "fixed", price: 55, mode: "target" },
  gray_paint: { name: "灰色颜料", category: "fixed", price: 55, mode: "target" },
  loaded_spring: { name: "蓄力弹簧", category: "fixed", price: 70, placement: { radius: 18, weight: 0, value: 0 } },
  pig: { name: "小猪", category: "instant", price: 55, mode: "target" },
  bat: { name: "蝙蝠", category: "instant", price: 60, mode: "target" },
  smoke_bomb: { name: "烟雾弹", category: "instant", price: 75, mode: "target" },
  flash_bomb: { name: "闪光弹", category: "instant", price: 90 },
  red_magnet: { name: "红色磁铁", category: "instant", price: 95, mode: "target" },
  blue_magnet: { name: "蓝色磁铁", category: "instant", price: 95, mode: "target" },
  lightning_potion: { name: "雷电药水", category: "instant", price: 115 },
  dirt_block: { name: "泥土块", category: "instant", price: 65, mode: "target" },
};

