// Shop Stock demo · screens. All data goes through store.js.
// Version in every import: bump it on each update so phones fetch the new files (GitHub caches for 10 min).
import * as S from "./store.js?v=demo-2026-12-08a";
import { REASONS, FIX_REASONS, setShopName } from "./config.js?v=demo-2026-12-08a";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const show = (id) => ["loading", "signin", "noAccess", "app"].forEach((k) => ($(k).hidden = k !== id));

let user = null, products = [], costs = {}, cart = [], view = "sell", stockFilter = "all", period = "today", histKind = "all", unwatch = null;
const isOwner = () => user?.role === "owner";
const byId = (id) => products.find((p) => p.id === id);
const active = () => products.filter((p) => p.active !== false).sort((a, b) => a.name.localeCompare(b.name));

/* ---------- toast ---------- */
let toastT;
function toast(msg, kind = "") {
  const t = $("toast"); t.textContent = msg; t.className = `toast ${kind}`; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3200);
}

/* ---------- sheet (pop-up) ---------- */
let lastFocus = null;
function openSheet(title, html, onMount) {
  lastFocus = document.activeElement;
  $("sheetTitle").textContent = title; $("sheetBody").innerHTML = html; $("sheetWrap").hidden = false;
  document.body.classList.add("sheet-open");
  onMount?.($("sheetBody"));
  ($("sheetBody").querySelector("[autofocus]") || $("sheetBody").querySelector("input,select,button"))?.focus();
}
function closeSheet() {
  $("sheetWrap").hidden = true; document.body.classList.remove("sheet-open");
  lastFocus?.focus?.();
}
$("sheetWrap").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("sheetWrap").hidden) closeSheet(); });

/* ---------- start (after the whole module has loaded: preview answers synchronously) ---------- */
queueMicrotask(() => S.onUser(async (u) => {
  // a different person on this phone starts fresh: empty sale, Sell screen
  if (u?.uid !== user?.uid) { cart = []; view = "sell"; }
  user = u;
  if (unwatch) { unwatch(); unwatch = null; }
  if (!u) return show("signin");
  if (!u.role) return show("noAccess");
  $("shopName").textContent = S.SHOP.name;
  $("whoami").textContent = `${u.name} · ${u.role === "owner" ? "Owner" : "Attendant"}`;
  $("previewBar").hidden = !u.preview; $("signOutBtn").hidden = !!u.preview;
  if (u.preview) $("viewAs").value = u.role;
  document.body.classList.toggle("is-owner", isOwner());
  $("reportTab").textContent = isOwner() ? "Reports" : "My sales";
  $("reportTitle").textContent = isOwner() ? "Reports" : "My sales";
  if (!isOwner() && (view === "history")) view = "sell";
  costs = isOwner() ? await S.getCosts().catch(() => ({})) : {};
  unwatch = await S.watchProducts((list) => { products = list; cart = cart.filter((c) => byId(c.product.id)); renderAll(); },
    () => toast("Can't load products. Check your internet.", "bad"));
  show("app"); go(view);
}));
$("shopName1").textContent = S.SHOP.name;
document.title = `${S.SHOP.name} · Stock`;

$("signinForm").addEventListener("submit", async (e) => {
  e.preventDefault(); $("signinErr").textContent = "";
  const btn = e.submitter; btn.disabled = true;
  try { await S.signIn($("email").value, $("password").value); }
  catch (err) { $("signinErr").textContent = err.message; }
  finally { btn.disabled = false; }
});
$("signOutBtn").addEventListener("click", () => S.signOut());
$("noAccessOut").addEventListener("click", () => S.signOut());
$("viewAs").addEventListener("change", (e) => { S.setPreviewRole(e.target.value); location.reload(); });
$("renameShop").addEventListener("click", () => { const n = prompt("Shop name to show at the top:", S.SHOP.name === "Your Shop" ? "" : S.SHOP.name); if (n === null) return; setShopName(n); location.reload(); });
$("resetPreview").addEventListener("click", () => { if (confirm("Put the sample products back, clear the shop name and delete what you tried?")) { S.resetPreview(); cart = []; location.reload(); } });

/* ---------- navigation ---------- */
function go(v) {
  if (v === "history" && !isOwner()) v = "sell";
  view = v;
  document.querySelectorAll(".tabs [data-view]").forEach((b) => (b.dataset.view === v ? b.setAttribute("aria-current", "page") : b.removeAttribute("aria-current")));
  ["sell", "stock", "report", "history"].forEach((k) => ($(`view-${k}`).hidden = k !== v));
  renderCartBar();
  if (v === "report") renderReport();
  if (v === "history") renderHistory();
  scrollTo(0, 0);
}
document.querySelectorAll(".tabs [data-view]").forEach((b) => b.addEventListener("click", () => go(b.dataset.view)));

function renderAll() { renderSell(); renderStock(); renderCartBar(); }

