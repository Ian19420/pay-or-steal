const express = require('express');
const { ObjectId } = require('mongodb');
const { getDB } = require('../db');

const router = express.Router();

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

router.get('/', async (req, res, next) => {
  try {
    const { category, q, sort } = req.query;
    const filter = {};

    if (category && category !== 'ALL') {
      filter.category = String(category).trim();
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

    res.json(products);
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, category, price, stock, risk, image } = req.body || {};

    if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) {
      return res.status(400).json({ error: '商品名稱為必填（最多40字）' });
    }
    if (typeof category !== 'string' || !category.trim() || category.trim().length > 20) {
      return res.status(400).json({ error: '商品分類為必填（最多20字）' });
    }
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      return res.status(400).json({ error: '價格必須是大於0的數字!' });
    }
    if (!Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({ error: '庫存必須是大於等於0的整數!' });
    }
    if (typeof risk !== 'number' || !Number.isFinite(risk) || risk < 0.1 || risk > 0.9) {
      return res.status(400).json({ error: '防盜風險risk必須介於0.1到0.9!' });
    }

    const doc = {
      name: name.trim(),
      category: category.trim(),
      price: Math.round(price),
      stock,
      risk: Number(risk.toFixed(2)),
      image: typeof image === 'string' && image.trim() ? image.trim().slice(0, 8) : '📦',
      createdAt: new Date(),
    };

    const result = await getDB().collection('products').insertOne(doc);
    res.status(201).json({ _id: result.insertedId, ...doc });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: '無效的商品ID' });
    }

    const { name, category, price, stock, risk, image, restock } = req.body || {};
    if (stock !== undefined && restock !== undefined) {
      return res.status(400).json({ error: '不可同時指定stock與restock!' });
    }

    const $set = {};
    const $inc = {};

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) {
        return res.status(400).json({ error: '商品名稱格式錯誤!' });
      }
      $set.name = name.trim();
    }
    if (category !== undefined) {
      if (typeof category !== 'string' || !category.trim() || category.trim().length > 20) {
        return res.status(400).json({ error: '商品分類格式錯誤!' });
      }
      $set.category = category.trim();
    }
    if (price !== undefined) {
      if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
        return res.status(400).json({ error: '價格必須是大於0的數字!' });
      }
      $set.price = Math.round(price);
    }
    if (stock !== undefined) {
      if (!Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({ error: '庫存必須是大於等於0的整數!' });
      }
      $set.stock = stock;
    }
    if (risk !== undefined) {
      if (typeof risk !== 'number' || !Number.isFinite(risk) || risk < 0.1 || risk > 0.9) {
        return res.status(400).json({ error: '防盜風險risk必須介於0.1到0.9!' });
      }
      $set.risk = Number(risk.toFixed(2));
    }
    if (image !== undefined) {
      if (typeof image !== 'string' || !image.trim()) {
        return res.status(400).json({ error: '圖示不可為空!' });
      }
      $set.image = image.trim().slice(0, 8);
    }
    if (restock !== undefined) {
      if (!Number.isInteger(restock) || restock <= 0 || restock > 999) {
        return res.status(400).json({ error: '補貨數量必須是1~999的整數!' });
      }
      $inc.stock = restock;
    }

    const updateDoc = {};
    if (Object.keys($set).length > 0) updateDoc.$set = $set;
    if (Object.keys($inc).length > 0) updateDoc.$inc = $inc;

    if (Object.keys(updateDoc).length === 0) {
      return res.status(400).json({ error: '沒有提供可更新的欄位' });
    }

    const _id = new ObjectId(id);
    const col = getDB().collection('products');
    const result = await col.updateOne({ _id }, updateDoc);

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: '找不到該商品' });
    }

    const updated = await col.findOne({ _id });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: '無效的商品ID' });
    }

    const result = await getDB().collection('products').deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: '找不到該商品' });
    }

    res.json({ deleted: true, _id: id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;