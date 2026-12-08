// Shop Stock demo · data layer (from the client app; LIVE is always off here). The screens (app.js) only talk to this file.
//
// PREVIEW (no Firebase config): sample data in this browser's localStorage; "View as" switches owner/attendant.
// LIVE: Firestore, with the rules in ../backend/firestore.rules deciding who may do what.
//   products/{id}  costs/{id} (owner only)  sales/{id}  stockIns/{id}  adjustments/{id}  users/{uid}
// Stock is always counted in single pieces. Money is always in pesewas.

import { FIREBASE_CONFIG, LIVE, USE_EMULATOR, SHOP } from "./config.js?v=demo-2026-12-08a";
import { sampleData } from "./sample.js?v=demo-2026-12-08a";

export { LIVE, SHOP };

/* ---------- helpers shared with the screens ---------- */
export const money = (p) => `${SHOP.currency} ${(Number(p || 0) / 100).toLocaleString("en-GH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** "2.50" / "2,50" / "2" → 250 pesewas; null if not a valid amount */
export function toPesewas(v) {
  const s = String(v ?? "").trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
export const toCedis = (p) => (p == null ? "" : (p / 100).toFixed(2).replace(/\.00$/, ""));
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
/** 41 pieces of a pack-of-12 → "3 packs + 5 bottles" */
export function stockText(p, pieces = p.stock) {
  if (p.packSize <= 1) return plural(pieces, p.unit);
  const packs = Math.floor(pieces / p.packSize), rest = pieces % p.packSize;
  if (!packs) return plural(rest, p.unit);
  return rest ? `${plural(packs, p.packName)} + ${plural(rest, p.unit)}` : plural(packs, p.packName);
}
/** What a sale counts as now: its correction if it has one, else the original */
export const effItems = (s) => (s.fix ? s.fix.items : s.items);
export const effTotal = (s) => (s.fix ? s.fix.total : s.total);
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
/** May this user correct this sale? Seller: own sale, today, once. Owner: any sale, once. */
export const canFix = (s, user) => !s.voided && !s.fix && (user.role === "owner" || (s.by === user.uid && sameDay(s.at, Date.now())));
export const isLow = (p) => p.stock > 0 && p.stock <= p.lowAt;
export const isOut = (p) => p.stock <= 0;

export function cleanProduct(f, isNew) {
  const name = String(f.name || "").trim();
  if (!name) throw new Error("Write the product name.");
  const unit = String(f.unit || "").trim().toLowerCase() || "piece";
  const packName = String(f.packName || "").trim().toLowerCase() || "pack";
  const packSize = Math.round(Number(f.packSize));
  if (!(packSize >= 1 && packSize <= 1000)) throw new Error("How many are in one pack? (1 if you buy them one by one)");
  const packCost = toPesewas(f.packCost);
  if (packCost == null) throw new Error("Write the buying price for one pack (e.g. 15 or 15.50).");
  const pricePiece = toPesewas(f.pricePiece);
  if (!pricePiece) throw new Error(`Write the selling price for one ${unit}.`);
  let pricePack = null;
  if (f.sellsPack) {
    pricePack = toPesewas(f.pricePack);
    if (!pricePack) throw new Error(`Write the selling price for a whole ${packName}.`);
  }
  const lowAt = Math.round(Number(f.lowAt || 0));
  if (!(lowAt >= 0 && lowAt <= 1000000)) throw new Error("The low-stock warning should be a number.");
  const out = { name: name.slice(0, 60), unit: unit.slice(0, 20), packName: packName.slice(0, 20), packSize, pricePiece, pricePack, lowAt, active: true };
  if (isNew) {
    const packs = Math.round(Number(f.startPacks || 0)), pieces = Math.round(Number(f.startPieces || 0));
    if (!(packs >= 0 && pieces >= 0)) throw new Error("Starting stock should be numbers.");
    out.stock = packs * packSize + pieces;
  }
  return { product: out, packCost };
}

/* ---------- preview store ---------- */
const KEY = "shop-demo-v1", ROLE_KEY = "shop-demo-role";
let mem = null;
const subs = new Set();
function db() {
  if (mem) return mem;
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.products)) return (mem = s); } catch {}
  return (mem = sampleData());
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch { throw new Error("This phone's storage is full."); }
  subs.forEach((cb) => cb(db().products.map((p) => ({ ...p }))));
}
export function resetPreview() { try { localStorage.removeItem(KEY); localStorage.removeItem("shop-demo-name"); } catch {} mem = null; subs.forEach((cb) => cb(db().products.map((p) => ({ ...p })))); }
const pid = (pfx) => `${pfx}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
function previewUser() {
  let role = "owner"; try { role = localStorage.getItem(ROLE_KEY) || "owner"; } catch {}
  return role === "seller" ? { preview: true, uid: "preview-seller", name: "Ama", role: "seller" } : { preview: true, uid: "preview-owner", name: "Owner", role: "owner" };
}
export function setPreviewRole(role) { try { localStorage.setItem(ROLE_KEY, role); } catch {} }

