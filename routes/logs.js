const express = require('express');
const { ObjectId } = require('mongodb');
const { getDB } = require('../db');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// GET /api/logs/leaderboard（公開：通緝榜與總損失統計）
router.get('/leaderboard', async (req, res, next) => {
  try {
    const by = req.query.by === 'caught' ? 'caught' : 'stolen';
    const logsCol = getDB().collection('logs');

    const players = await logsCol
      .aggregate([
        {
          $group: {
            _id: '$nickname',
            stolenTotal: {
              $sum: { $cond: [{ $eq: ['$outcome', 'STOLEN'] }, '$subtotal', 0] },
            },
            stolenCount: {
              $sum: { $cond: [{ $eq: ['$outcome', 'STOLEN'] }, 1, 0] },
            },
            caughtCount: {
              $sum: { $cond: [{ $eq: ['$outcome', 'CAUGHT'] }, 1, 0] },
            },
            fineTotal: { $sum: '$fineAmount' },
            paidTotal: { $sum: '$paidAmount' },
            attempts: { $sum: 1 },
            lastActive: { $max: '$createdAt' },
          },
        },
        {
          $project: {
            _id: 0,
            nickname: '$_id',
            stolenTotal: 1,
            stolenCount: 1,
            caughtCount: 1,
            fineTotal: 1,
            paidTotal: 1,
            attempts: 1,
            lastActive: 1,
          },
        },
      ])
      .toArray();

    const totalLoss = players.reduce((sum, p) => sum + p.stolenTotal, 0);

    const byStolen = [...players].sort(
      (a, b) => b.stolenTotal - a.stolenTotal || b.stolenCount - a.stolenCount
    );
    const byCaught = [...players].sort(
      (a, b) => b.caughtCount - a.caughtCount || b.fineTotal - a.fineTotal
    );

    const topThief = byStolen[0] && byStolen[0].stolenTotal > 0 ? byStolen[0] : null;
    const unluckiest = byCaught[0] && byCaught[0].caughtCount > 0 ? byCaught[0] : null;

    res.json({
      summary: { totalLoss, topThief, unluckiest },
      leaderboard: by === 'caught' ? byCaught : byStolen,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/logs（公開：最新 30 筆紀錄）
router.get('/', async (req, res, next) => {
  try {
    const { outcome, q } = req.query;
    const filter = {};

    if (['PAID', 'STOLEN', 'CAUGHT'].includes(outcome)) {
      filter.outcome = outcome;
    }
    if (q && String(q).trim()) {
      filter.nickname = { $regex: escapeRegex(String(q).trim()), $options: 'i' };
    }

    const logs = await getDB()
      .collection('logs')
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();

    res.json(logs);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/logs/:id（僅限店長：編輯警衛備註）
router.patch('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: '無效的紀錄ID' });
    }

    const { note } = req.body || {};
    if (typeof note !== 'string' || note.trim().length > 100) {
      return res.status(400).json({ error: '備註必須是字串（最多100字）' });
    }

    const _id = new ObjectId(id);
    const col = getDB().collection('logs');
    const result = await col.updateOne({ _id }, { $set: { note: note.trim() } });

    if (result.matchedCount === 0) {
      return res.status(404).json({ error: '找不到該筆紀錄' });
    }

    const updated = await col.findOne({ _id });
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// DELETE /api/logs/:id（僅限店長：銷案刪除紀錄）
router.delete('/:id', requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!ObjectId.isValid(id)) {
      return res.status(400).json({ error: '無效的紀錄ID' });
    }

    const result = await getDB().collection('logs').deleteOne({ _id: new ObjectId(id) });
    if (result.deletedCount === 0) {
      return res.status(404).json({ error: '找不到該筆紀錄' });
    }

    res.json({ deleted: true, _id: id });
  } catch (err) {
    next(err);
  }
});

module.exports = router;