/* ---------- SELL ---------- */
const cartPieces = (id) => cart.filter((c) => c.product.id === id).reduce((a, c) => a + (c.mode === "pack" ? c.qty * c.product.packSize : c.qty), 0);
function renderSell() {
  const q = $("sellSearch").value.trim().toLowerCase();
  const list = active().filter((p) => !q || p.name.toLowerCase().includes(q));
  $("sellEmpty").hidden = list.length > 0;
  $("sellEmpty").textContent = q ? "No product matches that search." : (isOwner() ? "No products yet. Add them in Stock → + Add product." : "No products yet. Ask the owner to add them.");
  $("sellGrid").innerHTML = list.map((p) => {
    const left = p.stock - cartPieces(p.id), inCart = cartPieces(p.id);
    const state = left <= 0 ? "out" : left <= p.lowAt ? "low" : "";
    return `<button type="button" class="tile ${state}" data-sell="${p.id}" ${left <= 0 ? "aria-disabled=\"true\"" : ""}>
      ${inCart ? `<span class="tile-badge" aria-label="${inCart} in this sale">${inCart}</span>` : ""}
      <span class="tile-name">${esc(p.name)}</span>
      <span class="tile-price">${S.money(p.pricePiece)} <small>/ ${esc(p.unit)}</small></span>
      ${p.pricePack ? `<span class="tile-pack">${esc(p.packName)} of ${p.packSize}: ${S.money(p.pricePack)}</span>` : ""}
      <span class="tile-stock">${left <= 0 ? "Out of stock" : `${S.stockText(p, left)} left`}</span>
    </button>`;
  }).join("");
}
$("sellSearch").addEventListener("input", renderSell);
$("sellGrid").addEventListener("click", (e) => {
  const b = e.target.closest("[data-sell]"); if (!b) return;
  const p = byId(b.dataset.sell);
  if (p.stock - cartPieces(p.id) <= 0) return toast(`${p.name} is out of stock.`, "bad");
  pickSheet(p);
});

function pickSheet(p) {
  const canPack = !!p.pricePack;
  let mode = "piece", qty = 1;
  openSheet(p.name, `
    ${canPack ? `<div class="seg" role="radiogroup" aria-label="Sell as">
      <button type="button" role="radio" aria-checked="true" data-mode="piece">One ${esc(p.unit)} · ${S.money(p.pricePiece)}</button>
      <button type="button" role="radio" aria-checked="false" data-mode="pack">Whole ${esc(p.packName)} (${p.packSize}) · ${S.money(p.pricePack)}</button>
    </div>` : `<p class="muted">${S.money(p.pricePiece)} per ${esc(p.unit)}</p>`}
    <div class="stepper" aria-label="Quantity">
      <button type="button" data-step="-1" aria-label="One less">−</button>
      <input id="pickQty" type="number" inputmode="numeric" min="1" value="1" aria-label="Quantity" />
      <button type="button" data-step="1" aria-label="One more">+</button>
    </div>
    <p class="pick-line" id="pickLine"></p>
    <p class="err" id="pickErr" role="alert"></p>
    <button type="button" class="btn btn-primary btn-wide" id="pickAdd">Add to sale</button>`, (root) => {
    const left = () => p.stock - cartPieces(p.id);
    const unitPieces = () => (mode === "pack" ? p.packSize : 1);
    const price = () => (mode === "pack" ? p.pricePack : p.pricePiece);
    const upd = () => {
      qty = Math.max(1, Math.round(Number(root.querySelector("#pickQty").value) || 1));
      root.querySelector("#pickLine").innerHTML = `${qty} × ${S.money(price())} = <b>${S.money(qty * price())}</b> <span class="muted">· ${S.stockText(p, left())} left</span>`;
      root.querySelector("#pickErr").textContent = qty * unitPieces() > left() ? `Only ${S.stockText(p, left())} left.` : "";
    };
    root.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
      mode = b.dataset.mode; root.querySelectorAll("[data-mode]").forEach((x) => x.setAttribute("aria-checked", x === b)); upd();
    }));
    root.querySelectorAll("[data-step]").forEach((b) => b.addEventListener("click", () => { const i = root.querySelector("#pickQty"); i.value = Math.max(1, (Number(i.value) || 1) + Number(b.dataset.step)); upd(); }));
    root.querySelector("#pickQty").addEventListener("input", upd);
    root.querySelector("#pickAdd").addEventListener("click", () => {
      upd(); if (qty * unitPieces() > left()) return;
      const same = cart.find((c) => c.product.id === p.id && c.mode === mode);
      same ? (same.qty += qty) : cart.push({ product: p, mode, qty });
      closeSheet(); renderSell(); renderCartBar(); toast(`Added ${qty} × ${p.name}`);
    });
    upd();
  });
}

const cartTotal = () => cart.reduce((a, c) => a + c.qty * (c.mode === "pack" ? c.product.pricePack : c.product.pricePiece), 0);
function renderCartBar() {
  const n = cart.reduce((a, c) => a + c.qty, 0);
  $("cartBar").hidden = !(n && view === "sell");
  $("cartCount").textContent = `${n} item${n === 1 ? "" : "s"}`;
  $("cartTotal").textContent = S.money(cartTotal());
}
$("openCart").addEventListener("click", cartSheet);