/* ---------- Firebase (only when configured) ---------- */
const V = "10.12.2";
let fbPromise;
function firebase() {
  fbPromise ??= (async () => {
    const [{ initializeApp }, fs, au] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
    ]);
    const app = initializeApp(FIREBASE_CONFIG);
    // offline cache: sales recorded with a weak signal are kept and sent when the internet is back
    const fdb = USE_EMULATOR ? fs.getFirestore(app) : fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) });
    const auth = au.getAuth(app);
    if (USE_EMULATOR) {
      fs.connectFirestoreEmulator(fdb, "127.0.0.1", 8080);
      au.connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    }
    return { fs, db: fdb, au, auth };
  })();
  fbPromise.catch(() => (fbPromise = null));
  return fbPromise;
}
const ms = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : typeof v === "number" ? v : Date.now());

/* ---------- who is signed in ---------- */
export async function onUser(cb) {
  if (!LIVE) return cb(previewUser());
  const { fs, db: fdb, au, auth } = await firebase();
  au.onAuthStateChanged(auth, async (user) => {
    if (!user) return cb(null);
    try {
      const u = await fs.getDoc(fs.doc(fdb, "users", user.uid));
      const d = u.exists() ? u.data() : null;
      cb(d && ["owner", "seller"].includes(d.role) ? { uid: user.uid, name: d.name || user.email, role: d.role } : { uid: user.uid, name: user.email, role: null });
    } catch { cb({ uid: user.uid, name: user.email, role: null, offline: true }); }
  });
}
export async function signIn(email, password) {
  const { au, auth } = await firebase();
  try { await au.signInWithEmailAndPassword(auth, email.trim(), password); }
  catch (e) {
    const bad = ["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"];
    throw new Error(bad.includes(e.code) ? "Wrong email or password." : e.code === "auth/too-many-requests" ? "Too many tries. Wait a few minutes and try again." : "Couldn't sign in. Check your internet and try again.");
  }
}
export async function signOut() { if (LIVE) { const { au, auth } = await firebase(); await au.signOut(auth); } }

/* ---------- products (live updates) ---------- */
export async function watchProducts(cb, onErr) {
  if (!LIVE) { subs.add(cb); cb(db().products.map((p) => ({ ...p }))); return () => subs.delete(cb); }
  const { fs, db: fdb } = await firebase();
  return fs.onSnapshot(fs.collection(fdb, "products"), (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data() }))), onErr);
}
export async function getCosts() {
  if (!LIVE) return { ...db().costs };
  const { fs, db: fdb } = await firebase();
  const snap = await fs.getDocs(fs.collection(fdb, "costs"));
  return Object.fromEntries(snap.docs.map((d) => [d.id, d.data()]));
}

