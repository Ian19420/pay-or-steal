const STORAGE_KEY = 'payorsteal_cart';

export class Cart {
  constructor() {
    this.items = this.#load();
  }

  #load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = JSON.parse(raw || '[]');
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (i) => i && typeof i.productId === 'string' && Number.isInteger(i.qty) && i.qty > 0
      );
    } catch {
      return [];
    }
  }

  #save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.items));
  }

  getQty(productId) {
    const found = this.items.find((i) => i.productId === productId);
    return found ? found.qty : 0;
  }

  getQtyMap() {
    return new Map(this.items.map((i) => [i.productId, i.qty]));
  }

  add(product) {
    if (product.stock <= 0) return { ok: false, reason: '此商品已售完' };
    const existing = this.items.find((i) => i.productId === product._id);
    const nextQty = (existing ? existing.qty : 0) + 1;
    if (nextQty > product.stock) {
      return { ok: false, reason: `「${product.name}」最多只能拿 ${product.stock} 件` };
    }

    if (existing) {
      existing.qty = nextQty;
    } else {
      this.items.push({ productId: product._id, qty: 1 });
    }
    this.#save();
    return { ok: true };
  }

  changeQty(productId, delta, maxStock) {
    const idx = this.items.findIndex((i) => i.productId === productId);
    if (idx === -1) return;

    const nextQty = this.items[idx].qty + delta;
    if (nextQty <= 0) {
      this.items.splice(idx, 1);
    } else {
      this.items[idx].qty = Math.min(nextQty, maxStock);
    }
    this.#save();
  }

  remove(productId) {
    this.items = this.items.filter((i) => i.productId !== productId);
    this.#save();
  }

  clear() {
    this.items = [];
    this.#save();
  }

  syncWithProducts(productMap) {
    let changed = false;
    const synced = [];

    for (const item of this.items) {
      const product = productMap.get(item.productId);
      if (!product || product.stock <= 0) {
        changed = true;
        continue;
      }
      const clampedQty = Math.min(item.qty, product.stock);
      if (clampedQty !== item.qty) changed = true;
      synced.push({ productId: item.productId, qty: clampedQty });
    }

    if (changed) {
      this.items = synced;
      this.#save();
    }
    return changed;
  }

  getSummary(productMap) {
    const detailed = [];
    let totalQty = 0;
    let subtotal = 0;
    let maxRisk = 0;

    for (const item of this.items) {
      const product = productMap.get(item.productId);
      if (!product) continue;
      const lineTotal = product.price * item.qty;
      detailed.push({ product, qty: item.qty, lineTotal });
      totalQty += item.qty;
      subtotal += lineTotal;
      if (product.risk > maxRisk) maxRisk = product.risk;
    }

    const catchRate =
      totalQty === 0 ? 0 : Number(Math.min(0.9, maxRisk + 0.05 * (totalQty - 1)).toFixed(2));

    return { items: detailed, totalQty, subtotal, catchRate };
  }
}