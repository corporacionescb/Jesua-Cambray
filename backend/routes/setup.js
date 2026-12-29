const express = require('express');
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const localhostOnly = require('../middleware/localhostOnly');

const router = express.Router();
const ENV_PATH = path.join(__dirname, '..', '..', '.env');
let setupCompleted = false;

router.use(localhostOnly, (req, res, next) => {
  if (setupCompleted ||
      (process.env.MONGO_URI && mongoose.connection.readyState === 1)) {
    return res.status(403).send('Setup ya completado');
  }
  return next();
});

function readEnv() {
  if (!fs.existsSync(ENV_PATH)) return {};
  const content = fs.readFileSync(ENV_PATH, 'utf8');
  const lines = content.split('\n').filter(l => l.trim() && !l.trim().startsWith('#'));
  const env = {};
  lines.forEach(line => {
    const idx = line.indexOf('=');
    if (idx > 0) env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  });
  return env;
}

function writeEnv(updates) {
  const current = readEnv();
  const merged = { ...current, ...updates };
  const content = Object.entries(merged).map(([k, v]) => `${k}=${v}`).join('\n') + '\n';
  fs.writeFileSync(ENV_PATH, content, 'utf8');
}

router.get('/', (req, res) => {
  res.send(`<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>Configuración - Corporaciones CB</title>
  <style>
    body { font-family: Arial; max-width: 600px; margin: 3rem auto; padding: 1rem; }
    label { display: block; margin-top: 1rem; font-weight: bold; }
    input { width: 100%; padding: 0.6rem; margin-top: 0.3rem; box-sizing: border-box; }
    button { margin-top: 1.5rem; padding: 0.8rem 1.5rem; background: #20252b; color: white; border: none; cursor: pointer; border-radius: 6px; }
    .msg { margin-top: 1rem; padding: 1rem; border-radius: 6px; }
    .ok { background: #d4edda; color: #155724; }
    .err { background: #f8d7da; color: #721c24; }
  </style>
</head>
<body>
  <h1>Configuración de MongoDB Atlas</h1>
  <p>Ingresa los datos de tu usuario. Al guardar se reescribirá el archivo <code>.env</code> automáticamente.</p>
  <form id="form">
    <label>Usuario de base de datos</label>
    <input id="user" placeholder="cambray987_db_user" required>
    <label>Contraseña</label>
    <input id="pass" type="password" required>
    <label>Host del clúster</label>
    <input id="host" value="javscb.fzqoqtz.mongodb.net" required>
    <label>Nombre de la base de datos</label>
    <input id="db" value="corporaciones_cb" required>
    <button type="submit">Probar y Guardar</button>
  </form>
  <div id="result"></div>
  <script>
    document.getElementById('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const result = document.getElementById('result');
      result.className = 'msg';
      result.textContent = 'Probando conexión...';
      const body = {
        user: document.getElementById('user').value,
        pass: document.getElementById('pass').value,
        host: document.getElementById('host').value,
        db: document.getElementById('db').value,
      };
      try {
        const res = await fetch('/setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        result.className = res.ok ? 'msg ok' : 'msg err';
        result.textContent = (res.ok ? '✅ ' : '❌ ') +
          (data.message || 'El servidor no devolvió un mensaje.');
      } catch (err) {
        result.className = 'msg err';
        result.textContent = '❌ Error de red: ' + err.message;
      }
    });
  </script>
</body>
</html>`);
});

router.post('/', async (req, res) => {
  try {
    const { user, pass, host, db } = req.body || {};
    if (typeof user !== 'string' || !user.trim() ||
        typeof pass !== 'string' || !pass.trim()) {
      return res.status(400).json({ message: 'Usuario y contraseña son obligatorios' });
    }
    if (typeof host !== 'string' || host.length > 253 ||
        !/^[a-zA-Z0-9.\-]+$/.test(host)) {
      return res.status(400).json({ message: 'Host inválido' });
    }
    if (typeof db !== 'string' || db.length > 64 ||
        !/^[a-zA-Z0-9_\-]+$/.test(db)) {
      return res.status(400).json({ message: 'Base de datos inválida' });
    }
    const encodedPass = encodeURIComponent(pass);
    const encodedUser = encodeURIComponent(user);
    const mongoUri = `mongodb+srv://${encodedUser}:${encodedPass}@${host}/${db}?retryWrites=true&w=majority`;
    const testConn = await mongoose.createConnection(mongoUri).asPromise();
    await testConn.close();
    writeEnv({ MONGO_URI: mongoUri });
    process.env.MONGO_URI = mongoUri;
    setupCompleted = true;
    res.json({ message: 'Conexión exitosa. .env actualizado. Reinicia el servidor (Ctrl+C y node backend/server.js) para aplicar los cambios.' });
  } catch (err) {
    console.error('Error al configurar MongoDB:', err.name);
    res.status(500).json({
      message: 'No se pudo conectar a MongoDB. Revisa los datos e intenta de nuevo.',
    });
  }
});

module.exports = router;
