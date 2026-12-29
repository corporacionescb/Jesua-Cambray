const express = require('express');
const Config = require('../models/Config');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();
let streamKeyCache = null;

async function getStreamKey() {
  if (streamKeyCache !== null) return streamKeyCache;

  if (Config.db.readyState === 1) {
    const config = await Config.findById('stream').select('+streamKey').lean();
    streamKeyCache = config && config.streamKey
      ? config.streamKey
      : process.env.STREAM_KEY || '';
  } else if (process.env.STREAM_KEY) {
    streamKeyCache = process.env.STREAM_KEY;
  } else {
    streamKeyCache = '';
  }
  if (streamKeyCache) process.env.STREAM_KEY = streamKeyCache;
  return streamKeyCache;
}

router.get('/status', async (req, res) => {
  const url = `${process.env.OWNCAST_URL}/api/status`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  let data = null;
  try {
    const r = await fetch(url, { signal: controller.signal });
    if (r.ok) data = await r.json();
    else console.warn('[stream] Owncast HTTP', r.status);
  } catch (e) {
    console.warn('[stream] Owncast error:', e.message);
  } finally {
    clearTimeout(timeout);
  }

  const key = process.env.STREAM_KEY || '';
  return res.json({
    online: !!(data && data.online),
    viewers: (data && data.viewerCount) || 0,
    version: (data && data.versionNumber) || null,
    hasKey: !!key,
    streamKeyMasked: key ? '••••' + key.slice(-4) : null,
    embedUrl: `${process.env.OWNCAST_URL}/embed/video`,
    rtmpUrl: process.env.RTMP_URL || null,
    error: data ? undefined : 'owncast_unreachable'
  });
});

router.post('/key', requireAdmin, async (req, res) => {
  const body = req.body || {};
  const streamKey = body.key === undefined ? body.streamKey : body.key;
  if (typeof streamKey !== 'string' || !streamKey.trim()) {
    return res.status(400).json({ message: 'La clave de transmisión es obligatoria' });
  }

  streamKeyCache = streamKey.trim();
  process.env.STREAM_KEY = streamKeyCache;
  if (Config.db.readyState !== 1) {
    return res.status(503).json({
      message: 'Clave guardada solo en memoria; MongoDB no está conectado',
    });
  }

  try {
    await Config.findByIdAndUpdate('stream', {
      $set: { streamKey: streamKeyCache, updatedAt: new Date() },
    }, { upsert: true, runValidators: true }).exec();
    return res.json({ ok: true, persisted: true });
  } catch (error) {
    console.error('Error al persistir la clave de streaming:', error.name);
    return res.status(503).json({
      message: 'Clave guardada solo en memoria; no se pudo guardar en MongoDB',
    });
  }
});

module.exports = router;
