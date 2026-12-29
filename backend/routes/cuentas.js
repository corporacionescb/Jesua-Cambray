const express = require('express');
const Cuenta = require('../models/Cuenta');
const localhostOnly = require('../middleware/localhostOnly');
const { requireAdmin } = require('../middleware/auth');

const router = express.Router();
const ESTADOS = new Set(['configured', 'pending', 'review']);

router.use(localhostOnly, requireAdmin);

router.get('/', async (req, res) => {
  try {
    const cuentas = await Cuenta.find({}).select('+key').sort({ servicio: 1 }).lean();
    res.json(cuentas.map(({ servicio, usuario, nota, estado, updatedAt, key }) => ({
      servicio,
      usuario,
      nota,
      estado,
      updatedAt,
      hasKey: typeof key === 'string' && key.length > 0,
      keyMasked: typeof key === 'string' && key.length > 4 ? key.slice(-4) : '',
    })));
  } catch (error) {
    console.error('Error al consultar cuentas:', error.name);
    res.status(500).json({ message: 'No se pudieron cargar las cuentas' });
  }
});

router.post('/', async (req, res) => {
  const body = req.body || {};
  const servicio = typeof body.servicio === 'string' ? body.servicio.trim() : '';
  const usuario = body.usuario;
  const key = body.key === undefined ? '' : body.key;
  const nota = body.nota;
  const estado = body.estado;
  if (!servicio || typeof usuario !== 'string' || typeof key !== 'string' ||
      typeof nota !== 'string' || !ESTADOS.has(estado)) {
    return res.status(400).json({ message: 'Revisa los datos de la cuenta' });
  }

  const fields = { servicio, usuario, nota, estado, updatedAt: new Date() };
  if (key.length > 0) fields.key = key;
  try {
    await Cuenta.findOneAndUpdate({ servicio }, { $set: fields }, {
      new: true,
      upsert: true,
      runValidators: true,
      setDefaultsOnInsert: true,
    }).select('-key');
    return res.json({ ok: true });
  } catch (error) {
    console.error('Error al guardar cuenta:', error.name);
    return res.status(500).json({ message: 'No se pudo guardar la cuenta' });
  }
});

router.delete('/:servicio', async (req, res) => {
  try {
    const deleted = await Cuenta.findOneAndDelete({ servicio: req.params.servicio });
    if (!deleted) return res.status(404).json({ message: 'No se encontró la cuenta' });
    return res.json({ ok: true });
  } catch (error) {
    console.error('Error al eliminar cuenta:', error.name);
    return res.status(500).json({ message: 'No se pudo eliminar la cuenta' });
  }
});

module.exports = router;
