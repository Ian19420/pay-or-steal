const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'dev_fallback_secret_change_me';

if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('警告：正式環境未設定 JWT_SECRET，請儘速於環境變數補上！');
}

function signToken(user) {
  return jwt.sign(
    {
      userId: user._id.toString(),
      username: user.username,
      role: user.role,
    },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: '請先登入後再操作' });
  }

  const token = header.slice(7).trim();
  if (!token) {
    return res.status(401).json({ error: '缺少驗證權杖' });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = {
      userId: payload.userId,
      username: payload.username,
      role: payload.role,
    };
    return next();
  } catch {
    return res.status(401).json({ error: '登入已過期或無效，請重新登入' });
  }
}

function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: '權限不足，僅限店長（admin）執行此操作' });
  }
  return next();
}

module.exports = { signToken, requireAuth, requireAdmin };