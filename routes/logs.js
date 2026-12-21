const express = require('express');
const { ObjectId } = require('mongodb');
const { getDB } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// POST /api/checkout（需登入：執行 PAY / STEAL 結算）
router.post('/', requireAuth, async (req, res, next) => {
  const deducted = [];
  const db = getDB();
  const productsCol = db.collection('products');
  const logsCol = db.collection('logs');

  async function rollbackStock() {
    for (const item of deducted) {
      await productsCol.updateOne(
        { _id: item.productId },
        { $inc: { stock: item.qty } }
      );
    }
    deducted.length = 0;
  }

  try {
    const { action, items } = req.body;

    if (!['PAY', 'STEAL'].includes(action)) {
      return res.status(400).json({ error: '結帳動作必須為 PAY 或 STEAL' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: '購物車不能為空' });
    }
    if (!ObjectId.isValid(req.user.userId)) {
      return res.status(401).json({ error: '無效的使用者驗證資訊，請重新登入' });
    }

    // 合併重複的 productId，避免拆單繞過庫存檢查
    const qtyMap = new Map();
    for (const raw of items) {
      const id = raw && typeof raw.productId === 'string' ? raw.productId.trim() : '';
      const qty = Number(raw?.qty);
      if (!ObjectId.isValid(id)) {
        return res.status(400).json({ error: '包含無效的商品 ID' });
      }
      if (!Number.isInteger(qty) || qty <= 0) {
        return res.status(400).json({ error: '商品數量必須為正整數' });
      }
      qtyMap.set(id, (qtyMap.get(id) || 0) + qty);
    }

    const requestedIds = [...qtyMap.keys()].map((id) => new ObjectId(id));
    const products = await productsCol.find({ _id: { $in: requestedIds } }).toArray();
    const productMap = new Map(products.map((p) => [p._id.toString(), p]));

    const snapshotItems = [];
    let subtotal = 0;
    let totalQty = 0;
    let maxRisk = 0;

    for (const [id, qty] of qtyMap.entries()) {
      const product = productMap.get(id);
      if (!product) {
        return res.status(404).json({ error: '部分商品已下架或不存在' });
      }
      if (product.stock < qty) {
        return res.status(409).json({
          error: `「${product.name}」庫存不足（剩餘 ${product.stock} 件）`,
        });
      }

      snapshotItems.push({
        productId: product._id,
        name: product.name,
        price: product.price,
        qty,
      });
      subtotal += product.price * qty;
      totalQty += qty;
      if (product.risk > maxRisk) maxRisk = product.risk;
    }

    // 後端統一計算被抓率與結果（上限 90%）
    const catchRate =
      action === 'STEAL'
        ? Number(Math.min(0.9, maxRisk + 0.05 * (totalQty - 1)).toFixed(2))
        : 0;

    let outcome = 'PAID';
    if (action === 'STEAL') {
      outcome = Math.random() < catchRate ? 'CAUGHT' : 'STOLEN';
    }

    const paidAmount = outcome === 'PAID' ? subtotal : 0;
    const fineAmount = outcome === 'CAUGHT' ? Math.round(subtotal * 1.5) : 0;

    // 僅 PAID 與 STOLEN 扣庫存（CAUGHT 警衛沒收放回架上，不扣庫存）
    if (outcome === 'PAID' || outcome === 'STOLEN') {
      for (const item of snapshotItems) {
        const updateResult = await productsCol.updateOne(
          { _id: item.productId, stock: { $gte: item.qty } },
          { $inc: { stock: -item.qty } }
        );

        if (updateResult.modifiedCount === 0) {
          await rollbackStock();
          return res.status(409).json({
            error: `「${item.name}」庫存不足，結帳已取消，請重新確認購物車`,
          });
        }

        deducted.push({ productId: item.productId, qty: item.qty });
      }
    }

    // 直接從 JWT 取得身分，防止前端冒充他人
    const cleanNickname = req.user.username;
    const userId = new ObjectId(req.user.userId);

    const logDoc = {
      userId,
      nickname: cleanNickname,
      action,
      outcome,
      items: snapshotItems,
      subtotal,
      paidAmount,
      fineAmount,
      catchRate,
      note: '',
      createdAt: new Date(),
    };

    const insertResult = await logsCol.insertOne(logDoc);

    const messages = {
      PAID: `感謝 ${cleanNickname} 誠實結帳 $${paidAmount}！`,
      STOLEN: `驚險得手！${cleanNickname} 帶走了價值 $${subtotal} 的商品。`,
      CAUGHT: `警報響起！${cleanNickname} 當場被捕，罰款 $${fineAmount}，商品已沒收。`,
    };

    return res.status(201).json({
      outcome,
      message: messages[outcome],
      log: { _id: insertResult.insertedId, ...logDoc },
    });
  } catch (err) {
    if (deducted.length > 0) {
      await rollbackStock().catch(() => {});
    }
    return next(err);
  }
});

module.exports = router;