function cartSheet() {
  const lines = () => cart.map((c, i) => {
    const price = c.mode === "pack" ? c.product.pricePack : c.product.pricePiece;
    return `<li class="cart-line">
      <div><b>${esc(c.product.name)}</b><small>${c.mode === "pack" ? `${esc(c.product.packName)} of ${c.product.packSize}` : esc(c.product.unit)} · ${S.money(price)}</small></div>
      <div class="mini-step"><button type="button" data-q="${i}" data-d="-1" aria-label="One less">−</button><span>${c.qty}</span><button type="button" data-q="${i}" data-d="1" aria-label="One more">+</button></div>
      <b class="cart-amt">${S.money(price * c.qty)}</b>
    </li>`;
  }).join("");
  openSheet("This sale", `<ul class="cart-list" id="cartList">${lines()}</ul>
    <div class="cart-total"><span>Total</span><b id="cartSheetTotal">${S.money(cartTotal())}</b></div>
    <p class="err" id="cartErr" role="alert"></p>
    <button type="button" class="btn btn-primary btn-wide btn-big" id="completeSale">Sale done · collect ${S.money(cartTotal())}</button>
    <button type="button" class="btn btn-ghost btn-wide" id="clearCart">Clear this sale</button>`, (root) => {
    root.addEventListener("click", async (e) => {
      const q = e.target.closest("[data-q]");
      if (q) {
        const c = cart[+q.dataset.q], d = +q.dataset.d, unit = c.mode === "pack" ? c.product.packSize : 1;
        if (d > 0 && cartPieces(c.product.id) + unit > c.product.stock) return (root.querySelector("#cartErr").textContent = `Only ${S.stockText(c.product)} of ${c.product.name}.`);
        c.qty += d; if (c.qty <= 0) cart.splice(+q.dataset.q, 1);
        root.querySelector("#cartErr").textContent = "";
        if (!cart.length) { closeSheet(); renderSell(); renderCartBar(); return; }
        root.querySelector("#cartList").innerHTML = lines();
        root.querySelector("#cartSheetTotal").textContent = S.money(cartTotal());
        root.querySelector("#completeSale").textContent = `Sale done · collect ${S.money(cartTotal())}`;
        renderSell(); renderCartBar();
      }
      if (e.target.id === "clearCart") { cart = []; closeSheet(); renderSell(); renderCartBar(); }
      if (e.target.id === "completeSale") {
        e.target.disabled = true;
        try {
          const sale = await S.recordSale(cart, user, products);
          cart = []; closeSheet(); renderSell(); renderCartBar();
          toast(`Sale saved · ${S.money(sale.total)}`, "good");
        } catch (err) { root.querySelector("#cartErr").textContent = err.message; e.target.disabled = false; }
      }
    });
  });
}

/* ---------- STOCK ---------- */
function renderStock() {
  const q = $("stockSearch").value.trim().toLowerCase();
  const all = products.slice().sort((a, b) => a.name.localeCompare(b.name));
  const act = all.filter((p) => p.active !== false);
  $("lowCount").textContent = act.filter(S.isLow).length || "";
  $("outCount").textContent = act.filter(S.isOut).length || "";
  const list = (stockFilter === "archived" ? all.filter((p) => p.active === false) : act)
    .filter((p) => stockFilter === "low" ? S.isLow(p) : stockFilter === "out" ? S.isOut(p) : true)
    .filter((p) => !q || p.name.toLowerCase().includes(q));
  $("stockEmpty").hidden = list.length > 0;
  $("stockEmpty").textContent = q ? "No product matches that search." : !all.length ? "No products yet." : "Nothing here.";
  $("stockList").innerHTML = list.map((p) => {
    const st = S.isOut(p) ? "out" : S.isLow(p) ? "low" : "ok";
    const pct = Math.min(100, Math.round((p.stock / Math.max(p.lowAt * 3, p.packSize, 1)) * 100));
    const c = costs[p.id]?.packCost, perPiece = c != null ? c / p.packSize : null;
    return `<li class="srow ${st}">
      <div class="srow-main">
        <div class="srow-top"><b>${esc(p.name)}</b>${st !== "ok" ? `<span class="tag ${st}">${st === "out" ? "Out" : "Low"}</span>` : ""}</div>
        <div class="srow-stock">${p.stock <= 0 ? "None left" : S.stockText(p)}${p.packSize > 1 && p.stock >= p.packSize ? ` <span class="muted">(${p.stock} ${esc(p.unit)}s)</span>` : ""}</div>
        <div class="bar" aria-hidden="true"><span style="width:${pct}%"></span></div>
        <div class="srow-meta">${S.money(p.pricePiece)} / ${esc(p.unit)}${p.pricePack ? ` · ${S.money(p.pricePack)} / ${esc(p.packName)}` : ""}${isOwner() && perPiece != null ? ` · <span class="profit">profit ${S.money(p.pricePiece - perPiece)} / ${esc(p.unit)}</span>` : ""}${isOwner() && perPiece == null ? ` · <span class="nocost">buying price not set</span>` : ""}</div>
      </div>
      ${isOwner() ? `<div class="srow-actions">
        ${p.active === false ? `<button type="button" class="btn btn-ghost btn-sm" data-restore="${p.id}">Bring back</button>` : `
        <button type="button" class="btn btn-primary btn-sm" data-in="${p.id}">+ Stock in</button>
        <button type="button" class="btn btn-ghost btn-sm" data-adj="${p.id}">Correct</button>
        <button type="button" class="btn btn-ghost btn-sm" data-edit="${p.id}">Edit</button>`}
      </div>` : ""}
    </li>`;
  }).join("");
}
$("stockSearch").addEventListener("input", renderStock);
document.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => {
  stockFilter = b.dataset.filter; document.querySelectorAll("[data-filter]").forEach((x) => x.setAttribute("aria-pressed", x === b)); renderStock();
}));
$("stockList").addEventListener("click", (e) => {
  const t = e.target.closest("button"); if (!t || !isOwner()) return;
  if (t.dataset.in) stockInSheet(byId(t.dataset.in));
  if (t.dataset.adj) adjustSheet(byId(t.dataset.adj));
  if (t.dataset.edit) productSheet(byId(t.dataset.edit));
  if (t.dataset.restore) S.archiveProduct(t.dataset.restore, true).then(() => toast("Product is back on the list.", "good"));
});
$("addProduct").addEventListener("click", () => productSheet(null));

