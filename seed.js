require('dotenv').config();
const { MongoClient } = require('mongodb');
const bcrypt = require('bcryptjs');

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/payorsteal';

function minutesAgo(mins) {
  return new Date(Date.now() - mins * 60 * 1000);
}

async function seed() {
  const client = new MongoClient(MONGODB_URI);

  try {
    await client.connect();
    const db = client.db();
    console.log(`MongoDB 已連線：${db.databaseName}`);

    const productsCol = db.collection('products');
    const usersCol = db.collection('users');
    const logsCol = db.collection('logs');

    // 1. 清空舊資料
    await Promise.all([
      productsCol.deleteMany({}),
      usersCol.deleteMany({}),
      logsCol.deleteMany({}),
    ]);

    // 2. 寫入預設商品（8 筆）
    const sampleProducts = [
      { name: '紅燒牛肉泡麵', category: '食品', price: 55, stock: 20, risk: 0.15, image: '🍜', createdAt: minutesAgo(800) },
      { name: '冰拿鐵咖啡', category: '飲料', price: 65, stock: 15, risk: 0.2, image: '☕', createdAt: minutesAgo(750) },
      { name: '能量飲料', category: '飲料', price: 49, stock: 18, risk: 0.22, image: '⚡', createdAt: minutesAgo(700) },
      { name: '抽取式衛生紙', category: '日用', price: 120, stock: 12, risk: 0.3, image: '🧻', createdAt: minutesAgo(650) },
      { name: '行動電源', category: '3C', price: 890, stock: 6, risk: 0.55, image: '🔋', createdAt: minutesAgo(600) },
      { name: '機械式鍵盤', category: '3C', price: 2400, stock: 5, risk: 0.65, image: '⌨️', createdAt: minutesAgo(550) },
      { name: '無線降噪耳機', category: '3C', price: 3200, stock: 4, risk: 0.72, image: '🎧', createdAt: minutesAgo(500) },
      { name: '旗艦顯示卡', category: '3C', price: 28900, stock: 2, risk: 0.88, image: '🖥️', createdAt: minutesAgo(450) },
    ];

    await productsCol.insertMany(sampleProducts);
    const allProducts = await productsCol.find().toArray();
    const productByName = new Map(allProducts.map((p) => [p.name, p]));

    // 輔助函式：依實際商品資料計算小計、被抓率與罰款，確保與後端結算規則一致
    function makeLog({ nickname, action, outcome, items, note = '', ago }) {
      const snapshotItems = items.map(({ name, qty }) => {
        const p = productByName.get(name);
        if (!p) throw new Error(`找不到預設商品：${name}`);
        return { productId: p._id, name: p.name, price: p.price, qty };
      });

      const subtotal = snapshotItems.reduce((sum, i) => sum + i.price * i.qty, 0);
      const totalQty = snapshotItems.reduce((sum, i) => sum + i.qty, 0);
      const maxRisk = Math.max(...items.map(({ name }) => productByName.get(name).risk));
      const catchRate =
        action === 'STEAL'
          ? Number(Math.min(0.9, maxRisk + 0.05 * (totalQty - 1)).toFixed(2))
          : 0;

      return {
        nickname,
        action,
        outcome,
        items: snapshotItems,
        subtotal,
        paidAmount: outcome === 'PAID' ? subtotal : 0,
        fineAmount: outcome === 'CAUGHT' ? Math.round(subtotal * 1.5) : 0,
        catchRate,
        note,
        createdAt: minutesAgo(ago),
      };
    }

    // 3. 準備預設交易與案底紀錄（8 筆）
    const sampleLogs = [
      makeLog({
        nickname: '良心大學生',
        action: 'PAY',
        outcome: 'PAID',
        items: [{ name: '抽取式衛生紙', qty: 1 }, { name: '紅燒牛肉泡麵', qty: 3 }],
        note: '優質常客',
        ago: 360,
      }),
      makeLog({
        nickname: 'demo',
        action: 'PAY',
        outcome: 'PAID',
        items: [{ name: '冰拿鐵咖啡', qty: 1 }, { name: '能量飲料', qty: 1 }],
        ago: 300,
      }),
      makeLog({
        nickname: '怪盜基德',
        action: 'STEAL',
        outcome: 'STOLEN',
        items: [{ name: '無線降噪耳機', qty: 1 }, { name: '行動電源', qty: 1 }],
        note: '監視器死角得手',
        ago: 240,
      }),
      makeLog({
        nickname: '手滑王',
        action: 'STEAL',
        outcome: 'CAUGHT',
        items: [{ name: '旗艦顯示卡', qty: 1 }],
        note: '假裝試看包裝盒，當場被警衛攔下',
        ago: 180,
      }),
      makeLog({
        nickname: 'demo',
        action: 'STEAL',
        outcome: 'CAUGHT',
        items: [{ name: '行動電源', qty: 1 }],
        ago: 120,
      }),
      makeLog({
        nickname: '手滑王',
        action: 'STEAL',
        outcome: 'STOLEN',
        items: [{ name: '紅燒牛肉泡麵', qty: 2 }],
        ago: 90,
      }),
      makeLog({
        nickname: '怪盜基德',
        action: 'STEAL',
        outcome: 'STOLEN',
        items: [{ name: '機械式鍵盤', qty: 1 }],
        ago: 45,
      }),
      makeLog({
        nickname: '手滑王',
        action: 'STEAL',
        outcome: 'CAUGHT',
        items: [{ name: '無線降噪耳機', qty: 1 }],
        note: '累犯，警報器直接響',
        ago: 15,
      }),
    ];

    // 4. 建立預設帳號（admin、demo + 紀錄中出現的其他暱稱）
    await usersCol.createIndex({ username: 1 }, { unique: true });
    const adminHash = await bcrypt.hash('admin123', 10);
    const userHash = await bcrypt.hash('user123', 10);

    const baseUsers = [
      { username: 'admin', passwordHash: adminHash, role: 'admin', createdAt: minutesAgo(1000) },
      { username: 'demo', passwordHash: userHash, role: 'user', createdAt: minutesAgo(950) },
    ];

    const existingNames = new Set(baseUsers.map((u) => u.username));
    for (const log of sampleLogs) {
      if (log.nickname && !existingNames.has(log.nickname)) {
        existingNames.add(log.nickname);
        baseUsers.push({
          username: log.nickname,
          passwordHash: userHash,
          role: 'user',
          createdAt: minutesAgo(900),
        });
      }
    }

    await usersCol.insertMany(baseUsers);
    const allUsers = await usersCol.find().toArray();
    const userIdMap = new Map(allUsers.map((u) => [u.username, u._id]));

    // 5. 綁定 userId 後寫入 logs
    const logsWithUser = sampleLogs.map((log) => ({
      ...log,
      userId: userIdMap.get(log.nickname),
    }));
    await logsCol.insertMany(logsWithUser);

    console.log(`Seed 帳號：admin / admin123（店長）、demo / user123（顧客），共 ${allUsers.length} 位`);
    console.log(`Seed 完成：寫入 ${allProducts.length} 筆商品、${logsWithUser.length} 筆紀錄`);
  } catch (err) {
    console.error('Seed 失敗：', err);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

seed();