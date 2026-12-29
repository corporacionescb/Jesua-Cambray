const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const User = require('../models/User');
const localhostOnly = require('../middleware/localhostOnly');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { message: 'Demasiados intentos. Intenta de nuevo en 15 minutos.' },
  standardHeaders: true,
  legacyHeaders: false,
});
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  message: { message: 'Demasiados registros desde esta IP. Intenta más tarde.' },
  standardHeaders: true,
  legacyHeaders: false,
});

router.post('/register', registerLimiter, async (req, res) => {
  try {
    const { name, email, password, phone } = req.body || {};
    if (typeof name !== 'string' || !name.trim() ||
        typeof email !== 'string' || !email.trim() ||
        typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Datos inválidos' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ message: 'Email inválido' });
    }
    if (name.length > 100) {
      return res.status(400).json({ message: 'El nombre no puede superar 100 caracteres' });
    }
    if (email.length > 254) {
      return res.status(400).json({ message: 'El email no puede superar 254 caracteres' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ message: 'La contraseña debe tener entre 8 y 128 caracteres' });
    }
    if (phone !== undefined && (typeof phone !== 'string' || phone.length > 30)) {
      return res.status(400).json({ message: 'El teléfono debe ser texto de hasta 30 caracteres' });
    }

    const normalizedEmail = email.toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) return res.status(400).json({ message: 'El email ya está registrado' });
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email: normalizedEmail, password: hashedPassword, phone: phone || '' });
    res.status(201).json({
      message: 'Usuario creado',
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error('Error al registrar usuario:', err.name, err.message);
    res.status(500).json({ message: 'Error en el servidor' });
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || !email.trim() ||
        typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Credenciales incorrectas' });
    }
    const user = await User.findOne({ email: email.toLowerCase() });
    if (!user) return res.status(400).json({ message: 'Credenciales incorrectas' });
    const valid = await bcrypt.compare(password, user.password);
    if (!valid) return res.status(400).json({ message: 'Credenciales incorrectas' });
    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' },
    );
    res.json({
      message: 'Login exitoso',
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    console.error('Error al iniciar sesión:', err.name);
    res.status(500).json({ message: 'Error en el servidor' });
  }
});

router.post('/make-admin', localhostOnly, async (req, res) => {
  const bootstrapToken = process.env.BOOTSTRAP_TOKEN;
  if (!bootstrapToken) {
    return res.status(503).json({ message: 'Bootstrap deshabilitado' });
  }

  const providedToken = req.get('x-bootstrap-token') || '';
  const expectedBuffer = Buffer.from(bootstrapToken);
  const providedBuffer = Buffer.from(providedToken);
  if (expectedBuffer.length !== providedBuffer.length ||
      !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
    return res.status(403).json({ message: 'Token de bootstrap inválido' });
  }

  const email = typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase()
    : '';
  if (!email) return res.status(400).json({ message: 'El email es obligatorio' });

  try {
    const user = await User.findOneAndUpdate(
      { email },
      { $set: { role: 'admin' } },
      { new: true, runValidators: true },
    ).select('email role').lean();
    if (!user) {
      return res.status(404).json({ ok: false, message: 'usuario no encontrado' });
    }
    return res.json({ ok: true, email: user.email });
  } catch (err) {
    console.error('Error al asignar rol de administrador:', err.name);
    return res.status(500).json({ message: 'No se pudo asignar el rol de administrador' });
  }
});

router.get('/me', requireAuth, (req, res) => {
  const user = { ...req.user };
  delete user.password;
  return res.json(user);
});

module.exports = router;
