require('dotenv').config();
const path = require('path');
const express = require('express');
const { connectDB } = require('./db');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '1mb' }));

// 託管前端靜態檔案（與 API 同源，不需額外設定 CORS）
app.use(express.static(path.join(__dirname, 'public')));

// 伺服器健康檢查（供 Render health check 使用）
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'pay-or-steal',
    env: process.env.NODE_ENV || 'development',
    time: new Date().toISOString(),
  });
});

// RESTful API 路由
app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/checkout', require('./routes/checkout'));
app.use('/api/logs', require('./routes/logs'));

// 未知的 API 路由統一回傳 JSON 404
app.use('/api', (req, res) => {
  res.status(404).json({ error: '找不到此 API 端點' });
});

// 非 API 的前端 GET 請求導回 index.html（相容 Express 4 / 5，不使用 '*'）
app.use((req, res, next) => {
  if (req.method === 'GET') {
    return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
  return next();
});

// 全域錯誤處理
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: '請求 JSON 格式錯誤' });
  }
  console.error('伺服器錯誤：', err);
  const status = err.status || 500;
  return res.status(status).json({
    error: status >= 500 ? '伺服器內部錯誤，請稍後再試' : err.message,
  });
});

async function start() {
  if (!process.env.MONGODB_URI) {
    console.error('啟動失敗：缺少 MONGODB_URI 環境變數');
    process.exit(1);
  }
  if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
    console.warn('警告：正式環境未設定 JWT_SECRET，請於 Render Environment Variables 補上');
  }

  await connectDB();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server 已啟動：http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('啟動失敗：', err);
  process.exit(1);
});