function stockInSheet(p) {
  const last = costs[p.id]?.packCost;
  openSheet(`Stock in · ${p.name}`, `
    <p class="muted">Now: <b>${S.stockText(p)}</b></p>
    <div class="row2">
      <label class="field"><span>${esc(cap(p.packName))}s bought</span><input id="inPacks" type="number" inputmode="numeric" min="0" value="1" autofocus /></label>
      <label class="field"><span>Extra single ${esc(p.unit)}s</span><input id="inExtra" type="number" inputmode="numeric" min="0" value="0" /></label>
    </div>
    <label class="field"><span>You paid for one ${esc(p.packName)} (${S.SHOP.currency})</span><input id="inCost" inputmode="decimal" value="${S.toCedis(last)}" placeholder="e.g. 15.50" /></label>
    <p class="pick-line" id="inLine"></p>
    <p class="err" id="inErr" role="alert"></p>
    <button type="button" class="btn btn-primary btn-wide" id="inSave">Add to stock</button>`, (root) => {
    const upd = () => {
      const n = Math.max(0, Math.round(+root.querySelector("#inPacks").value || 0)) * p.packSize + Math.max(0, Math.round(+root.querySelector("#inExtra").value || 0));
      const cost = S.toPesewas(root.querySelector("#inCost").value);
      root.querySelector("#inLine").innerHTML = `Adds <b>${n} ${esc(p.unit)}s</b> → new stock <b>${S.stockText(p, p.stock + n)}</b>${cost != null ? `<br><span class="muted">Cost per ${esc(p.unit)}: ${S.money(cost / p.packSize)} · you sell at ${S.money(p.pricePiece)}</span>` : ""}`;
    };
    root.querySelectorAll("input").forEach((i) => i.addEventListener("input", upd)); upd();
    root.querySelector("#inSave").addEventListener("click", async (e) => {
      e.target.disabled = true;
      try {
        const n = await S.stockIn(p, root.querySelector("#inPacks").value, root.querySelector("#inExtra").value, root.querySelector("#inCost").value, user);
        costs[p.id] = { packCost: S.toPesewas(root.querySelector("#inCost").value) };
        closeSheet(); toast(`Added ${n} ${p.unit}s of ${p.name}`, "good");
      } catch (err) { root.querySelector("#inErr").textContent = err.message; e.target.disabled = false; }
    });
  });
}

function adjustSheet(p) {
  openSheet(`Correct stock · ${p.name}`, `
    <p class="muted">The app says: <b>${S.stockText(p)}</b> (${p.stock} ${esc(p.unit)}s)</p>
    <label class="field"><span>What happened?</span><select id="adjReason">${REASONS.map((r) => `<option value="${r.id}">${esc(r.label)}</option>`).join("")}</select></label>
    <div id="adjQtyBox"><label class="field"><span id="adjQtyLabel">How many ${esc(p.unit)}s to take off?</span><input id="adjQty" type="number" inputmode="numeric" min="1" value="1" /></label></div>
    <div id="adjDirBox" hidden><div class="seg" role="radiogroup" aria-label="Add or remove">
      <button type="button" role="radio" aria-checked="true" data-dir="-1">Take off</button><button type="button" role="radio" aria-checked="false" data-dir="1">Add back</button></div></div>
    <div id="adjExactBox" hidden><label class="field"><span>How many ${esc(p.unit)}s are on the shelf?</span><input id="adjExact" type="number" inputmode="numeric" min="0" value="${p.stock}" /></label></div>
    <label class="field"><span>Note <em>optional</em></span><input id="adjNote" maxlength="200" placeholder="e.g. 2 bottles broke" /></label>
    <p class="pick-line" id="adjLine"></p>
    <p class="err" id="adjErr" role="alert"></p>
    <button type="button" class="btn btn-primary btn-wide" id="adjSave">Save correction</button>`, (root) => {
    let dir = -1;
    const reason = () => root.querySelector("#adjReason").value;
    const upd = () => {
      const r = reason();
      root.querySelector("#adjExactBox").hidden = r !== "count"; root.querySelector("#adjQtyBox").hidden = r === "count"; root.querySelector("#adjDirBox").hidden = r !== "other";
      root.querySelector("#adjQtyLabel").textContent = r === "other" ? `How many ${p.unit}s?` : `How many ${p.unit}s to take off?`;
      let after;
      if (r === "count") after = Math.max(0, Math.round(+root.querySelector("#adjExact").value || 0));
      else { const n = Math.abs(Math.round(+root.querySelector("#adjQty").value || 0)); after = p.stock + (r === "other" ? dir * n : -n); }
      root.querySelector("#adjLine").innerHTML = `New stock: <b>${S.stockText(p, Math.max(0, after))}</b>`;
    };
    root.querySelectorAll("[data-dir]").forEach((b) => b.addEventListener("click", () => { dir = +b.dataset.dir; root.querySelectorAll("[data-dir]").forEach((x) => x.setAttribute("aria-checked", x === b)); upd(); }));
    root.querySelectorAll("input,select").forEach((i) => i.addEventListener("input", upd)); upd();
    root.querySelector("#adjSave").addEventListener("click", async (e) => {
      e.target.disabled = true;
      try {
        const n = Math.abs(Math.round(+root.querySelector("#adjQty").value || 0));
        const d = await S.adjustStock(p, { reason: reason(), pieces: reason() === "other" ? dir * n : n, exact: root.querySelector("#adjExact").value, note: root.querySelector("#adjNote").value }, user);
        closeSheet(); toast(`${p.name}: ${d > 0 ? "+" : ""}${d} ${p.unit}s`, "good");
      } catch (err) { root.querySelector("#adjErr").textContent = err.message; e.target.disabled = false; }
    });
  });
}

