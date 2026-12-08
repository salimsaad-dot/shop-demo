// Shop Stock · DEMO for showing small shops. Runs on this phone only, with SAMPLE products and
// made-up prices. No database, nothing is shared or sent anywhere. Not linked to any client.
// The shop name can be set for a visit: tap "Shop name" in the demo bar, or open the link with
// ?shop=Auntie%20Ama%20Provisions (remembered on this phone until Reset).

const NAME_KEY = "shop-demo-name";
const fromUrl = new URLSearchParams(location.search).get("shop");
if (fromUrl) { try { localStorage.setItem(NAME_KEY, fromUrl.trim().slice(0, 40)); } catch {} }
let savedName = ""; try { savedName = localStorage.getItem(NAME_KEY) || ""; } catch {}

export const SHOP = {
  name: savedName || "Your Shop",   // shown at the top of the app
  currency: "GH₵",
};
export function setShopName(n) { try { n ? localStorage.setItem(NAME_KEY, n.trim().slice(0, 40)) : localStorage.removeItem(NAME_KEY); } catch {} }

export const FIREBASE_CONFIG = { apiKey: "", authDomain: "", projectId: "", appId: "" };

// Reasons for a stock correction (keep in sync with backend/firestore.rules)
export const REASONS = [
  { id: "damaged", label: "Damaged / broken" },
  { id: "expired", label: "Expired" },
  { id: "missing", label: "Missing" },
  { id: "count", label: "Counted the shelf (set exact number)" },
  { id: "other", label: "Other" },
];

// Reasons for correcting a sale (keep in sync with backend/firestore.rules → validFix)
export const FIX_REASONS = [
  { id: "wrong-qty", label: "Wrong number" },
  { id: "wrong-item", label: "Wrong item" },
  { id: "returned", label: "Customer returned it" },
  { id: "other", label: "Other" },
];

export const USE_EMULATOR = false;
export const LIVE = false;   // the demo never uses a database