export async function saveProduct(id, form) {
  const { product, packCost } = cleanProduct(form, !id);
  if (!LIVE) {
    const d = db();
    if (id) { const p = d.products.find((x) => x.id === id); Object.assign(p, product); }
    else { id = pid("p"); d.products.push({ id, ...product, createdAt: Date.now() }); }
    d.costs[id] = { packCost };
    save(); return id;
  }
  const { fs, db: fdb } = await firebase();
  const b = fs.writeBatch(fdb);
  if (id) b.update(fs.doc(fdb, "products", id), { ...product, updatedAt: fs.serverTimestamp() });
  else { const ref = fs.doc(fs.collection(fdb, "products")); id = ref.id; b.set(ref, { ...product, createdAt: Date.now(), updatedAt: fs.serverTimestamp() }); }
  b.set(fs.doc(fdb, "costs", id), { packCost, updatedAt: fs.serverTimestamp() });
  await b.commit(); return id;
}
export async function archiveProduct(id, active = false) {
  if (!LIVE) { db().products.find((x) => x.id === id).active = active; save(); return; }
  const { fs, db: fdb } = await firebase();
  await fs.updateDoc(fs.doc(fdb, "products", id), { active, updatedAt: fs.serverTimestamp() });
}

/* ---------- sales ---------- */
/** cart: [{ product, mode: "piece"|"pack", qty }] */
export async function recordSale(cart, user, products) {
  if (!cart.length) throw new Error("Add something to the sale first.");
  const need = {};
  const items = cart.map(({ product: p, mode, qty }) => {
    const pieces = mode === "pack" ? qty * p.packSize : qty, price = mode === "pack" ? p.pricePack : p.pricePiece;
    need[p.id] = (need[p.id] || 0) + pieces;
    return { productId: p.id, name: p.name, mode, qty, pieces, price, total: price * qty };
  });
  for (const [id, n] of Object.entries(need)) {
    const p = products.find((x) => x.id === id);
    if (!p || p.stock < n) throw new Error(`Only ${p ? stockText(p) : "0"} of ${p ? p.name : "this item"} left. Ask the owner to correct the stock if the shelf has more.`);
  }
  const sale = { items, total: items.reduce((a, x) => a + x.total, 0), by: user.uid, byName: String(user.name).slice(0, 40), voided: false };
  if (!LIVE) {
    const d = db();
    Object.entries(need).forEach(([id, n]) => { d.products.find((x) => x.id === id).stock -= n; });
    const s = { id: pid("s"), ...sale, at: Date.now() }; d.sales.push(s); save(); return s;
  }
  const { fs, db: fdb } = await firebase();
  const b = fs.writeBatch(fdb), ref = fs.doc(fs.collection(fdb, "sales"));
  b.set(ref, { ...sale, at: fs.serverTimestamp() });
  Object.entries(need).forEach(([id, n]) => b.update(fs.doc(fdb, "products", id), { stock: fs.increment(-n), updatedAt: fs.serverTimestamp() }));
  // don't wait for the server: with a weak signal the sale is kept on the phone and sent later
  b.commit().catch((e) => console.error("Sale not saved:", e));
  return { id: ref.id, ...sale, at: Date.now() };
}

export async function getSales(from, to, onlyUid) {
  if (!LIVE) return db().sales.filter((s) => s.at >= from && s.at < to && (!onlyUid || s.by === onlyUid)).map((s) => ({ ...s }));
  const { fs, db: fdb } = await firebase();
  const c = [fs.where("at", ">=", fs.Timestamp.fromMillis(from)), fs.where("at", "<", fs.Timestamp.fromMillis(to))];
  if (onlyUid) c.unshift(fs.where("by", "==", onlyUid));
  const snap = await fs.getDocs(fs.query(fs.collection(fdb, "sales"), ...c));
  return snap.docs.map((d) => { const x = d.data(); return { id: d.id, ...x, at: ms(x.at), ...(x.fix ? { fix: { ...x.fix, at: ms(x.fix.at) } } : {}) }; });
}

/**
 * Correct a sale without changing it: the original stays, a `fix` is added (new lines, total, reason, who, when).
 * lines: [{ productId, mode, qty }] — the sale as it SHOULD have been. Stock moves by the difference.
 */