function productSheet(p) {
  const isNew = !p, c = p ? costs[p.id]?.packCost : null;
  openSheet(isNew ? "Add a product" : `Edit · ${p.name}`, `
    <form id="prodForm" novalidate>
      <label class="field"><span>Product name</span><input name="name" maxlength="60" value="${esc(p?.name)}" placeholder="e.g. Bottled water 500ml" autofocus /></label>
      <div class="row2">
        <label class="field"><span>You sell it by the…</span><input name="unit" maxlength="20" value="${esc(p?.unit || "piece")}" placeholder="bottle, tin, sachet…" /></label>
        <label class="field"><span>You buy it by the…</span><input name="packName" maxlength="20" value="${esc(p?.packName || "pack")}" placeholder="pack, carton, crate…" /></label>
      </div>
      <div class="row2">
        <label class="field"><span>How many in one <i data-pk>pack</i>?</span><input name="packSize" type="number" inputmode="numeric" min="1" value="${p?.packSize ?? 12}" /></label>
        <label class="field"><span>Buying price for one <i data-pk>pack</i> (${S.SHOP.currency})</span><input name="packCost" inputmode="decimal" value="${S.toCedis(c)}" placeholder="e.g. 15" /></label>
      </div>
      <label class="field"><span>Selling price for one <i data-un>piece</i> (${S.SHOP.currency})</span><input name="pricePiece" inputmode="decimal" value="${S.toCedis(p?.pricePiece)}" placeholder="e.g. 1.50" /></label>
      <label class="check"><input type="checkbox" name="sellsPack" ${p?.pricePack ? "checked" : ""} /> <span>I also sell the whole <i data-pk>pack</i></span></label>
      <div id="packPriceBox" ${p?.pricePack ? "" : "hidden"}><label class="field"><span>Selling price for a whole <i data-pk>pack</i> (${S.SHOP.currency})</span><input name="pricePack" inputmode="decimal" value="${S.toCedis(p?.pricePack)}" placeholder="e.g. 20" /></label></div>
      <label class="field"><span>Warn me when stock is at or below (<i data-un>piece</i>s)</span><input name="lowAt" type="number" inputmode="numeric" min="0" value="${p?.lowAt ?? 12}" /></label>
      ${isNew ? `<fieldset class="start"><legend>Stock you have now</legend><div class="row2">
        <label class="field"><span><i data-pk>pack</i>s</span><input name="startPacks" type="number" inputmode="numeric" min="0" value="0" /></label>
        <label class="field"><span>Extra single <i data-un>piece</i>s</span><input name="startPieces" type="number" inputmode="numeric" min="0" value="0" /></label>
      </div></fieldset>` : ""}
      <p class="calc" id="prodCalc"></p>
      <p class="err" id="prodErr" role="alert"></p>
      <button type="submit" class="btn btn-primary btn-wide">${isNew ? "Add product" : "Save changes"}</button>
      ${isNew ? "" : `<button type="button" class="btn btn-ghost btn-wide" id="archiveBtn">Stop selling this (archive)</button>`}
    </form>`, (root) => {
    const f = root.querySelector("#prodForm");
    const upd = () => {
      const unit = f.unit.value.trim() || "piece", pk = f.packName.value.trim() || "pack";
      root.querySelectorAll("[data-pk]").forEach((x) => (x.textContent = pk)); root.querySelectorAll("[data-un]").forEach((x) => (x.textContent = unit));
      root.querySelector("#packPriceBox").hidden = !f.sellsPack.checked;
      const size = Math.max(1, Math.round(+f.packSize.value || 1)), cost = S.toPesewas(f.packCost.value), sp = S.toPesewas(f.pricePiece.value), pp = S.toPesewas(f.pricePack.value);
      const out = [];
      if (cost != null) out.push(`Cost per ${unit}: <b>${S.money(cost / size)}</b>`);
      if (cost != null && sp) { const pr = sp - cost / size; out.push(`Profit per ${unit}: <b class="${pr < 0 ? "neg" : "pos"}">${S.money(pr)}</b>`); out.push(`Selling a whole ${pk} one by one brings <b>${S.money(sp * size)}</b>`); }
      if (cost != null && f.sellsPack.checked && pp) out.push(`Profit on a whole ${pk}: <b class="${pp - cost < 0 ? "neg" : "pos"}">${S.money(pp - cost)}</b>`);
      root.querySelector("#prodCalc").innerHTML = out.join("<br>");
    };
    f.addEventListener("input", upd); upd();
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
      const data = Object.fromEntries(new FormData(f)); data.sellsPack = f.sellsPack.checked;
      try {
        const id = await S.saveProduct(p?.id, data);
        costs[id] = { packCost: S.toPesewas(data.packCost) };
        closeSheet(); toast(isNew ? `${data.name} added` : "Saved", "good"); renderStock();
      } catch (err) { root.querySelector("#prodErr").textContent = err.message; btn.disabled = false; }
    });
    root.querySelector("#archiveBtn")?.addEventListener("click", async () => {
      if (!confirm(`Stop selling ${p.name}? It stays in the old sales and you can bring it back from "Archived".`)) return;
      await S.archiveProduct(p.id, false); closeSheet(); toast(`${p.name} archived`);
    });
  });
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- REPORT ---------- */
function range(key) {
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); const t0 = d0.getTime(), day = 864e5;
  if (key === "yesterday") return [t0 - day, t0, "yesterday"];
  if (key === "week") return [t0 - 6 * day, t0 + day, "in the last 7 days"];
  if (key === "month") { const m = new Date(d0); m.setDate(1); return [m.getTime(), t0 + day, "this month"]; }
  return [t0, t0 + day, "today"];
}
document.querySelectorAll("[data-period]").forEach((b) => b.addEventListener("click", () => {
  period = b.dataset.period; document.querySelectorAll("[data-period]").forEach((x) => x.setAttribute("aria-pressed", x === b)); renderReport();
}));
const timeStr = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const dayStr = (t) => new Date(t).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });

