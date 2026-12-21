const express = require('express');
const { ObjectId } = require('mongodb');
const { getDB } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/products
router.get('/', async (req, res, next) => {
  try {
    const { category, q, sort } = req.query;
    const filter = {};

    if (category && category !== 'ALL') {
      filter.category = String(category);
    }
    if (q && String(q).trim()) {
      filter.name = { $regex: escapeRegex(String(q).trim()), $options: 'i' };
    }

    const sortMap = {
      price_asc: { price: 1 },
      price_desc: { price: -1 },
      risk_asc: { risk: 1 },
      risk_desc: { risk: -1 },
    };
    const sortOption = sortMap[sort] || { createdAt: -1 };

    const products = await getDB()
      .collection('products')
      .find(filter)
      .sort(sortOption)
      .toArray();

    return res.json(products);
  } catch (err) {
    return next(err);
  }
});

// POST /api/products
router.post('/', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const category = typeof req.body.category === 'string' ? req.body.category.trim() : '';
    const price = Number(req.body.price);
    const stock = Number(req.body.stock);
    const risk = Number(req.body.risk);
    const rawImage = typeof req.body.image === 'string' ? req.body.image.trim() : '';
    const image = (rawImage || '📦').slice(0, 8);

    if (!name || name.length > 40) {
      return res.status(400).json({ error: '商品名稱為必填（最多 40 字）' });
    }
    if (!category || category.length > 20) {
      return res.status(400).json({ error: '商品分類為必填（最多 20 字）' });
    }
    if (!Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: '單價必須是大於 0 的數字' });
    }
    if (!Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({ error: '庫存必須是大於等於 0 的整數' });
    }
    if (!Number.isFinite(risk) || risk < 0.1 || risk > 0.9) {
      return res.status(400).json({ error: '防盜風險必須介於 0.1 到 0.9 之間' });
    }

    const doc = {
      name,
      category,
      price: Math.round(price),
      stock,
      risk: Number(risk.toFixed(2)),
      image,
      createdAt: new Date(),
    };

    const result = await getDB().collection('products').insertOne(doc);
    return res.status(201).json({ _id: result.insertedId, ...doc });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/products/:id
router.patch('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: '無效的商品 ID' });
    }

    const col = getDB().collection('products');
    const _id = new ObjectId(id);

    // 一鍵補貨模式
    if (req.body.restock !== undefined) {
      const restock = Number(req.body.restock);
      if (!Number.isInteger(restock) || restock <= 0) {
        return res.status(400).json({ error: '補貨數量必須為正整數' });
      }
      const updated = await col.findOneAndUpdate(
        { _id },
        { $inc: { stock: restock } },
        { returnDocument: 'after' }
      );
      if (!updated) {
        return res.status(404).json({ error: '找不到該商品' });
      }
      return res.json(updated);
    }

    // 一般欄位編輯模式
    const updates = {};
    if (req.body.name !== undefined) {
      const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
      if (!name || name.length > 40) {
        return res.status(400).json({ error: '商品名稱為必填（最多 40 字）' });
      }
      updates.name = name;
    }
    if (req.body.category !== undefined) {
      const category = typeof req.body.category === 'string' ? req.body.category.trim() : '';
      if (!category || category.length > 20) {
        return res.status(400).json({ error: '商品分類為必填（最多 20 字）' });
      }
      updates.category = category;
    }
    if (req.body.price !== undefined) {
      const price = Number(req.body.price);
      if (!Number.isFinite(price) || price <= 0) {
        return res.status(400).json({ error: '單價必須是大於 0 的數字' });
      }
      updates.price = Math.round(price);
    }
    if (req.body.stock !== undefined) {
      const stock = Number(req.body.stock);
      if (!Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({ error: '庫存必須是大於等於 0 的整數' });
      }
      updates.stock = stock;
    }
    if (req.body.risk !== undefined) {
      const risk = Number(req.body.risk);
      if (!Number.isFinite(risk) || risk < 0.1 || risk > 0.9) {
        return res.status(400).json({ error: '防盜風險必須介於 0.1 到 0.9 之間' });
      }
      updates.risk = Number(risk.toFixed(2));
    }
    if (req.body.image !== undefined) {
      const rawImage = typeof req.body.image === 'string' ? req.body.image.trim() : '';
      updates.image = (rawImage || '📦').slice(0, 8);
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: '未提供可更新的欄位' });
    }

    const updated = await col.findOneAndUpdate(
      { _id },
      { $set: updates },
      { returnDocument: 'after' }
    );
    if (!updated) {
      return res.status(404).json({ error: '找不到該商品' });
    }
    return res.json(updated);
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/products/:id
router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: '無效的商品 ID' });
    }

    const result = await getDB().collection('products').deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: '找不到該商品' });
    }
    return res.json({ deleted: true, id });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;