import { describe, expect, it } from "vitest";
import { PROTOTYPE_ONLY } from "@duel-miner/game-config";
import type { PlayerId } from "@duel-miner/protocol";
import { Wallet } from "../src/economy.js";
import { HookController } from "../src/hook.js";
import { MiningShop } from "../src/mining-shop.js";
import { randomFrom, type MineObject } from "../src/mining-world.js";

const { map, hook, shop: config } = PROTOTYPE_ONLY;

function fixture(price = 55, weight = config.productWeight as number) {
  const shop = new MiningShop(() => .5, "p1");
  const product: MineObject = {
    id: 0, itemId: "dynamite", kind: "product", x: map.width / 2, y: 380,
    value: price, weight, radius: 18, carried: false,
  };
  shop.products.splice(0, shop.products.length, product);
  const wallets = { p1: new Wallet(), p2: new Wallet() };
  wallets.p1.cash = 200;
  wallets.p2.cash = 200;
  return { shop, product, wallets };
}

function aim(shop: MiningShop, id: PlayerId, x: number, y: number): void {
  const target = shop.hooks[id];
  const origin = target.getSnapshot();
  const angle = -Math.atan2(x - origin.x, y - origin.y);
  const phase = Math.asin(angle / hook.swingArc);
  target.advance([], (phase < 0 ? 2 * Math.PI + phase : phase) / hook.swingSpeed);
  expect(target.launch()).toBe(true);
}

describe("shared mining shop", () => {
  it("scatters the complete stock where both players can reach it", () => {
    for (let seed = 0; seed < 16; seed++) {
      const shop = new MiningShop(randomFrom(seed), "p1");
      expect(shop.products).toHaveLength(config.products);
      for (const { x, y } of shop.products) for (const controller of Object.values(shop.hooks)) {
        const anchor = controller.getSnapshot();
        expect(Math.abs(Math.atan2(x - anchor.x, y - anchor.y))).toBeLessThanOrEqual(hook.swingArc);
        expect(Math.hypot(x - anchor.x, y - anchor.y)).toBeLessThanOrEqual(hook.maxLength);
      }
    }
  });

  it("awards simultaneous contact only once and charges only on delivery", () => {
    const { shop, product, wallets } = fixture();
    aim(shop, "p1", product.x, product.y);
    aim(shop, "p2", product.x, product.y);
    const contact = shop.hooks.p1.contactDelay(shop.products, 2);
    expect(contact).toBeLessThan(2);
    shop.advance(contact + .02, wallets);
    expect(shop.hooks.p1.getSnapshot().carrying).toBe(product.id);
    expect(shop.hooks.p2.getSnapshot().carrying).toBeNull();
    expect(wallets.p1.cash).toBe(200);
    shop.advance(3, wallets);
    expect(shop.products).toHaveLength(0);
    expect(wallets.p1.cash).toBe(145);
    expect(wallets.p2.cash).toBe(200);
    expect(wallets.p1.count("dynamite")).toBe(1);
    expect(wallets.p2.count("dynamite")).toBe(0);
  });

  it("rejects a product immediately on contact if cash is short", () => {
    const { shop, product, wallets } = fixture();
    wallets.p1.cash = 54;
    aim(shop, "p1", product.x, product.y);
    const contact = shop.hooks.p1.contactDelay(shop.products, 2);
    expect(contact).toBeLessThan(2);
    shop.advance(contact + .02, wallets);
    expect(shop.hooks.p1.getSnapshot().phase).toBe("returning");
    expect(product.carried).toBe(false);
    expect(product.x).toBe(map.width / 2);
    shop.advance(2, wallets);
    expect(wallets.p1.cash).toBe(54);
    expect(shop.products).toEqual([product]);
  });

  it("knocks a product loose at the impact site and lets it be claimed again", () => {
    const { shop, product, wallets } = fixture(55, 4);
    aim(shop, "p1", product.x, product.y);
    for (let i = 0; i < 100 && shop.hooks.p1.getSnapshot().carrying === null; i++) shop.advance(.01, wallets);
    const held = shop.hooks.p1.getSnapshot();
    expect(held.carrying).toBe(product.id);
    const rival = shop.hooks.p2.getSnapshot();
    shop.hooks.p2 = new HookController(rival.x, rival.y);
    shop.hooks.p2.begin();
    const rate = hook.returnSpeed / (1 + product.weight * hook.weightFactor);
    const meetings = Array.from({ length: 120 }, (_, i) => {
      const t = .16 + .01 * i;
      const length = held.length - Math.max(0, t - hook.gripSeconds) * rate;
      const x = held.x - Math.sin(held.angle) * length;
      const y = held.y + Math.cos(held.angle) * length;
      const travel = (Math.hypot(x - rival.x, y - rival.y) - hook.restLength) / hook.extensionSpeed;
      return { x, y, error: Math.abs(travel - t) };
    }).sort((a, b) => a.error - b.error);
    aim(shop, "p2", meetings[0].x, meetings[0].y);
    shop.advance(1.55, wallets);
    expect(product.carried).toBe(false);
    expect(shop.products).toEqual([product]);
    expect(wallets.p1.cash).toBe(200);
    const location = { x: product.x, y: product.y };
    shop.advance(6, wallets);
    expect(product).toMatchObject(location);
    shop.hooks.p1 = new HookController(held.x, held.y);
    shop.hooks.p1.begin();
    aim(shop, "p1", location.x, location.y);
    shop.advance(6, wallets);
    expect(shop.products).toHaveLength(0);
    expect(wallets.p1.cash).toBe(145);
  });
});