let reportSeq = 0;
async function renderReport() {
  const seq = ++reportSeq, [from, to, label] = range(period);
  $("kpis").innerHTML = `<div class="kpi skeleton"></div>`.repeat(isOwner() ? 4 : 2);
  let sales, ins = [];
  try {
    [sales, ins] = await Promise.all([S.getSales(from, to, isOwner() ? null : user.uid), isOwner() ? S.getStockIns(0, to) : []]);
  } catch { if (seq === reportSeq) $("kpis").innerHTML = `<p class="err">Couldn't load sales. Check your internet.</p>`; return; }
  if (seq !== reportSeq) return;
  const live = sales.filter((s) => !s.voided).sort((a, b) => b.at - a.at);
  const cost = isOwner() ? S.costFinder(products, costs, ins) : null;
  let revenue = 0, profit = 0, units = 0; const top = {};
  const corrected = live.filter((s) => s.fix).length;
  live.forEach((s) => S.effItems(s).forEach((i) => {
    revenue += i.total; units += i.pieces;
    const c = cost ? cost(i.productId, s.at) * i.pieces : 0; profit += i.total - c;
    const t = (top[i.productId] ||= { name: i.name, pieces: 0, revenue: 0, profit: 0 }); t.pieces += i.pieces; t.revenue += i.total; t.profit += i.total - c;
  }));
  const k = (v, l, cls = "") => `<div class="kpi ${cls}"><b>${v}</b><span>${l}</span></div>`;
  $("kpis").innerHTML = isOwner()
    ? k(S.money(revenue), `Sales ${label}`) + k(S.money(Math.round(profit)), `Profit ${label}`, profit < 0 ? "neg" : "pos") + k(live.length, "Number of sales") + k(units, "Items sold")
      + (corrected ? k(corrected, `Sale${corrected === 1 ? "" : "s"} corrected`, "warn") : "")
    : k(S.money(revenue), `Your sales ${label}`) + k(live.length, "Number of sales");
  const topRows = Object.values(top).sort((a, b) => b.revenue - a.revenue).slice(0, 8);
  $("topList").innerHTML = topRows.length ? topRows.map((t) => `<li><span>${esc(t.name)}</span><span class="muted">${t.pieces} sold</span><b>${S.money(t.revenue)}</b>${isOwner() ? `<small class="profit">+${S.money(Math.round(t.profit))}</small>` : ""}</li>`).join("") : `<li class="empty">No sales ${label}.</li>`;
  if (isOwner()) {
    const buy = active().filter((p) => S.isLow(p) || S.isOut(p)).sort((a, b) => a.stock / Math.max(1, a.lowAt) - b.stock / Math.max(1, b.lowAt));
    $("buyList").innerHTML = buy.length ? buy.map((p) => `<li><span>${esc(p.name)}</span><span class="tag ${S.isOut(p) ? "out" : "low"}">${S.isOut(p) ? "Out" : S.stockText(p) + " left"}</span></li>`).join("") : `<li class="empty">Nothing is running low.</li>`;
  }
  $("salesListTitle").textContent = `${isOwner() ? "Sales" : "Your sales"} ${label} (${live.length})`;
  const multiDay = period === "week" || period === "month";
  const lineText = (items) => items.length ? items.map((i) => `${i.qty} × ${esc(i.name)}${i.mode === "pack" ? " (whole pack)" : ""}`).join(" · ") : "Nothing (all taken back)";
  $("salesList").innerHTML = sales.length ? sales.sort((a, b) => b.at - a.at).map((s) => `<li class="sale ${s.voided ? "voided" : ""} ${s.fix ? "fixed" : ""}" data-sale="${s.id}">
      <div class="sale-top">${s.fix ? `<s class="was">${S.money(s.total)}</s> <b>${S.money(s.fix.total)}</b>` : `<b>${S.money(s.total)}</b>`}<span class="muted">${multiDay ? dayStr(s.at) + " " : ""}${timeStr(s.at)}${isOwner() ? ` · ${esc(s.byName)}` : ""}</span>
        <span class="sale-acts">${s.voided ? `<span class="tag out">Cancelled</span>` : `${S.canFix(s, user) ? `<button type="button" class="link link-fix" data-fix="${s.id}">Correct</button>` : ""}${isOwner() ? `<button type="button" class="link" data-void="${s.id}">Cancel sale</button>` : ""}`}</span></div>
      ${s.fix ? `<div class="sale-items"><s>${lineText(s.items)}</s></div><div class="sale-items now">${lineText(s.fix.items)}</div>
        <div class="fix-note">Corrected by ${esc(s.fix.byName)} · ${timeStr(s.fix.at)} · ${esc(FIX_REASONS.find((r) => r.id === s.fix.reason)?.label || s.fix.reason)}${s.fix.note ? ` · "${esc(s.fix.note)}"` : ""}</div>`
        : `<div class="sale-items">${lineText(s.items)}</div>`}
    </li>`).join("") : `<li class="empty">No sales ${label}.</li>`;
  $("salesList").onclick = async (e) => {
    const f = e.target.closest("[data-fix]");
    if (f) return fixSheet(sales.find((x) => x.id === f.dataset.fix));
    const b = e.target.closest("[data-void]"); if (!b) return;
    const s = sales.find((x) => x.id === b.dataset.void);
    if (!confirm(`Cancel this ${S.money(S.effTotal(s))} sale? The items go back into stock.`)) return;
    b.disabled = true;
    try { await S.voidSale(s, user); toast("Sale cancelled · items back in stock", "good"); renderReport(); }
    catch { toast("Couldn't cancel. Check your internet.", "bad"); b.disabled = false; }
  };
}

