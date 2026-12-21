const express = require('express');
const { ObjectId } = require('mongodb');
const { getDB } = require('../db');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

async function rollbackStock(productsCol, deducted) {
  for (const entry of deducted) {
    await productsCol.updateOne({ _id: entry._id }, { $inc: { stock: entry.qty } });
  }
}

router.post('/', requireAuth, async (req, res, next) => {
  try {
    const { nickname, action, items } = req.body || {};

    if (action !== 'PAY' && action !== 'STEAL') {
      return res.status(400).json({ error: 'action必須是PAY或STEAL!' });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: '購物車不可為空!' });
    }

    const cleanNickname =
      typeof nickname === 'string' && nickname.trim()
        ? nickname.trim().slice(0, 20)
        : '匿名顧客';

    const qtyMap = new Map();
    for (const item of items) {
      if (!item || typeof item.productId !== 'string' || !ObjectId.isValid(item.productId)) {
        return res.status(400).json({ error: '購物車包含無效的商品ID' });
      }
      if (!Number.isInteger(item.qty) || item.qty <= 0 || item.qty > 99) {
        return res.status(400).json({ error: '商品數量必須是1~99的整數!' });
      }
      qtyMap.set(item.productId, (qtyMap.get(item.productId) || 0) + item.qty);
    }

    const db = getDB();
    const productsCol = db.collection('products');
    const logsCol = db.collection('logs');

    const ids = [...qtyMap.keys()].map((id) => new ObjectId(id));
    const foundProducts = await productsCol.find({ _id: { $in: ids } }).toArray();
    const productMap = new Map(foundProducts.map((p) => [p._id.toString(), p]));

    const snapshots = [];
    let subtotal = 0;
    let totalQty = 0;
    let maxRisk = 0;

    for (const [idStr, qty] of qtyMap.entries()) {
      const product = productMap.get(idStr);
      if (!product) {
        return res.status(404).json({ error: `找不到商品（ID: ${idStr}）` });
      }
      if (product.stock < qty) {
        return res.status(409).json({
          error: `「${product.name}」庫存不足（剩餘 ${product.stock} 件）`,
          productId: idStr,
          available: product.stock,
        });
      }

      snapshots.push({
        productId: product._id,
        name: product.name,
        price: product.price,
        qty,
      });
      subtotal += product.price * qty;
      totalQty += qty;
      if (product.risk > maxRisk) maxRisk = product.risk;
    }

    //決定結算結果
    let outcome = 'PAID';
    let catchRate = 0;
    let paidAmount = subtotal;
    let fineAmount = 0;
    let shouldDeduct = true;

    if (action === 'STEAL') {
      catchRate = Number(Math.min(0.9, maxRisk + 0.05 * (totalQty - 1)).toFixed(2));
      const caught = Math.random() < catchRate;

      if (caught) {
        outcome = 'CAUGHT';
        paidAmount = 0;
        fineAmount = Math.round(subtotal * 1.5);
        shouldDeduct = false; //警衛沒收 不扣庫存
      } else {
        outcome = 'STOLEN';
        paidAmount = 0;
        fineAmount = 0;
        shouldDeduct = true;
      }
    }

    //原子條件扣庫存+失敗補償回補
    const deducted = [];
    if (shouldDeduct) {
      for (const snap of snapshots) {
        const result = await productsCol.updateOne(
          { _id: snap.productId, stock: { $gte: snap.qty } },
          { $inc: { stock: -snap.qty } }
        );

        if (result.modifiedCount !== 1) {
          await rollbackStock(productsCol, deducted);
          const latest = await productsCol.findOne({ _id: snap.productId });
          return res.status(409).json({
            error: `「${snap.name}」庫存不足，請重新確認購物車`,
            productId: snap.productId.toString(),
            available: latest ? latest.stock : 0,
          });
        }
        deducted.push({ _id: snap.productId, qty: snap.qty });
      }
    }

    const logDoc = {
      nickname: cleanNickname,
      action,
      outcome,
      items: snapshots,
      subtotal,
      paidAmount,
      fineAmount,
      catchRate,
      note: '',
      createdAt: new Date(),
    };

    try {
      const insertRes = await logsCol.insertOne(logDoc);
      logDoc._id = insertRes.insertedId;
    } catch (err) {
      if (deducted.length > 0) {
        await rollbackStock(productsCol, deducted);
      }
      throw err;
    }

    const messages = {
      PAID: `感謝 ${cleanNickname} 誠實結帳 $${paidAmount}！`,
      STOLEN: `驚險得手！${cleanNickname} 帶走了價值 $${subtotal} 的商品。`,
      CAUGHT: `警報響起！${cleanNickname} 當場被捕，罰款 $${fineAmount}，商品已沒收。`,
    };

    res.status(201).json({
      outcome,
      message: messages[outcome],
      log: logDoc,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;