const express = require('express');
const bcrypt = require('bcryptjs');
const { getDB } = require('../db');
const { signToken, requireAuth } = require('../middleware/auth');

const router = express.Router();

function formatUser(user) {
  return {
    id: user._id.toString(),
    username: user.username,
    role: user.role,
  };
}

// POST /api/auth/register 註冊一律強制為一般顧客user，避免前端偽造 admin
router.post('/register', async (req, res, next) => {
  try {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (username.length < 2 || username.length > 20) {
      return res.status(400).json({ error: '帳號長度需為 2–20 個字元' });
    }
    if (password.length < 6 || password.length > 50) {
      return res.status(400).json({ error: '密碼長度需為 6–50 個字元' });
    }

    const users = getDB().collection('users');
    await users.createIndex({ username: 1 }, { unique: true });

    const existing = await users.findOne({ username });
    if (existing) {
      return res.status(409).json({ error: '此帳號已被註冊，請換一個名稱' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const doc = {
      username,
      passwordHash,
      role: 'user',
      createdAt: new Date(),
    };

    const result = await users.insertOne(doc);
    const created = { _id: result.insertedId, ...doc };
    const token = signToken(created);

    return res.status(201).json({ token, user: formatUser(created) });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: '此帳號已被註冊，請換一個名稱' });
    }
    return next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const username = typeof req.body.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      return res.status(400).json({ error: '請輸入帳號與密碼' });
    }

    const users = getDB().collection('users');
    const user = await users.findOne({ username });
    if (!user) {
      return res.status(401).json({ error: '帳號或密碼錯誤' });
    }

    const matched = await bcrypt.compare(password, user.passwordHash);
    if (!matched) {
      return res.status(401).json({ error: '帳號或密碼錯誤' });
    }

    const token = signToken(user);
    return res.json({ token, user: formatUser(user) });
  } catch (err) {
    return next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  return res.json({
    user: {
      id: req.user.userId,
      username: req.user.username,
      role: req.user.role,
    },
  });
});

module.exports = router;