/* ---------- correct a sale (the original stays; the correction is shown next to it) ---------- */
function fixSheet(sale) {
  const lines = sale.items.map((i) => ({ productId: i.productId, mode: i.mode, qty: i.qty, name: i.name, price: i.price, orig: i.qty }));
  const others = () => active().filter((p) => !lines.some((l) => l.productId === p.id && l.mode === "piece"));
  openSheet(`Correct sale · ${S.money(sale.total)} at ${timeStr(sale.at)}`, `
    <p class="muted">Change it to what the customer really bought. The first sale stays on record and the owner sees both.</p>
    <ul class="cart-list" id="fixLines"></ul>
    <details class="fix-add"><summary>+ Add a different item</summary>
      <div class="row2"><label class="field"><span>Item</span><select id="fixAddSel"></select></label>
      <label class="field"><span>How many</span><input id="fixAddQty" type="number" inputmode="numeric" min="1" value="1" /></label></div>
      <button type="button" class="btn btn-ghost btn-sm" id="fixAddBtn">Add to the correction</button>
    </details>
    <div class="cart-total"><span>New total</span><b id="fixTotal"></b></div>
    <label class="field"><span>What went wrong?</span><select id="fixReason"><option value="">Choose…</option>${FIX_REASONS.map((r) => `<option value="${r.id}">${esc(r.label)}</option>`).join("")}</select></label>
    <label class="field"><span>Note <em id="fixNoteHint">optional</em></span><input id="fixNote" maxlength="200" placeholder="e.g. typed 3 instead of 2" /></label>
    <p class="err" id="fixErr" role="alert"></p>
    <button type="button" class="btn btn-primary btn-wide" id="fixSave">Save correction</button>
    ${isOwner() ? "" : `<p class="muted small" style="margin-top:10px">You can correct a sale once, on the same day. After that, ask the owner.</p>`}`, (root) => {
    const price = (l) => { if (l.price) return l.price; const p = byId(l.productId); return l.mode === "pack" ? p.pricePack : p.pricePiece; };
    const newTotal = () => lines.reduce((a, l) => a + price(l) * l.qty, 0);
    const draw = () => {
      root.querySelector("#fixLines").innerHTML = lines.map((l, i) => `<li class="cart-line">
        <div><b>${esc(l.name)}</b><small>${l.mode === "pack" ? "whole pack" : "single"} · ${S.money(price(l))}${l.orig != null && l.qty !== l.orig ? ` · was ${l.orig}` : l.orig == null ? " · added" : ""}</small></div>
        <div class="mini-step"><button type="button" data-fq="${i}" data-d="-1" aria-label="One less">−</button><span>${l.qty}</span><button type="button" data-fq="${i}" data-d="1" aria-label="One more">+</button></div>
        <b class="cart-amt">${S.money(price(l) * l.qty)}</b></li>`).join("");
      root.querySelector("#fixTotal").innerHTML = `${newTotal() !== sale.total ? `<s class="was">${S.money(sale.total)}</s> ` : ""}${S.money(newTotal())}`;
      root.querySelector("#fixAddSel").innerHTML = others().map((p) => `<option value="${p.id}">${esc(p.name)} · ${S.money(p.pricePiece)}</option>`).join("");
    };
    root.addEventListener("click", (e) => {
      const q = e.target.closest("[data-fq]"); if (!q) return;
      const l = lines[+q.dataset.fq]; l.qty = Math.max(0, l.qty + +q.dataset.d); draw();
    });
    root.querySelector("#fixAddBtn").addEventListener("click", () => {
      const p = byId(root.querySelector("#fixAddSel").value), n = Math.max(1, Math.round(+root.querySelector("#fixAddQty").value || 1)); if (!p) return;
      lines.push({ productId: p.id, mode: "piece", qty: n, name: p.name, price: 0, orig: null }); root.querySelector(".fix-add").open = false; draw();
    });
    root.querySelector("#fixReason").addEventListener("change", (e) => (root.querySelector("#fixNoteHint").textContent = e.target.value === "other" ? "required" : "optional"));
    root.querySelector("#fixSave").addEventListener("click", async (e) => {
      e.target.disabled = true;
      try {
        await S.correctSale(sale, lines.map((l) => ({ productId: l.productId, mode: l.mode, qty: l.qty })), root.querySelector("#fixReason").value, root.querySelector("#fixNote").value, user, products);
        closeSheet(); toast("Correction saved · stock updated", "good"); renderReport();
      } catch (err) { root.querySelector("#fixErr").textContent = err.message; e.target.disabled = false; }
    });
    draw();
  });
}

