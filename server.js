require('dotenv').config();
const path = require('path');
const express = require('express');
const { connectDB } = require('./db');

const productsRouter = require('./routes/products');
const checkoutRouter = require('./routes/checkout');
const logsRouter = require('./routes/logs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

app.use('/api/products', productsRouter);
app.use('/api/checkout', checkoutRouter);
app.use('/api/logs', logsRouter);
app.use('/api/auth', require('./routes/auth'));
app.use('/api', (req, res) => {
  res.status(404).json({ error: '找不到對應的API路徑' });
});

app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: '請求body的JSON格式錯誤' });
  }
  console.error(err);
  res.status(500).json({ error: '伺服器內部錯誤' });
});

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`伺服器啟動中：http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('無法啟動伺服器：', err.message);
    process.exit(1);
  });