export async function correctSale(sale, lines, reason, note, user, products) {
  if (!canFix(sale, user)) throw new Error(user.role === "owner" ? "This sale can't be corrected again." : "You can only correct your own sales from today, once. Ask the owner.");
  const orig = {}, now = {};
  sale.items.forEach((i) => (orig[i.productId] = (orig[i.productId] || 0) + i.pieces));
  const items = lines.filter((l) => l.qty > 0).map((l) => {
    const p = products.find((x) => x.id === l.productId);
    const old = sale.items.find((i) => i.productId === l.productId && i.mode === l.mode);
    const price = old ? old.price : l.mode === "pack" ? p?.pricePack : p?.pricePiece;   // keep the price charged at the time
    if (!price) throw new Error("That product can't be sold that way.");
    const pieces = l.mode === "pack" ? l.qty * (p?.packSize || old.pieces / old.qty) : l.qty;
    now[l.productId] = (now[l.productId] || 0) + pieces;
    return { productId: l.productId, name: p?.name || old?.name, mode: l.mode, qty: l.qty, pieces, price, total: price * l.qty };
  });
  const key = (arr) => JSON.stringify(arr.map((i) => [i.productId, i.mode, i.qty]).sort());
  if (key(items) === key(sale.items)) throw new Error("Nothing changed yet. Change a number or remove an item.");
  if (!reason) throw new Error("Choose what went wrong.");
  if (reason === "other" && !String(note || "").trim()) throw new Error("Write a short note to say what happened.");
  const delta = {};   // + goes back on the shelf, − comes off
  new Set([...Object.keys(orig), ...Object.keys(now)]).forEach((id) => { const d = (orig[id] || 0) - (now[id] || 0); if (d) delta[id] = d; });
  for (const [id, d] of Object.entries(delta)) {
    const p = products.find((x) => x.id === id);
    if (d < 0 && (!p || p.stock < -d)) throw new Error(`Only ${p ? stockText(p) : "0"} of ${p ? p.name : "that item"} left.`);
  }
  const fix = { items, total: items.reduce((a, x) => a + x.total, 0), reason, note: String(note || "").trim().slice(0, 200), by: user.uid, byName: String(user.name).slice(0, 40) };
  if (!LIVE) {
    const d = db(), s = d.sales.find((x) => x.id === sale.id);
    s.fix = { ...fix, at: Date.now() };
    Object.entries(delta).forEach(([id, n]) => { const p = d.products.find((x) => x.id === id); if (p) p.stock += n; });
    save(); return s.fix;
  }
  const { fs, db: fdb } = await firebase();
  const b = fs.writeBatch(fdb);
  b.update(fs.doc(fdb, "sales", sale.id), { fix: { ...fix, at: fs.serverTimestamp() } });
  Object.entries(delta).forEach(([id, n]) => b.update(fs.doc(fdb, "products", id),
    n > 0 ? { stock: fs.increment(n), fixRef: sale.id, updatedAt: fs.serverTimestamp() } : { stock: fs.increment(n), updatedAt: fs.serverTimestamp() }));
  await b.commit();
  return { ...fix, at: Date.now() };
}

export async function voidSale(sale, user) {
  if (sale.voided) return;
  const back = {}; effItems(sale).forEach((i) => (back[i.productId] = (back[i.productId] || 0) + i.pieces));
  if (!LIVE) {
    const d = db(), s = d.sales.find((x) => x.id === sale.id);
    s.voided = true; s.voidedAt = Date.now(); s.voidedBy = user.uid;
    Object.entries(back).forEach(([id, n]) => { const p = d.products.find((x) => x.id === id); if (p) p.stock += n; });
    save(); return;
  }
  const { fs, db: fdb } = await firebase();
  const b = fs.writeBatch(fdb);
  b.update(fs.doc(fdb, "sales", sale.id), { voided: true, voidedAt: fs.serverTimestamp(), voidedBy: user.uid });
  Object.entries(back).forEach(([id, n]) => b.update(fs.doc(fdb, "products", id), { stock: fs.increment(n), updatedAt: fs.serverTimestamp() }));
  await b.commit();
}

