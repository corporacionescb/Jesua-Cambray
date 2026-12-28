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
    throw new Error('MongoDB no conectado');
  }
  if (streamKeyCache) process.env.STREAM_KEY = streamKeyCache;
  return streamKeyCache;
}

router.get('/status', async (req, res) => {
  try {
    const streamKey = await getStreamKey();
    res.json({
      // TODO: consultar Owncast real.
      online: false,
      viewers: 0,
      hasKey: Boolean(streamKey),
      streamKeyMasked: streamKey
        ? (streamKey.length > 4 ? streamKey.slice(-4) : '••••')
        : null,
    });
  } catch (error) {
    console.error('Error al consultar la configuración de streaming:', error.name);
    res.status(503).json({ message: 'No se pudo consultar la configuración de streaming' });
  }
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
