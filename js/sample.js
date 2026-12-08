// SAMPLE data for the preview only. Product names are generic and every price is MADE UP:
// Demo only: not any real shop's products or prices.
// Money is in pesewas (GH₵ 2.50 = 250).

const P = (id, name, unit, packName, packSize, pricePiece, pricePack, packCost, stock, lowAt) =>
  ({ id, name, unit, packName, packSize, pricePiece, pricePack, packCost, stock, lowAt });

const PRODUCTS = [
  P("water", "Bottled water 500ml", "bottle", "pack", 15, 150, 2000, 1500, 52, 15),
  P("sachet", "Sachet water", "sachet", "bag", 30, 50, 1200, 900, 84, 30),
  P("malt", "Malt drink 330ml", "bottle", "crate", 24, 1000, null, 19000, 30, 12),
  P("soda", "Soft drink 500ml", "bottle", "pack", 12, 800, 9000, 7800, 9, 12),
  P("milk", "Evaporated milk (tin)", "tin", "carton", 48, 700, null, 28000, 61, 24),
  P("tomato", "Tomato paste 70g", "sachet", "carton", 50, 300, null, 11000, 140, 25),
  P("noodles", "Instant noodles", "packet", "carton", 40, 450, null, 14000, 22, 20),
  P("sardine", "Sardines (tin)", "tin", "carton", 50, 1200, null, 50000, 38, 15),
  P("cocoa", "Chocolate drink sachet", "sachet", "strip", 12, 200, 2200, 1900, 4, 12),
  P("soap", "Bar soap", "bar", "pack", 10, 800, 7500, 6500, 27, 10),
  P("biscuit", "Biscuits", "packet", "carton", 24, 300, null, 5600, 0, 12),
  P("sugar", "Sugar cubes (box)", "box", "carton", 20, 1500, null, 25000, 17, 8),
  P("tissue", "Toilet roll", "roll", "pack", 10, 500, 4500, 3800, 33, 10),
  P("oil", "Cooking oil 1L", "bottle", "carton", 12, 3500, null, 36000, 14, 6),
];

// Deterministic "random" so the preview looks the same every time
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function sampleData() {
  const now = Date.now(), day = 864e5, r = rng(7);
  const products = PRODUCTS.map(({ packCost, ...p }) => ({ ...p, active: true, createdAt: now - 30 * day }));
  const costs = Object.fromEntries(PRODUCTS.map((p) => [p.id, { packCost: p.packCost }]));
  const people = [{ uid: "preview-owner", name: "Owner" }, { uid: "preview-seller", name: "Ama" }];
  const sales = [], stockIns = [], adjustments = [];

  // a delivery for every product 9 days ago (so profit has a buying price to use)
  PRODUCTS.forEach((p, i) => stockIns.push({ id: `in-${p.id}`, productId: p.id, name: p.name, packs: 3, pieces: p.packSize * 3, packCost: p.packCost, by: "preview-owner", at: now - 9 * day - i * 6e4 }));

  // about 8–14 sales a day for the last 7 days, today included (up to now)
  for (let d = 6; d >= 0; d--) {
    const start = new Date(now - d * day); start.setHours(7, 0, 0, 0);
    const n = 8 + Math.floor(r() * 7);
    for (let k = 0; k < n; k++) {
      const at = start.getTime() + Math.floor(r() * 13 * 36e5);
      if (at > now) continue;
      const lines = 1 + Math.floor(r() * 3), items = [];
      for (let j = 0; j < lines; j++) {
        const p = PRODUCTS[Math.floor(r() * PRODUCTS.length)];
        if (items.some((x) => x.productId === p.id)) continue;
        const asPack = p.pricePack && r() < 0.2, qty = asPack ? 1 : 1 + Math.floor(r() * 4);
        const price = asPack ? p.pricePack : p.pricePiece;
        items.push({ productId: p.id, name: p.name, mode: asPack ? "pack" : "piece", qty, pieces: asPack ? qty * p.packSize : qty, price, total: price * qty });
      }
      const who = people[r() < 0.55 ? 1 : 0];
      sales.push({ id: `s-${d}-${k}`, items, total: items.reduce((a, x) => a + x.total, 0), by: who.uid, byName: who.name, at, voided: false });
    }
  }
  sales.sort((a, b) => a.at - b.at);
  adjustments.push({ id: "adj-1", productId: "malt", name: "Malt drink 330ml", pieces: -2, reason: "damaged", note: "2 bottles broke", by: "preview-owner", at: now - 3 * day });
  return { products, costs, sales, stockIns, adjustments };
}