/* ---------- HISTORY (owner) ---------- */
document.querySelectorAll("[data-kind]").forEach((b) => b.addEventListener("click", () => {
  histKind = b.dataset.kind; document.querySelectorAll("[data-kind]").forEach((x) => x.setAttribute("aria-pressed", x === b)); renderHistory();
}));
async function renderHistory() {
  const to = Date.now() + 6e4, from = to - 14 * 864e5;
  $("feed").innerHTML = `<li class="empty">Loading…</li>`;
  let sales, ins, adj;
  try { [sales, ins, adj] = await Promise.all([S.getSales(from, to), S.getStockIns(from, to), S.getAdjustments(from, to)]); }
  catch { $("feed").innerHTML = `<li class="err">Couldn't load. Check your internet.</li>`; return; }
  const rows = [
    ...(histKind === "all" || histKind === "sale" ? sales.map((s) => ({ at: s.at, kind: "sale", html: `<b>Sale ${S.money(s.total)}</b>${s.voided ? ` <span class="tag out">Cancelled</span>` : ""}${s.fix ? ` <span class="tag low">Corrected</span>` : ""}<small>${esc(s.byName)} · ${s.items.map((i) => `${i.qty} × ${esc(i.name)}`).join(", ")}</small>` })) : []),
    ...(histKind === "all" || histKind === "sale" || histKind === "adj" ? sales.filter((s) => s.fix).map((s) => ({ at: s.fix.at, kind: "fix", html: `<b>Sale corrected · ${S.money(s.total)} → ${S.money(s.fix.total)}</b><small>${esc(s.fix.byName)} · ${esc(FIX_REASONS.find((r) => r.id === s.fix.reason)?.label || s.fix.reason)}${s.fix.note ? ` · "${esc(s.fix.note)}"` : ""} · now: ${s.fix.items.map((i) => `${i.qty} × ${esc(i.name)}`).join(", ") || "nothing"}</small>` })) : []),
    ...(histKind === "all" || histKind === "in" ? ins.map((s) => { const p = byId(s.productId); return { at: s.at, kind: "in", html: `<b>Delivery · ${esc(s.name)}</b><small>+${p ? S.stockText(p, s.pieces) : s.pieces} · paid ${S.money(s.packCost)} per ${esc(p?.packName || "pack")}</small>` }; }) : []),
    ...(histKind === "all" || histKind === "adj" ? adj.map((a) => ({ at: a.at, kind: "adj", html: `<b>Correction · ${esc(a.name)}</b><small>${a.pieces > 0 ? "+" : ""}${a.pieces} · ${esc(REASONS.find((r) => r.id === a.reason)?.label || a.reason)}${a.note ? ` · ${esc(a.note)}` : ""}</small>` })) : []),
  ].sort((a, b) => b.at - a.at);
  $("feed").innerHTML = rows.length ? rows.map((r) => `<li class="feed-row k-${r.kind}"><span class="feed-dot" aria-hidden="true"></span><div>${r.html}</div><time>${dayStr(r.at)} ${timeStr(r.at)}</time></li>`).join("") : `<li class="empty">Nothing in the last 14 days.</li>`;
}

/* ---------- offline notice ---------- */
addEventListener("offline", () => toast("No internet. Sales are kept on this phone and sent when it's back."));
addEventListener("online", () => toast("Back online.", "good"));
