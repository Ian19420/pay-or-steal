require('dotenv').config();
const { connectDB, closeDB } = require('./db');

const minutesAgo = (m) => new Date(Date.now() - m * 60 * 1000);

async function seed() {
  try {
    const db = await connectDB();
    const productsCol = db.collection('products');
    const logsCol = db.collection('logs');

    await productsCol.deleteMany({});
    await logsCol.deleteMany({});

    const productDocs = [
      { name: '紅燒牛肉泡麵', category: '食品', price: 55, stock: 12, risk: 0.15, image: '🍜', createdAt: minutesAgo(300) },
      { name: '冰美式咖啡', category: '飲料', price: 65, stock: 10, risk: 0.2, image: '☕', createdAt: minutesAgo(290) },
      { name: '能量飲料', category: '飲料', price: 59, stock: 8, risk: 0.25, image: '⚡', createdAt: minutesAgo(280) },
      { name: '抽取式衛生紙', category: '日用', price: 120, stock: 6, risk: 0.35, image: '🧻', createdAt: minutesAgo(270) },
      { name: '快充行動電源', category: '3C', price: 890, stock: 5, risk: 0.5, image: '🔋', createdAt: minutesAgo(260) },
      { name: '降噪藍牙耳機', category: '3C', price: 1980, stock: 4, risk: 0.6, image: '🎧', createdAt: minutesAgo(250) },
      { name: '機械式鍵盤', category: '3C', price: 2500, stock: 5, risk: 0.7, image: '⌨️', createdAt: minutesAgo(240) },
      { name: '旗艦顯示卡', category: '3C', price: 28900, stock: 2, risk: 0.88, image: '🖥️', createdAt: minutesAgo(230) },
    ];

    const insertRes = await productsCol.insertMany(productDocs);
    const [noodle, coffee, energy, tissue, powerbank, earbud, keyboard, gpu] = Object.values(insertRes.insertedIds);

    const logDocs = [
      {
        nickname: '良心市民',
        action: 'PAY',
        outcome: 'PAID',
        items: [{ productId: coffee, name: '冰美式咖啡', price: 65, qty: 2 }],
        subtotal: 130,
        paidAmount: 130,
        fineAmount: 0,
        catchRate: 0,
        note: '',
        createdAt: minutesAgo(180),
      },
      {
        nickname: '怪盜基德',
        action: 'STEAL',
        outcome: 'STOLEN',
        items: [{ productId: keyboard, name: '機械式鍵盤', price: 2500, qty: 1 }],
        subtotal: 2500,
        paidAmount: 0,
        fineAmount: 0,
        catchRate: 0.7,
        note: '監視器死角',
        createdAt: minutesAgo(140),
      },
      {
        nickname: '手滑王',
        action: 'STEAL',
        outcome: 'CAUGHT',
        items: [{ productId: gpu, name: '旗艦顯示卡', price: 28900, qty: 1 }],
        subtotal: 28900,
        paidAmount: 0,
        fineAmount: 43350,
        catchRate: 0.88,
        note: '盒子太大塞不進外套',
        createdAt: minutesAgo(110),
      },
      {
        nickname: '宵夜獵人',
        action: 'STEAL',
        outcome: 'STOLEN',
        items: [
          { productId: noodle, name: '紅燒牛肉泡麵', price: 55, qty: 2 },
          { productId: energy, name: '能量飲料', price: 59, qty: 1 },
        ],
        subtotal: 169,
        paidAmount: 0,
        fineAmount: 0,
        catchRate: 0.35,
        note: '',
        createdAt: minutesAgo(90),
      },
      {
        nickname: '手滑王',
        action: 'STEAL',
        outcome: 'CAUGHT',
        items: [{ productId: earbud, name: '降噪藍牙耳機', price: 1980, qty: 1 }],
        subtotal: 1980,
        paidAmount: 0,
        fineAmount: 2970,
        catchRate: 0.6,
        note: '累犯',
        createdAt: minutesAgo(60),
      },
      {
        nickname: '怪盜基德',
        action: 'STEAL',
        outcome: 'STOLEN',
        items: [{ productId: powerbank, name: '快充行動電源', price: 890, qty: 1 }],
        subtotal: 890,
        paidAmount: 0,
        fineAmount: 0,
        catchRate: 0.5,
        note: '',
        createdAt: minutesAgo(35),
      },
      {
        nickname: '資工大二生',
        action: 'PAY',
        outcome: 'PAID',
        items: [{ productId: tissue, name: '抽取式衛生紙', price: 120, qty: 1 }],
        subtotal: 120,
        paidAmount: 120,
        fineAmount: 0,
        catchRate: 0,
        note: '',
        createdAt: minutesAgo(20),
      },
      {
        nickname: '宵夜獵人',
        action: 'PAY',
        outcome: 'PAID',
        items: [{ productId: coffee, name: '冰美式咖啡', price: 65, qty: 1 }],
        subtotal: 65,
        paidAmount: 65,
        fineAmount: 0,
        catchRate: 0,
        note: '偶爾良心發現',
        createdAt: minutesAgo(5),
      },
    ];

    await logsCol.insertMany(logDocs);
    console.log(`Seed 完成：寫入 ${productDocs.length} 筆商品、${logDocs.length} 筆紀錄`);
  } catch (err) {
    console.error('Seed 失敗：', err);
    process.exitCode = 1;
  } finally {
    await closeDB();
  }
}

seed();