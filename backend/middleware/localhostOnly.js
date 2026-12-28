const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

function isLoopback(address) {
  if (!address) return false;
  const normalized = address.toLowerCase().replace(/^::ffff:/, '');
  return normalized === '127.0.0.1' || normalized === '::1';
}

module.exports = (req, res, next) => {
  const origin = req.get('origin');
  let localOrigin = true;
  if (origin) {
    try {
      localOrigin = LOCAL_HOSTS.has(new URL(origin).hostname.toLowerCase());
    } catch {
      localOrigin = false;
    }
  }

  if (
    !isLoopback(req.socket.remoteAddress) ||
    !LOCAL_HOSTS.has(req.hostname.toLowerCase()) ||
    !localOrigin
  ) {
    return res.status(404).json({ message: 'Recurso no encontrado' });
  }
  return next();
};