/* ---------- deliveries and corrections (owner) ---------- */
export async function stockIn(p, packs, extra, packCostInput, user) {
  packs = Math.round(Number(packs || 0)); extra = Math.round(Number(extra || 0));
  if (!(packs >= 0 && extra >= 0) || packs + extra === 0) throw new Error("How many came in?");
  const packCost = toPesewas(packCostInput);
  if (packCost == null) throw new Error(`Write what you paid for one ${p.packName}.`);
  const pieces = packs * p.packSize + extra;
  const rec = { productId: p.id, name: p.name, packs, pieces, packCost, by: user.uid };
  if (!LIVE) {
    const d = db();
    d.products.find((x) => x.id === p.id).stock += pieces; d.costs[p.id] = { packCost };
    d.stockIns.push({ id: pid("in"), ...rec, at: Date.now() }); save(); return pieces;
  }
  const { fs, db: fdb } = await firebase();
  const b = fs.writeBatch(fdb);
  b.set(fs.doc(fs.collection(fdb, "stockIns")), { ...rec, at: fs.serverTimestamp() });
  b.update(fs.doc(fdb, "products", p.id), { stock: fs.increment(pieces), updatedAt: fs.serverTimestamp() });
  b.set(fs.doc(fdb, "costs", p.id), { packCost, updatedAt: fs.serverTimestamp() });
  await b.commit(); return pieces;
}

/** change: pieces to add (+) or remove (−); for reason "count" pass the exact shelf count as `exact` */
export async function adjustStock(p, { reason, pieces, exact, note }, user) {
  let delta;
  if (reason === "count") {
    const n = Math.round(Number(exact));
    if (!(n >= 0)) throw new Error("Write how many are on the shelf.");
    delta = n - p.stock;
    if (delta === 0) throw new Error("That's already the number in the app. Nothing to change.");
  } else {
    // `pieces` is signed for "other" (+ found extra / − remove); always a removal for damaged, expired, missing
    const n = Math.round(Number(pieces));
    if (!n) throw new Error(`How many ${p.unit}s?`);
    delta = reason === "other" ? n : -Math.abs(n);
    if (p.stock + delta < 0) throw new Error(`There are only ${stockText(p)} in the app.`);
  }
  const rec = { productId: p.id, name: p.name, pieces: delta, reason, note: String(note || "").trim().slice(0, 200), by: user.uid };
  if (!LIVE) {
    const d = db(); d.products.find((x) => x.id === p.id).stock += delta;
    d.adjustments.push({ id: pid("adj"), ...rec, at: Date.now() }); save(); return delta;
  }
  const { fs, db: fdb } = await firebase();
  const b = fs.writeBatch(fdb);
  b.set(fs.doc(fs.collection(fdb, "adjustments")), { ...rec, at: fs.serverTimestamp() });
  b.update(fs.doc(fdb, "products", p.id), { stock: fs.increment(delta), updatedAt: fs.serverTimestamp() });
  await b.commit(); return delta;
}

export async function getStockIns(from = 0, to = Date.now() + 864e5) {
  if (!LIVE) return db().stockIns.filter((s) => s.at >= from && s.at < to).map((s) => ({ ...s }));
  const { fs, db: fdb } = await firebase();
  const snap = await fs.getDocs(fs.query(fs.collection(fdb, "stockIns"), fs.where("at", ">=", fs.Timestamp.fromMillis(from)), fs.where("at", "<", fs.Timestamp.fromMillis(to))));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), at: ms(d.data().at) }));
}
export async function getAdjustments(from, to) {
  if (!LIVE) return db().adjustments.filter((s) => s.at >= from && s.at < to).map((s) => ({ ...s }));
  const { fs, db: fdb } = await firebase();
  const snap = await fs.getDocs(fs.query(fs.collection(fdb, "adjustments"), fs.where("at", ">=", fs.Timestamp.fromMillis(from)), fs.where("at", "<", fs.Timestamp.fromMillis(to))));
  return snap.docs.map((d) => ({ id: d.id, ...d.data(), at: ms(d.data().at) }));
}

/** Buying price per piece at the time of a sale: the last delivery before it, else the current cost. */
export function costFinder(products, costs, stockIns) {
  const byProduct = {};
  stockIns.slice().sort((a, b) => a.at - b.at).forEach((s) => (byProduct[s.productId] ||= []).push(s));
  return (productId, at) => {
    const p = products.find((x) => x.id === productId); if (!p) return 0;
    const list = byProduct[productId] || [];
    let packCost = costs[productId]?.packCost ?? 0;
    for (let i = list.length - 1; i >= 0; i--) if (list[i].at <= at) { packCost = list[i].packCost; break; }
    return packCost / p.packSize;
  };
}
