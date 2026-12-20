const { MongoClient } = require('mongodb');

let client;
let db;

async function connectDB() {
  if (db) return db;

  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('缺少環境變數MONGODB_URI，請檢查.env');
  }

  client = new MongoClient(uri);
  await client.connect();
  db = client.db();
  console.log(`MongoDB 已連線：${db.databaseName}`);
  return db;
}

function getDB() {
  if (!db) {
    throw new Error('資料庫尚未初始化，請先呼叫connectDB()');
  }
  return db;
}

async function closeDB() {
  if (client) {
    await client.close();
    client = null;
    db = null;
  }
}

module.exports = { connectDB, getDB, closeDB };