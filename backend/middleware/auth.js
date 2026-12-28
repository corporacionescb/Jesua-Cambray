const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const authorization = req.get('authorization') || '';
  const match = authorization.match(/^Bearer\s+(\S+)$/i);
  if (!match) {
    return res.status(401).json({ message: 'Se requiere iniciar sesión' });
  }

  let user;
  try {
    user = jwt.verify(match[1], process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Token inválido o expirado' });
  }

  if (!user || typeof user !== 'object') {
    return res.status(401).json({ message: 'Token inválido o expirado' });
  }
  req.user = user;
  return next();
}

function requireAdmin(req, res, next) {
  return requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Se requieren permisos de administrador' });
    }
    return next();
  });
}

module.exports = { requireAuth, requireAdmin };
