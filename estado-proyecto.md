# Estado del proyecto Corporaciones CB

## 1. Arquitectura

### Árbol de archivos

.
├── admin/
│   ├── cuentas.html
│   ├── index.html
│   └── login.html
├── assets/
│   ├── css/
│   │   ├── hub.css
│   │   ├── streaming.css
│   │   └── style.css
│   ├── images/
│   └── js/
│       ├── admin-auth.js
│       ├── cuentas.js
│       ├── hub.js
│       ├── panel.js
│       └── streaming.js
├── backend/
│   ├── middleware/
│   │   ├── auth.js
│   │   └── localhostOnly.js
│   ├── models/
│   │   ├── Config.js
│   │   ├── Cuenta.js
│   │   └── User.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── cuentas.js
│   │   ├── setup.js
│   │   └── stream.js
│   └── server.js
├── comida/
│   └── index.html
├── cuenta/
│   └── index.html
├── docs/
│   ├── AUDITORIA.md
│   ├── GRABACION-EDICION.md
│   └── OBS-MULTI-RTMP.md
├── joyeria/
│   └── index.html
├── renta/
│   └── index.html
├── scripts/
│   ├── check-owncast.ps1
│   └── setup-local.ps1
├── streaming/
│   ├── grabaciones/
│   │   └── .gitkeep
│   ├── index.html
│   └── panel.html
├── .env.example
├── .gitignore
├── ARQUITECTURA.md
├── ESTADO-ACTUAL.md
├── estado-proyecto.md
├── index.html
├── package.json
└── package-lock.json

### Propósito de carpetas relevantes

- `backend/`: servidor Express, rutas API, middleware de autenticación/localidad y modelos Mongoose.
- `assets/`: CSS y JavaScript compartidos por el HUB, streaming y administración.
- `streaming/`: página pública, panel de creador y carpeta vacía de grabaciones con `.gitkeep`; sus estilos y scripts están en `assets/`.
- `admin/`: vistas HTML para inicio de sesión, panel administrativo y cuentas.
- `scripts/`: scripts PowerShell para preparar/probar acceso local y consultar Owncast.

### package.json (contenido exacto)

### package.json
```json
{
  "name": "corporaciones-cb",
  "version": "1.0.0",
  "description": "",
  "main": "index.js",
  "scripts": {
    "start": "node backend/server.js",
    "test": "echo \"Error: no test specified\" && exit 1"
  },
  "keywords": [],
  "author": "",
  "license": "ISC",
  "type": "commonjs",
  "dependencies": {
    "bcryptjs": "^3.0.3",
    "cors": "^2.8.6",
    "dotenv": "^18.0.10",
    "express": "^5.3.0",
    "jsonwebtoken": "^9.0.3",
    "mongoose": "^9.13.6"
  }
}
```

## 2. Backend

### backend/routes/stream.js
```js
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
```

### backend/routes/auth.js
```js
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const localhostOnly = require('../middleware/localhostOnly');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.post('/register', async (req, res) => {
  try {
    const { name, email, password, phone } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Nombre, email y contraseña son obligatorios' });
    }
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) return res.status(400).json({ message: 'El email ya está registrado' });
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ name, email: email.toLowerCase(), password: hashedPassword, phone: phone || '' });
    res.status(201).json({
      message: 'Usuario creado',
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    res.status(500).json({ message: 'Error en el servidor', error: err.message });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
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
    res.status(500).json({ message: 'Error en el servidor', error: err.message });
  }
});

router.post('/make-admin', localhostOnly, async (req, res) => {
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
```

### backend/routes/cuentas.js
```js
const express = require('express');
const Cuenta = require('../models/Cuenta');
const localhostOnly = require('../middleware/localhostOnly');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
const ESTADOS = new Set(['configured', 'pending', 'review']);

router.use(localhostOnly, requireAuth);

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
```

### Archivo principal del servidor: backend/server.js

### backend/server.js
```js
require('dotenv').config();

const dns = require('dns');
if (process.env.DNS_SERVERS) {
  dns.setServers(process.env.DNS_SERVERS.split(',').map(s => s.trim()));
  console.log('[dns] usando servidores:', process.env.DNS_SERVERS);
}

const cors = require('cors');
const express = require('express');
const mongoose = require('mongoose');
const path = require('path');
const authRoutes = require('./routes/auth');
const setupRoutes = require('./routes/setup');
const streamRouter = require('./routes/stream');
const cuentasRouter = require('./routes/cuentas');
const localhostOnly = require('./middleware/localhostOnly');

const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ message: 'Corporaciones CB API funcionando' });
});

app.use('/api/auth', authRoutes);
app.use('/api/stream', streamRouter);
app.use('/api/cuentas', cuentasRouter);
app.use('/setup', setupRoutes);

app.get('/admin/cuentas.html', localhostOnly, (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'admin', 'cuentas.html'));
});

app.use(['/backend', '/node_modules'], (req, res) => res.sendStatus(404));
app.use((req, res, next) => {
  let requestedPath;
  try {
    const decodedPath = decodeURIComponent(req.path).replace(/\\/g, '/');
    requestedPath = path.posix.normalize(`/${decodedPath}`).replace(/\/+$/, '').toLowerCase();
  } catch {
    return next();
  }
  if (requestedPath === '/admin/cuentas.html') {
    return localhostOnly(req, res, next);
  }
  return next();
});
app.use(express.static(path.join(__dirname, '..')));

const port = process.env.PORT || 3000;

function connectionErrorCode(error) {
  return error.code || (error.cause && error.cause.code) || error.name;
}

async function connectToMongo() {
  try {
    await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
    console.log('MongoDB Atlas conectado correctamente');
    return true;
  } catch (primaryError) {
    console.error('Error de conexión principal a MongoDB:', connectionErrorCode(primaryError));

    const fallbackUri = (process.env.MONGO_URI_FALLBACK || '').trim();
    if (!fallbackUri) return false;
    if (!fallbackUri.startsWith('mongodb://')) {
      console.error('MONGO_URI_FALLBACK debe comenzar con mongodb://; no se intentó.');
      return false;
    }

    console.log('Intentando conexión con MONGO_URI_FALLBACK.');
    try {
      await mongoose.connect(fallbackUri, { serverSelectionTimeoutMS: 8000 });
      console.log('MongoDB conectado usando MONGO_URI_FALLBACK.');
      return true;
    } catch (fallbackError) {
      console.error(
        'Error de conexión con MONGO_URI_FALLBACK:',
        connectionErrorCode(fallbackError),
      );
      return false;
    }
  }
}

connectToMongo().then((connected) => {
  if (!connected) {
    console.log('👉 Abre http://localhost:3000/setup para configurar la conexión.');
  }
  app.listen(port, () => {
    const mode = connected ? '' : ' (modo configuración)';
    console.log(`Servidor escuchando en el puerto ${port}${mode}`);
  });
});
```

### Middleware de autenticación y acceso local

### backend/middleware/auth.js
```js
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
```

### backend/middleware/localhostOnly.js
```js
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
```

## 3. Frontend - Hub

### index.html
```html
<!doctype html>
<html class="hub-document" lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#f4f7fb">
    <meta name="description" content="Explora los espacios de entretenimiento, negocios y streaming de Corporaciones CB.">
    <title>Corporaciones CB — HUB</title>
    <link rel="stylesheet" href="assets/css/hub.css">
    <script src="assets/js/hub.js" defer></script>
  </head>
  <body class="hub-page">
    <div class="hub-ambient" aria-hidden="true"></div>
    <svg class="hub-pcb-layer" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="hub-pcb-pattern" width="420" height="300" patternUnits="userSpaceOnUse">
          <g class="pcb-traces" fill="none" stroke="#0ea5e9" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5">
            <path class="pcb-trace" pathLength="1" d="M-20 45H72Q90 45 90 63V104Q90 122 108 122H182"/>
            <path class="pcb-trace" pathLength="1" d="M30 240H116Q134 240 134 222V184Q134 166 152 166H214"/>
            <path class="pcb-trace" pathLength="1" d="M218-18V44Q218 62 236 62H320Q338 62 338 80V136"/>
            <path class="pcb-trace" pathLength="1" d="M450 216H358Q340 216 340 234V268Q340 286 322 286H255"/>
            <path class="pcb-trace" pathLength="1" d="M-18 155H28Q46 155 46 137V112"/>
            <path class="pcb-trace" pathLength="1" d="M178 318V272Q178 254 196 254H236"/>
          </g>
          <g class="pcb-pulses" fill="none" stroke="#2563eb" stroke-linecap="round" stroke-width="2.6">
            <path class="pcb-pulse pcb-pulse-a" pathLength="1" d="M-20 45H72Q90 45 90 63V104Q90 122 108 122H182"/>
            <path class="pcb-pulse pcb-pulse-b" pathLength="1" d="M30 240H116Q134 240 134 222V184Q134 166 152 166H214"/>
            <path class="pcb-pulse pcb-pulse-c" pathLength="1" d="M218-18V44Q218 62 236 62H320Q338 62 338 80V136"/>
            <path class="pcb-pulse pcb-pulse-d" pathLength="1" d="M450 216H358Q340 216 340 234V268Q340 286 322 286H255"/>
          </g>
          <g class="pcb-nodes">
            <circle class="pcb-node" cx="90" cy="104" r="4"/>
            <circle class="pcb-node" cx="134" cy="184" r="4"/>
            <circle class="pcb-node" cx="236" cy="62" r="4"/>
            <circle class="pcb-node" cx="340" cy="234" r="4"/>
            <circle class="pcb-pad" cx="182" cy="122" r="5"/>
            <circle class="pcb-pad" cx="214" cy="166" r="5"/>
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#hub-pcb-pattern)"/>
    </svg>
    <div class="hub-cursor-light" aria-hidden="true"></div>

    <main class="hub-stage">
      <section class="hub-center" aria-labelledby="hub-title">
        <p class="hub-center-kicker"><span></span> TU ESPACIO DIGITAL</p>
        <div class="hub-logo">
          <span class="hub-logo-mark" aria-hidden="true">
            <svg viewBox="0 0 64 64">
              <defs>
                <linearGradient id="hub-logo-gradient" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stop-color="#75f4ff"/>
                  <stop offset="1" stop-color="#9b7bff"/>
                </linearGradient>
              </defs>
              <rect x="3" y="3" width="58" height="58" rx="18" fill="#101a2b" stroke="url(#hub-logo-gradient)" stroke-width="2"/>
              <path d="M37 19a15 15 0 1 0 0 26" fill="none" stroke="url(#hub-logo-gradient)" stroke-linecap="round" stroke-width="5"/>
              <path d="M35 32h14m-7-7 7 7-7 7" fill="none" stroke="#f8fbff" stroke-linecap="round" stroke-linejoin="round" stroke-width="3"/>
            </svg>
          </span>
          <h1 class="hub-logo-name" id="hub-title">Corporaciones CB</h1>
        </div>
        <p class="hub-logo-tagline">Entretenimiento <span>·</span> Negocios <span>·</span> Streaming</p>
      </section>

      <nav class="hub-grid hub-orbit" aria-label="Negocios y servicios de Corporaciones CB">
        <a class="hub-card hub-card-streaming" href="streaming/index.html">
          <span class="hub-card-top">
            <span class="hub-card-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <rect x="5" y="11" width="26" height="26" rx="7" stroke="currentColor" stroke-width="2.5"/>
                <path d="m31 20 11-6v20l-11-6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"/>
                <path d="m16 18 9 6-9 6V18Z" fill="currentColor"/>
              </svg>
            </span>
            <span class="hub-card-tag hub-tag-live"><span></span> EN VIVO</span>
          </span>
          <span class="hub-card-copy">
            <span class="hub-card-kicker">CANAL PROPIO</span>
            <span class="hub-card-title">Streaming</span>
            <span class="hub-card-description">Transmisiones, comunidad y entretenimiento en directo.</span>
          </span>
          <span class="hub-card-link">Explorar canal <span aria-hidden="true">↗</span></span>
        </a>

        <a class="hub-card hub-card-food" href="comida/index.html">
          <span class="hub-card-top">
            <span class="hub-card-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="M13 5v12m7-12v12m-7-6h7m-3.5 6v26M34 5v37m0-37c5 5 7 11 7 17h-7" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"/>
              </svg>
            </span>
            <span class="hub-card-tag">PRÓXIMAMENTE</span>
          </span>
          <span class="hub-card-copy">
            <span class="hub-card-kicker">SABOR Y EXPERIENCIAS</span>
            <span class="hub-card-title">Comida</span>
            <span class="hub-card-description">Un espacio para descubrir sabores y propuestas.</span>
          </span>
          <span class="hub-card-link">Descubrir <span aria-hidden="true">↗</span></span>
        </a>

        <a class="hub-card hub-card-jewelry" href="joyeria/index.html">
          <span class="hub-card-top">
            <span class="hub-card-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="m10 11 7-6h14l7 6 6 8-20 24L4 19l6-8Z" stroke="currentColor" stroke-linejoin="round" stroke-width="2.5"/>
                <path d="m10 11 14 32 14-32M4 19h40M17 5l-3 14m17-14 3 14m-19 0 9 24 9-24" stroke="currentColor" stroke-linejoin="round" stroke-width="2"/>
              </svg>
            </span>
            <span class="hub-card-tag">COLECCIÓN</span>
          </span>
          <span class="hub-card-copy">
            <span class="hub-card-kicker">DETALLES QUE BRILLAN</span>
            <span class="hub-card-title">Joyería</span>
            <span class="hub-card-description">Piezas y detalles para acompañar cada momento.</span>
          </span>
          <span class="hub-card-link">Ver colección <span aria-hidden="true">↗</span></span>
        </a>

        <a class="hub-card hub-card-rental" href="renta/index.html">
          <span class="hub-card-top">
            <span class="hub-card-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="m5 21 19-16 19 16v21H5V21Z" stroke="currentColor" stroke-linejoin="round" stroke-width="2.5"/>
                <path d="M18 42V27h12v15M11 20h26" stroke="currentColor" stroke-linejoin="round" stroke-width="2.5"/>
                <circle cx="35" cy="12" r="5" stroke="currentColor" stroke-width="2.5"/>
              </svg>
            </span>
            <span class="hub-card-tag">ESPACIOS</span>
          </span>
          <span class="hub-card-copy">
            <span class="hub-card-kicker">ENCUENTRA TU LUGAR</span>
            <span class="hub-card-title">Renta</span>
            <span class="hub-card-description">Opciones y espacios pensados para tus planes.</span>
          </span>
          <span class="hub-card-link">Explorar opciones <span aria-hidden="true">↗</span></span>
        </a>

        <a class="hub-card hub-card-account" href="cuenta/index.html">
          <span class="hub-card-top">
            <span class="hub-card-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <circle cx="24" cy="16" r="9" stroke="currentColor" stroke-width="2.5"/>
                <path d="M7 42c1-9 7-14 17-14s16 5 17 14" stroke="currentColor" stroke-linecap="round" stroke-width="2.5"/>
                <path d="M34 10h7m-3.5-3.5v7" stroke="currentColor" stroke-linecap="round" stroke-width="2"/>
              </svg>
            </span>
            <span class="hub-card-tag">MI PERFIL</span>
          </span>
          <span class="hub-card-copy">
            <span class="hub-card-kicker">TU ESPACIO PERSONAL</span>
            <span class="hub-card-title">Cuenta</span>
            <span class="hub-card-description">Accede a tu espacio y mantén todo a tu alcance.</span>
          </span>
          <span class="hub-card-link">Abrir cuenta <span aria-hidden="true">↗</span></span>
        </a>

        <a class="hub-card hub-card-admin" href="admin/index.html">
          <span class="hub-card-top">
            <span class="hub-card-icon" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none">
                <path d="m24 4 17 7v12c0 11-7 18-17 22C14 41 7 34 7 23V11l17-7Z" stroke="currentColor" stroke-linejoin="round" stroke-width="2.5"/>
                <circle cx="24" cy="23" r="7" stroke="currentColor" stroke-width="2.5"/>
                <path d="M24 12v4m0 14v4m11-11h-4m-14 0h-4m18.8-7.8-2.8 2.8m-9.9 9.9-2.8 2.8m15.5 0-2.8-2.8m-9.9-9.9-2.8-2.8" stroke="currentColor" stroke-linecap="round" stroke-width="2"/>
              </svg>
            </span>
            <span class="hub-card-tag">PANEL</span>
          </span>
          <span class="hub-card-copy">
            <span class="hub-card-kicker">GESTIÓN DEL PROYECTO</span>
            <span class="hub-card-title">Admin</span>
            <span class="hub-card-description">Herramientas de administración y acceso a servicios.</span>
          </span>
          <span class="hub-card-link">Ir al panel <span aria-hidden="true">↗</span></span>
        </a>
      </nav>
    </main>
  </body>
</html>
```

### assets/css/hub.css
```css
* {
  box-sizing: border-box;
}

.hub-page {
  --hub-cyan: #62e8f4;
  --hub-violet: #9a7cff;
  --hub-text: #f5f7fb;
  --hub-muted: #9ba8bc;
  min-height: 100vh;
  margin: 0;
  display: flex;
  flex-direction: column;
  overflow-x: hidden;
  color: var(--hub-text);
  background:
    radial-gradient(ellipse at 12% 9%, rgb(16 65 91 / 22%), transparent 34rem),
    radial-gradient(ellipse at 90% 35%, rgb(68 38 117 / 19%), transparent 38rem),
    #05070d;
  font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.hub-page::before {
  position: fixed;
  z-index: 0;
  inset: 0;
  background-image:
    linear-gradient(rgb(143 171 218 / 3%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(143 171 218 / 3%) 1px, transparent 1px);
  background-size: 46px 46px;
  content: "";
  pointer-events: none;
  mask-image: linear-gradient(to bottom, rgb(0 0 0 / 80%), transparent 80%);
}

.hub-ambient,
.hub-cursor-light {
  position: fixed;
  z-index: 0;
  inset: 0;
  pointer-events: none;
}

.hub-ambient {
  background:
    radial-gradient(circle at 8% 82%, rgb(20 180 203 / 8%), transparent 23rem),
    radial-gradient(circle at 89% 78%, rgb(134 93 255 / 9%), transparent 27rem);
}

.hub-cursor-light {
  background: radial-gradient(
    560px circle at var(--hub-pointer-x, 50%) var(--hub-pointer-y, 45%),
    rgb(71 186 219 / 8%),
    transparent 74%
  );
  opacity: 0.9;
}

.hub-header,
.hub-main,
.hub-footer {
  position: relative;
  z-index: 1;
}

.hub-header {
  width: min(1180px, calc(100% - 48px));
  min-height: 104px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1.5rem;
  border-bottom: 1px solid rgb(153 174 209 / 10%);
}

.hub-brand {
  display: inline-flex;
  align-items: center;
  gap: 0.9rem;
  color: inherit;
  text-decoration: none;
}

.hub-logo {
  width: 52px;
  height: 52px;
  flex: 0 0 auto;
  filter: drop-shadow(0 0 18px rgb(87 225 246 / 22%));
  transition: transform 250ms ease, filter 250ms ease;
}

.hub-logo svg {
  display: block;
  width: 100%;
  height: 100%;
}

.hub-brand:hover .hub-logo {
  animation: hub-logo-pulse 650ms ease-in-out;
  filter: drop-shadow(0 0 24px rgb(87 225 246 / 45%));
}

.hub-brand-copy {
  display: grid;
  gap: 0.25rem;
}

.hub-brand-name {
  width: fit-content;
  margin: 0;
  background: linear-gradient(105deg, #f8fbff 12%, #74eef8 42%, #b4a1ff 54%, #f8fbff 78%);
  background-size: 220% auto;
  background-clip: text;
  color: transparent;
  font-size: clamp(1.05rem, 2.3vw, 1.4rem);
  font-weight: 780;
  letter-spacing: -0.045em;
  -webkit-background-clip: text;
  animation: hub-text-shine 7s linear infinite;
  transition: transform 250ms ease;
}

.hub-brand:hover .hub-brand-name {
  transform: scale(1.025);
}

.hub-brand-tagline {
  color: #8492a8;
  font-size: 0.7rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.hub-header-label {
  display: inline-flex;
  align-items: center;
  gap: 0.55rem;
  color: #8998ad;
  font-size: 0.68rem;
  font-weight: 700;
  letter-spacing: 0.16em;
}

.hub-header-label span,
.hub-eyebrow span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--hub-cyan);
  box-shadow: 0 0 14px rgb(98 232 244 / 85%);
}

.hub-container {
  width: min(1180px, calc(100% - 48px));
  margin-right: auto;
  margin-left: auto;
}

.hub-main {
  flex: 1;
  padding: clamp(3.2rem, 7vw, 6.4rem) 0 4.5rem;
}

.hub-hero {
  max-width: 700px;
  margin-bottom: clamp(2.2rem, 5vw, 3.6rem);
}

.hub-eyebrow {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  margin: 0 0 1.2rem;
  color: #a7b5ca;
  font-size: 0.69rem;
  font-weight: 750;
  letter-spacing: 0.2em;
}

.hub-hero h2 {
  margin: 0;
  font-size: clamp(2.6rem, 6.4vw, 5.3rem);
  font-weight: 760;
  letter-spacing: -0.075em;
  line-height: 0.99;
}

.hub-hero h2 em {
  color: transparent;
  background: linear-gradient(100deg, #65e9f4, #a18bff 78%);
  background-clip: text;
  font-style: normal;
  -webkit-background-clip: text;
}

.hub-intro {
  max-width: 480px;
  margin: 1.4rem 0 0;
  color: var(--hub-muted);
  font-size: clamp(0.95rem, 1.5vw, 1.08rem);
  line-height: 1.65;
}

.hub-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 1rem;
}

.hub-card {
  --card-accent: 107, 178, 255;
  position: relative;
  min-height: 236px;
  overflow: hidden;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  padding: 1.3rem 1.35rem 1.15rem;
  border: 1px solid rgb(152 173 208 / 14%);
  border-radius: 18px;
  color: var(--hub-text);
  background: linear-gradient(145deg, rgb(19 26 39 / 94%), rgb(10 14 23 / 96%));
  box-shadow: 0 12px 34px rgb(0 0 0 / 14%);
  text-decoration: none;
  transition: transform 250ms ease, border-color 250ms ease, box-shadow 250ms ease;
  animation: hub-card-enter 650ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
}

.hub-card:nth-child(1) { animation-delay: 50ms; }
.hub-card:nth-child(2) { animation-delay: 110ms; }
.hub-card:nth-child(3) { animation-delay: 170ms; }
.hub-card:nth-child(4) { animation-delay: 230ms; }
.hub-card:nth-child(5) { animation-delay: 290ms; }
.hub-card:nth-child(6) { animation-delay: 350ms; }

.hub-card-streaming { --card-accent: 69, 225, 240; }
.hub-card-food { --card-accent: 255, 180, 95; }
.hub-card-jewelry { --card-accent: 213, 171, 255; }
.hub-card-rental { --card-accent: 123, 207, 165; }
.hub-card-account { --card-accent: 121, 165, 255; }
.hub-card-admin { --card-accent: 255, 126, 150; }

.hub-card-streaming {
  border-color: rgb(89 223 239 / 48%);
  background:
    radial-gradient(ellipse at 100% 0, rgb(20 141 167 / 18%), transparent 55%),
    linear-gradient(145deg, #111e2a, #0b111c 75%);
  box-shadow: 0 0 32px rgb(25 188 214 / 9%), 0 12px 34px rgb(0 0 0 / 20%);
}

.hub-card::before {
  position: absolute;
  z-index: 0;
  inset: 0;
  border: 1px solid transparent;
  border-radius: inherit;
  box-shadow: inset 0 0 22px rgb(var(--card-accent) / 18%), 0 0 25px rgb(var(--card-accent) / 22%);
  content: "";
  opacity: 0;
  pointer-events: none;
  transition: opacity 250ms ease;
}

.hub-card::after {
  position: absolute;
  z-index: 0;
  inset: 0;
  background:
    radial-gradient(280px circle at var(--spot-x, 50%) var(--spot-y, 50%), rgb(var(--card-accent) / 13%), transparent 72%),
    linear-gradient(108deg, transparent 20%, rgb(255 255 255 / 7%) 48%, transparent 76%);
  background-size: 100% 100%, 220% 100%;
  background-position: 0 0, -120% 0;
  content: "";
  opacity: 0;
  pointer-events: none;
  transition: opacity 250ms ease, background-position 650ms ease;
}

.hub-card:hover,
.hub-card:focus-visible {
  transform: translateY(-5px);
  border-color: rgb(var(--card-accent) / 65%);
  box-shadow: 0 18px 42px rgb(0 0 0 / 33%), 0 0 26px rgb(var(--card-accent) / 13%);
}

.hub-card:hover::before,
.hub-card:focus-visible::before {
  animation: hub-border-pulse 2.4s ease-in-out infinite;
  opacity: 1;
}

.hub-card:hover::after,
.hub-card:focus-visible::after {
  background-position: 0 0, 120% 0;
  opacity: 1;
}

.hub-card:active {
  transform: translateY(-1px) scale(0.98);
}

.hub-card:focus-visible,
.hub-brand:focus-visible {
  outline: 2px solid #a9f6ff;
  outline-offset: 4px;
}

.hub-card-top,
.hub-card-copy,
.hub-card-link {
  position: relative;
  z-index: 1;
}

.hub-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.hub-card-icon {
  width: 48px;
  height: 48px;
  display: grid;
  place-items: center;
  border: 1px solid rgb(var(--card-accent) / 22%);
  border-radius: 14px;
  color: rgb(var(--card-accent));
  background: rgb(var(--card-accent) / 8%);
  transition: transform 250ms ease, background-color 250ms ease;
}

.hub-card-icon svg {
  width: 27px;
  height: 27px;
}

.hub-card:hover .hub-card-icon,
.hub-card:focus-visible .hub-card-icon {
  transform: rotate(-5deg) scale(1.08);
  background: rgb(var(--card-accent) / 14%);
}

.hub-card-tag {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.55rem;
  border: 1px solid rgb(160 178 208 / 14%);
  border-radius: 999px;
  color: #aab6c9;
  background: rgb(7 11 18 / 40%);
  font-size: 0.58rem;
  font-weight: 750;
  letter-spacing: 0.11em;
  white-space: nowrap;
}

.hub-tag-live {
  border-color: rgb(255 89 111 / 32%);
  color: #ff9aab;
  background: rgb(103 27 46 / 22%);
}

.hub-tag-live span {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ff536e;
  box-shadow: 0 0 12px rgb(255 83 110 / 90%);
  animation: hub-live-pulse 1.7s ease-in-out infinite;
}

.hub-card-copy {
  display: grid;
  gap: 0.42rem;
  margin-top: 1.1rem;
}

.hub-card-kicker {
  color: #718198;
  font-size: 0.58rem;
  font-weight: 750;
  letter-spacing: 0.16em;
}

.hub-card-title {
  font-size: 1.27rem;
  font-weight: 720;
  letter-spacing: -0.035em;
}

.hub-card-description {
  max-width: 34ch;
  color: var(--hub-muted);
  font-size: 0.83rem;
  line-height: 1.5;
}

.hub-card-link {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-top: auto;
  padding-top: 1rem;
  color: rgb(var(--card-accent));
  font-size: 0.75rem;
  font-weight: 700;
}

.hub-card-link span {
  font-size: 1rem;
  transition: transform 250ms ease;
}

.hub-card:hover .hub-card-link span,
.hub-card:focus-visible .hub-card-link span {
  transform: translate(3px, -2px);
}

.hub-footer {
  width: min(1180px, calc(100% - 48px));
  min-height: 76px;
  margin: 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  border-top: 1px solid rgb(153 174 209 / 10%);
  color: #75839a;
  font-size: 0.7rem;
}

.hub-footer p {
  margin: 0;
}

.hub-footer-line {
  display: none;
}

.hub-footer-note {
  color: #58667b;
  font-size: 0.6rem;
  font-weight: 700;
  letter-spacing: 0.14em;
}

@keyframes hub-text-shine {
  to { background-position: -220% center; }
}

@keyframes hub-logo-pulse {
  50% { transform: scale(1.07); }
}

@keyframes hub-live-pulse {
  50% { opacity: 0.45; box-shadow: 0 0 4px rgb(255 83 110 / 40%); }
}

@keyframes hub-border-pulse {
  50% { box-shadow: inset 0 0 30px rgb(var(--card-accent) / 25%), 0 0 35px rgb(var(--card-accent) / 30%); }
}

@keyframes hub-card-enter {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (max-width: 900px) {
  .hub-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 580px) {
  .hub-header,
  .hub-container,
  .hub-footer {
    width: min(100% - 32px, 430px);
  }

  .hub-header {
    min-height: 88px;
  }

  .hub-logo {
    width: 44px;
    height: 44px;
  }

  .hub-brand-tagline {
    max-width: 220px;
    font-size: 0.57rem;
    letter-spacing: 0.08em;
  }

  .hub-header-label {
    display: none;
  }

  .hub-main {
    padding-top: 3.7rem;
    padding-bottom: 3.5rem;
  }

  .hub-hero {
    margin-bottom: 2rem;
  }

  .hub-hero h2 {
    font-size: clamp(2.5rem, 12vw, 3.7rem);
  }

  .hub-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.8rem;
  }

  .hub-card {
    min-height: 220px;
  }

  .hub-footer {
    min-height: 66px;
    justify-content: center;
  }

  .hub-footer-note {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    scroll-behavior: auto !important;
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}

.hub-document {
  height: 100%;
  overflow: hidden;
}

.hub-document body.hub-page {
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  display: block;
}

.hub-stage {
  position: relative;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  isolation: isolate;
}

.hub-stage::before {
  position: absolute;
  z-index: 0;
  inset: 0;
  background: radial-gradient(ellipse at center, rgb(64 89 149 / 12%), transparent 48%);
  content: "";
  pointer-events: none;
}

.hub-stage::after {
  position: absolute;
  z-index: 0;
  top: 50%;
  left: 50%;
  width: min(68vw, 820px);
  aspect-ratio: 1;
  border: 1px solid rgb(139 161 207 / 8%);
  border-radius: 50%;
  content: "";
  pointer-events: none;
  transform: translate(-50%, -50%);
}

.hub-center {
  position: absolute;
  z-index: 3;
  top: 50%;
  left: 50%;
  width: min(520px, 48vw);
  text-align: center;
  isolation: isolate;
  transform: translate(-50%, -50%);
}

.hub-center::before {
  position: absolute;
  z-index: -1;
  top: 50%;
  left: 50%;
  width: 135%;
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(63 116 190 / 17%), rgb(88 64 161 / 8%) 42%, transparent 72%);
  content: "";
  pointer-events: none;
  transform: translate(-50%, -50%);
}

.hub-center-kicker {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 1.25rem;
  color: #a7b5ca;
  font-size: clamp(0.58rem, 0.8vw, 0.7rem);
  font-weight: 750;
  letter-spacing: 0.2em;
}

.hub-center-kicker span {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--hub-cyan);
  box-shadow: 0 0 14px rgb(98 232 244 / 85%);
}

.hub-logo {
  width: 100%;
  height: auto;
  display: grid;
  justify-items: center;
  gap: 0.75rem;
  filter: none;
}

.hub-logo-mark {
  width: clamp(48px, 6vw, 72px);
  height: clamp(48px, 6vw, 72px);
  display: block;
  filter: drop-shadow(0 0 22px rgb(87 225 246 / 28%));
  animation: hub-logo-pulse 4s ease-in-out infinite;
}

.hub-logo-mark svg {
  display: block;
  width: 100%;
  height: 100%;
}

.hub-logo-name {
  width: fit-content;
  max-width: 100%;
  margin: 0;
  color: transparent;
  background: linear-gradient(105deg, #f8fbff 8%, #70edf7 38%, #b4a1ff 54%, #f8fbff 78%);
  background-size: 220% auto;
  background-clip: text;
  font-size: clamp(2rem, 4.5vw, 4rem);
  font-weight: 800;
  letter-spacing: -0.075em;
  line-height: 1.05;
  -webkit-background-clip: text;
  animation: hub-text-shine 7s linear infinite;
}

.hub-logo-tagline {
  margin: 0.8rem 0 0;
  color: #9ba8bc;
  font-size: clamp(0.66rem, 1vw, 0.82rem);
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.hub-logo-tagline span {
  padding: 0 0.25rem;
  color: var(--hub-cyan);
}

.hub-orbit {
  position: absolute;
  z-index: 2;
  inset: 0;
  display: block;
  width: auto;
  margin: 0;
  pointer-events: none;
}

.hub-orbit .hub-card {
  --card-width: clamp(172px, 16vw, 224px);
  --card-height: clamp(154px, 20vh, 178px);
  position: absolute;
  width: var(--card-width);
  height: var(--card-height);
  min-height: 0;
  padding: 0.9rem 1rem 0.85rem;
  pointer-events: auto;
  translate: var(--parallax-x, 0px) var(--parallax-y, 0px);
  animation: hub-orbit-entry 700ms cubic-bezier(0.2, 0.7, 0.2, 1) both;
}

.hub-orbit .hub-card:nth-child(1) {
  top: 7%;
  left: 18%;
  animation-delay: 50ms;
}

.hub-orbit .hub-card:nth-child(2) {
  top: 7%;
  right: 18%;
  animation-delay: 130ms;
}

.hub-orbit .hub-card:nth-child(3) {
  top: calc(50% - 5rem);
  left: 4%;
  animation-delay: 210ms;
}

.hub-orbit .hub-card:nth-child(4) {
  top: calc(50% - 5rem);
  right: 4%;
  animation-delay: 290ms;
}

.hub-orbit .hub-card:nth-child(5) {
  bottom: 7%;
  left: 18%;
  animation-delay: 370ms;
}

.hub-orbit .hub-card:nth-child(6) {
  right: 18%;
  bottom: 7%;
  animation-delay: 450ms;
}

.hub-orbit .hub-card-copy {
  gap: 0.25rem;
  margin-top: 0.65rem;
}

.hub-orbit .hub-card-kicker {
  display: none;
}

.hub-orbit .hub-card-title {
  font-size: 1.08rem;
}

.hub-orbit .hub-card-description {
  font-size: 0.72rem;
  line-height: 1.4;
}

.hub-orbit .hub-card-link {
  padding-top: 0.45rem;
  font-size: 0.68rem;
}

.hub-orbit .hub-card:active {
  transform: scale(0.97);
}

.hub-ripple {
  position: absolute;
  z-index: 0;
  width: 12px;
  height: 12px;
  border: 1px solid rgb(var(--card-accent) / 75%);
  border-radius: 50%;
  background: rgb(var(--card-accent) / 13%);
  pointer-events: none;
  transform: translate(-50%, -50%);
  animation: hub-ripple 600ms ease-out forwards;
}

@keyframes hub-orbit-entry {
  from { opacity: 0; scale: 0.72; }
  to { opacity: 1; scale: 1; }
}

@keyframes hub-ripple {
  to { width: 180px; height: 180px; opacity: 0; }
}

@media (max-height: 650px) and (min-width: 900px) {
  .hub-orbit .hub-card {
    --card-width: clamp(160px, 15vw, 190px);
    --card-height: clamp(126px, 27vh, 150px);
    padding: 0.7rem 0.8rem;
  }

  .hub-orbit .hub-card:nth-child(1),
  .hub-orbit .hub-card:nth-child(2) {
    top: 4%;
  }

  .hub-orbit .hub-card:nth-child(3),
  .hub-orbit .hub-card:nth-child(4) {
    top: calc(50% - 4rem);
  }

  .hub-orbit .hub-card:nth-child(5),
  .hub-orbit .hub-card:nth-child(6) {
    bottom: 4%;
  }

  .hub-logo-name {
    font-size: clamp(1.8rem, 4vw, 3rem);
  }
}

@media (max-width: 899px) {
  .hub-document {
    height: auto;
    overflow-x: hidden;
    overflow-y: auto;
  }

  .hub-document body.hub-page {
    height: auto;
    min-height: 100%;
    overflow: visible;
  }

  .hub-stage {
    height: auto;
    min-height: 100vh;
    min-height: 100svh;
    overflow: hidden;
    padding: 3rem 1.25rem 2rem;
  }

  .hub-stage::after {
    top: 11rem;
    width: min(92vw, 650px);
  }

  .hub-center {
    position: relative;
    top: auto;
    left: auto;
    width: min(100%, 520px);
    margin: 1.5rem auto 2.5rem;
    transform: none;
  }

  .hub-logo-name {
    font-size: clamp(2rem, 7vw, 3.2rem);
  }

  .hub-orbit {
    position: relative;
    inset: auto;
    width: min(100%, 680px);
    margin: 0 auto;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.85rem;
    pointer-events: auto;
  }

  .hub-orbit .hub-card,
  .hub-orbit .hub-card:nth-child(n) {
    position: relative;
    inset: auto;
    width: auto;
    height: auto;
    min-height: 160px;
    translate: none;
  }

  .hub-orbit .hub-card:nth-child(1) { animation-delay: 50ms; }
  .hub-orbit .hub-card:nth-child(2) { animation-delay: 100ms; }
  .hub-orbit .hub-card:nth-child(3) { animation-delay: 150ms; }
  .hub-orbit .hub-card:nth-child(4) { animation-delay: 200ms; }
  .hub-orbit .hub-card:nth-child(5) { animation-delay: 250ms; }
  .hub-orbit .hub-card:nth-child(6) { animation-delay: 300ms; }
}

@media (max-width: 540px) {
  .hub-stage {
    padding: 2.5rem 1rem 1.5rem;
  }

  .hub-center {
    margin-top: 0.5rem;
    margin-bottom: 2rem;
  }

  .hub-center-kicker {
    margin-bottom: 0.8rem;
  }

  .hub-logo-mark {
    width: 48px;
    height: 48px;
  }

  .hub-logo-name {
    font-size: clamp(1.85rem, 9vw, 2.6rem);
  }

  .hub-logo-tagline {
    font-size: 0.6rem;
    letter-spacing: 0.09em;
  }

  .hub-orbit {
    grid-template-columns: minmax(0, 1fr);
    max-width: 390px;
  }

  .hub-orbit .hub-card,
  .hub-orbit .hub-card:nth-child(n) {
    min-height: 145px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .hub-logo-mark {
    animation: none;
  }
}

.hub-page {
  color: #172554;
  background:
    radial-gradient(ellipse at 12% 9%, rgb(14 165 233 / 12%), transparent 34rem),
    radial-gradient(ellipse at 90% 35%, rgb(37 99 235 / 9%), transparent 38rem),
    #f4f7fb;
}

.hub-page::before {
  background-image:
    linear-gradient(rgb(37 99 235 / 5%) 1px, transparent 1px),
    linear-gradient(90deg, rgb(37 99 235 / 5%) 1px, transparent 1px);
}

.hub-ambient {
  background:
    radial-gradient(circle at 8% 82%, rgb(14 165 233 / 8%), transparent 23rem),
    radial-gradient(circle at 89% 78%, rgb(37 99 235 / 7%), transparent 27rem);
}

.hub-cursor-light {
  background: radial-gradient(
    560px circle at var(--hub-pointer-x, 50%) var(--hub-pointer-y, 45%),
    rgb(14 165 233 / 10%),
    transparent 74%
  );
}

.hub-pcb-layer {
  position: fixed;
  z-index: 0;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.72;
  pointer-events: none;
  mix-blend-mode: multiply;
}

.pcb-trace {
  stroke-dasharray: 1 1;
  stroke-dashoffset: 0;
}

.pcb-pulse {
  opacity: 0;
  stroke-dasharray: 0.045 0.955;
  stroke-dashoffset: 1;
}

.pcb-node {
  fill: #f4f7fb;
  stroke: #0ea5e9;
  stroke-width: 1.5;
  opacity: 0.75;
}

.pcb-pad {
  fill: #f4f7fb;
  stroke: #2563eb;
  stroke-width: 2;
}

.hub-stage::before {
  background: radial-gradient(ellipse at center, rgb(14 165 233 / 8%), transparent 48%);
}

.hub-stage::after {
  border-color: rgb(37 99 235 / 12%);
}

.hub-center-kicker {
  color: #334155;
}

.hub-logo-name {
  color: transparent;
  background-image: linear-gradient(105deg, #172554 5%, #0ea5e9 38%, #2563eb 56%, #4f46e5 72%, #172554 96%);
}

.hub-logo-tagline {
  color: #475569;
}

.hub-logo-tagline span {
  color: #0284c7;
}

.hub-card {
  border-color: rgb(37 99 235 / 30%);
  box-shadow: 0 14px 36px rgb(30 64 175 / 14%), 0 3px 9px rgb(15 23 42 / 10%);
}

.hub-card-streaming {
  border-color: rgb(14 165 233 / 62%);
  box-shadow: 0 0 30px rgb(14 165 233 / 16%), 0 14px 36px rgb(30 64 175 / 16%);
}

.hub-card:hover,
.hub-card:focus-visible {
  box-shadow: 0 20px 44px rgb(30 64 175 / 22%), 0 0 28px rgb(var(--card-accent) / 18%);
}

.hub-page.hub-boot-first .pcb-trace {
  stroke-dashoffset: 1;
  animation: hub-pcb-draw 1.15s cubic-bezier(0.2, 0.7, 0.2, 1) forwards;
}

.hub-page.hub-boot-first .pcb-trace:nth-child(2) { animation-delay: 80ms; }
.hub-page.hub-boot-first .pcb-trace:nth-child(3) { animation-delay: 160ms; }
.hub-page.hub-boot-first .pcb-trace:nth-child(4) { animation-delay: 240ms; }
.hub-page.hub-boot-first .pcb-trace:nth-child(5) { animation-delay: 320ms; }
.hub-page.hub-boot-first .pcb-trace:nth-child(6) { animation-delay: 400ms; }

.hub-page.hub-boot-first .pcb-pulse {
  animation: hub-pcb-pulse 2.8s linear infinite;
  animation-delay: 1.6s;
}

.hub-page.hub-boot-first .pcb-pulse-b { animation-delay: 2s; }
.hub-page.hub-boot-first .pcb-pulse-c { animation-delay: 2.35s; }
.hub-page.hub-boot-first .pcb-pulse-d { animation-delay: 2.7s; }

.hub-page.hub-boot-first .pcb-node {
  opacity: 0.15;
  animation: hub-pcb-node-on 360ms ease-out 1.1s forwards;
}

.hub-page.hub-boot-first .hub-center {
  animation: hub-logo-power 1s cubic-bezier(0.18, 0.7, 0.2, 1) 1.58s both;
}

.hub-page.hub-boot-first .hub-center::before {
  animation: hub-energy-halo 1.25s ease-out 1.55s both;
}

.hub-page.hub-boot-first .hub-logo-mark {
  animation: hub-logo-power-mark 900ms cubic-bezier(0.18, 0.7, 0.2, 1) 1.6s both;
}

.hub-page.hub-boot-first .hub-card {
  opacity: 0;
  animation: hub-card-power 620ms cubic-bezier(0.18, 0.7, 0.2, 1) both;
}

.hub-page.hub-boot-first .hub-card:nth-child(1) { animation-delay: 2.65s; }
.hub-page.hub-boot-first .hub-card:nth-child(2) { animation-delay: 2.82s; }
.hub-page.hub-boot-first .hub-card:nth-child(3) { animation-delay: 2.99s; }
.hub-page.hub-boot-first .hub-card:nth-child(4) { animation-delay: 3.16s; }
.hub-page.hub-boot-first .hub-card:nth-child(5) { animation-delay: 3.33s; }
.hub-page.hub-boot-first .hub-card:nth-child(6) { animation-delay: 3.5s; }

.hub-page.hub-boot-return .pcb-trace {
  stroke-dasharray: none;
  stroke-dashoffset: 0;
}

.hub-page.hub-boot-return .pcb-pulse {
  animation: hub-pcb-pulse 2.8s linear infinite;
  animation-delay: 120ms;
}

.hub-page.hub-boot-return .hub-center {
  animation: hub-logo-power 420ms ease-out both;
}

.hub-page.hub-boot-return .hub-card {
  animation: hub-card-power 400ms ease-out both;
}

.hub-page.hub-boot-return .hub-card:nth-child(1) { animation-delay: 30ms; }
.hub-page.hub-boot-return .hub-card:nth-child(2) { animation-delay: 70ms; }
.hub-page.hub-boot-return .hub-card:nth-child(3) { animation-delay: 110ms; }
.hub-page.hub-boot-return .hub-card:nth-child(4) { animation-delay: 150ms; }
.hub-page.hub-boot-return .hub-card:nth-child(5) { animation-delay: 190ms; }
.hub-page.hub-boot-return .hub-card:nth-child(6) { animation-delay: 230ms; }

@keyframes hub-pcb-draw {
  to { stroke-dashoffset: 0; }
}

@keyframes hub-pcb-pulse {
  0% { opacity: 0; stroke-dashoffset: 1; }
  8% { opacity: 0.95; }
  92% { opacity: 0.95; }
  100% { opacity: 0; stroke-dashoffset: 0; }
}

@keyframes hub-pcb-node-on {
  to { opacity: 0.85; }
}

@keyframes hub-logo-power {
  0% { opacity: 0.25; filter: drop-shadow(0 0 0 rgb(14 165 233 / 0%)); }
  58% { opacity: 1; filter: drop-shadow(0 0 34px rgb(14 165 233 / 56%)); }
  100% { opacity: 1; filter: drop-shadow(0 0 12px rgb(14 165 233 / 20%)); }
}

@keyframes hub-energy-halo {
  0% { opacity: 0.15; scale: 0.72; }
  55% { opacity: 1; scale: 1.16; }
  100% { opacity: 0.72; scale: 1; }
}

@keyframes hub-logo-power-mark {
  0% { scale: 0.75; filter: drop-shadow(0 0 0 rgb(14 165 233 / 0%)); }
  55% { scale: 1.12; filter: drop-shadow(0 0 32px rgb(14 165 233 / 88%)); }
  100% { scale: 1; filter: drop-shadow(0 0 16px rgb(14 165 233 / 35%)); }
}

@keyframes hub-card-power {
  0% { opacity: 0; scale: 0.76; filter: brightness(0.65); }
  62% { opacity: 1; scale: 1.045; filter: brightness(1.65); }
  100% { opacity: 1; scale: 1; filter: brightness(1); }
}

@media (prefers-reduced-motion: reduce) {
  .hub-pcb-layer .pcb-trace {
    stroke-dasharray: none;
    stroke-dashoffset: 0;
  }

  .hub-pcb-layer .pcb-pulse {
    display: none;
  }

  .hub-page.hub-boot-first .hub-center,
  .hub-page.hub-boot-first .hub-card,
  .hub-page.hub-boot-first .hub-logo-mark,
  .hub-page.hub-boot-return .hub-center,
  .hub-page.hub-boot-return .hub-card {
    animation: none;
    opacity: 1;
    scale: 1;
    filter: none;
  }
}
```

### assets/js/hub.js
```js
(() => {
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const root = document.documentElement;
  const body = document.body;
  const cards = [...document.querySelectorAll(".hub-card")];
  let bootComplete = false;

  try {
    bootComplete = window.localStorage.getItem("cb_boot_done") === "1";
  } catch {
    bootComplete = false;
  }

  if (!reducedMotion) {
    body.classList.add(bootComplete ? "hub-boot-return" : "hub-boot-first");
    if (!bootComplete) {
      window.setTimeout(() => {
        try {
          window.localStorage.setItem("cb_boot_done", "1");
        } catch {
          return;
        }
      }, 4250);
    }
  }

  if (!reducedMotion && finePointer) {
    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight * 0.45;
    let currentX = targetX;
    let currentY = targetY;
    let targetDriftX = 0;
    let targetDriftY = 0;
    let currentDriftX = 0;
    let currentDriftY = 0;
    let frame = 0;

    function animatePointer() {
      currentX += (targetX - currentX) * 0.14;
      currentY += (targetY - currentY) * 0.14;
      currentDriftX += (targetDriftX - currentDriftX) * 0.1;
      currentDriftY += (targetDriftY - currentDriftY) * 0.1;
      root.style.setProperty("--hub-pointer-x", `${currentX}px`);
      root.style.setProperty("--hub-pointer-y", `${currentY}px`);

      cards.forEach((card, index) => {
        const distance = 5 + (index % 3) * 1.5;
        const direction = index % 2 === 0 ? 1 : -1;
        card.style.setProperty("--parallax-x", `${currentDriftX * distance * direction}px`);
        card.style.setProperty("--parallax-y", `${currentDriftY * distance}px`);
      });

      if (
        Math.abs(targetX - currentX) > 0.5 ||
        Math.abs(targetY - currentY) > 0.5 ||
        Math.abs(targetDriftX - currentDriftX) > 0.005 ||
        Math.abs(targetDriftY - currentDriftY) > 0.005
      ) {
        frame = window.requestAnimationFrame(animatePointer);
      } else {
        frame = 0;
      }
    }

    document.addEventListener("mousemove", (event) => {
      targetX = event.clientX;
      targetY = event.clientY;
      targetDriftX = (event.clientX / window.innerWidth - 0.5) * 2;
      targetDriftY = (event.clientY / window.innerHeight - 0.5) * 2;
      if (!frame) frame = window.requestAnimationFrame(animatePointer);
    }, { passive: true });

    cards.forEach((card) => {
      card.addEventListener("pointermove", (event) => {
        const bounds = card.getBoundingClientRect();
        card.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
        card.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
      }, { passive: true });
    });
  }

  if (reducedMotion) return;

  cards.forEach((card) => {
    card.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const bounds = card.getBoundingClientRect();
      const ripple = document.createElement("span");
      ripple.className = "hub-ripple";
      ripple.style.left = `${event.clientX - bounds.left}px`;
      ripple.style.top = `${event.clientY - bounds.top}px`;
      card.append(ripple);
      window.setTimeout(() => ripple.remove(), 650);
    });
  });
})();
```

## 4. Frontend - Streaming

### streaming/index.html
```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#10151f">
    <title>Streaming | Corporaciones CB</title>
    <link rel="stylesheet" href="../assets/css/streaming.css">
    <script src="../assets/js/streaming.js" defer></script>
  </head>
  <body>
    <header class="channel-header">
      <div class="header-content">
        <a class="channel-name" href="../index.html">Corporaciones CB</a>
        <span id="stream-status" class="stream-status" aria-label="Estado de la transmisión: sin conexión" aria-live="polite">
          ⚫ OFFLINE
        </span>
      </div>
    </header>

    <main class="stream-layout">
      <section class="broadcast" aria-labelledby="broadcast-title">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Canal oficial</p>
            <h1 id="broadcast-title">Streaming en vivo</h1>
          </div>
        </div>
        <p id="viewer-count" class="viewer-count" aria-live="polite" hidden></p>

        <div id="player" class="player player-embed" aria-label="Reproductor de transmisión">
          <iframe
            id="owncast-player"
            title="Transmisión en vivo de Corporaciones CB"
            allow="autoplay; fullscreen; picture-in-picture"
            allowfullscreen
          ></iframe>
        </div>
      </section>

      <section class="chat" aria-labelledby="chat-title">
        <h2 id="chat-title">Chat en vivo</h2>
        <div class="chat-placeholder" aria-live="polite">
          <p>El chat estará disponible cuando haya una transmisión activa.</p>
        </div>
      </section>

      <a class="home-link" href="../index.html">Volver al inicio</a>
    </main>
  </body>
</html>
```

### streaming/panel.html
```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#10151f">
    <title>Panel de streaming | Corporaciones CB</title>
    <link rel="stylesheet" href="../assets/css/streaming.css">
    <script src="../assets/js/panel.js" defer></script>
  </head>
  <body>
    <header class="channel-header">
      <div class="header-content">
        <a class="channel-name" href="../index.html">Corporaciones CB</a>
        <span class="panel-label">Panel de creador</span>
      </div>
    </header>

    <main class="panel-layout">
      <div class="panel-heading">
        <p class="eyebrow">Administración</p>
        <h1>Panel de streaming</h1>
        <p class="panel-intro">Control del canal y sus destinos de transmisión.</p>
        <p id="admin-login-notice" class="copy-status" role="status" aria-live="polite" hidden>
          Inicia sesión como admin para guardar la clave.
          <a href="../admin/login.html">Iniciar sesión</a>
        </p>
      </div>

      <div class="panel-grid">
        <section class="panel-card" aria-labelledby="status-title">
          <h2 id="status-title">Estado</h2>
          <dl class="status-details">
            <div class="status-item">
              <dt>Transmisión</dt>
              <dd><span id="stream-status" class="stream-status" aria-label="Estado de la transmisión: sin conexión" aria-live="polite">⚫ SIN CONEXIÓN</span></dd>
            </div>
            <div class="status-item">
              <dt>Espectadores</dt>
              <dd id="viewer-count">PENDIENTE</dd>
            </div>
          </dl>
          <p class="copy-status" id="status-message" role="status" aria-live="polite"></p>
        </section>

        <section class="panel-card" aria-labelledby="stream-key-title">
          <h2 id="stream-key-title">Clave de transmisión</h2>
          <label class="field-label" for="stream-key">Clave de transmisión</label>
          <div class="stream-key-control">
            <input id="stream-key" name="stream-key" type="password"
              placeholder="PENDIENTE" autocomplete="new-password">
            <button class="copy-button" id="copy-stream-key" type="button">Copiar</button>
            <button class="copy-button" id="save-stream-key" type="button">Guardar key</button>
          </div>
          <p class="copy-status" id="copy-status" role="status" aria-live="polite"></p>
          <p class="copy-status" id="save-key-status" role="status" aria-live="polite"></p>
        </section>

        <section class="panel-card" aria-labelledby="destinations-title">
          <h2 id="destinations-title">Destinos</h2>
          <fieldset class="destination-list">
            <legend>Plataformas de transmisión</legend>
            <label class="destination-option">
              <input type="checkbox" name="destination-owncast">
              <span>Owncast <span class="destination-description">(sitio propio)</span></span>
            </label>
            <label class="destination-option">
              <input type="checkbox" name="destination-youtube">
              <span>YouTube</span>
            </label>
            <label class="destination-option">
              <input type="checkbox" name="destination-twitch">
              <span>Twitch</span>
            </label>
          </fieldset>
          <p class="copy-status" id="destination-message" role="status" aria-live="polite"></p>
        </section>

        <section class="panel-card" aria-labelledby="recordings-title">
          <h2 id="recordings-title">Grabaciones</h2>
          <p class="recordings-empty">Sin grabaciones</p>
        </section>
      </div>

      <a class="home-link" href="../index.html">Volver al inicio</a>
    </main>
  </body>
</html>
```

### assets/css/streaming.css
```css
:root {
  color-scheme: dark;
  --color-background: #10151f;
  --color-surface: #1a2230;
  --color-border: #303b4d;
  --color-text: #f3f4f6;
  --color-muted: #aeb9c9;
  --color-accent: #93c5fd;
  --color-offline: #aeb9c9;
}

* {
  box-sizing: border-box;
}

body {
  min-height: 100vh;
  margin: 0;
  background: var(--color-background);
  color: var(--color-text);
  font-family: Arial, sans-serif;
}

.channel-header {
  border-bottom: 1px solid var(--color-border);
  background: var(--color-surface);
}

.header-content {
  width: min(1200px, 100%);
  min-height: 76px;
  margin: 0 auto;
  padding: 1rem 1.5rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.channel-name {
  color: var(--color-text);
  font-size: 1.2rem;
  font-weight: 700;
  text-decoration: none;
}

.stream-status {
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 999px;
  color: var(--color-offline);
  font-size: 0.85rem;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.stream-status.is-live {
  border-color: #f87171;
  color: #fca5a5;
}

.stream-layout {
  width: min(1200px, 100%);
  margin: 0 auto;
  padding: 2.5rem 1.5rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: 1.5rem;
}

.broadcast,
.chat {
  min-width: 0;
}

.section-heading {
  margin-bottom: 1rem;
}

.eyebrow {
  margin: 0 0 0.4rem;
  color: var(--color-accent);
  font-size: 0.8rem;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

h1,
h2 {
  margin: 0;
}

h1 {
  font-size: clamp(1.6rem, 4vw, 2rem);
}

h2 {
  margin-bottom: 1rem;
  font-size: 1.2rem;
}

.player {
  aspect-ratio: 16 / 9;
  display: grid;
  place-items: center;
  padding: 1.5rem;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: #080b11;
  color: var(--color-muted);
  text-align: center;
}

.player p {
  margin: 0;
}

.player-embed {
  overflow: hidden;
  padding: 0;
}

.player-embed iframe {
  width: 100%;
  height: 100%;
  border: 0;
  display: block;
}

.viewer-count {
  margin: 0 0 1rem;
  color: var(--color-muted);
  font-size: 0.9rem;
}

.chat {
  padding: 1.25rem;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
}

.chat-placeholder {
  min-height: 260px;
  display: grid;
  place-items: center;
  padding: 1rem;
  border: 1px dashed var(--color-border);
  border-radius: 8px;
  color: var(--color-muted);
  text-align: center;
  line-height: 1.5;
}

.chat-placeholder p {
  margin: 0;
}

.panel-label {
  color: var(--color-muted);
  font-size: 0.9rem;
}

.panel-layout {
  width: min(1100px, 100%);
  margin: 0 auto;
  padding: 2.5rem 1.5rem;
}

.panel-heading {
  margin-bottom: 1.5rem;
}

.panel-intro {
  margin: 0.6rem 0 0;
  color: var(--color-muted);
  line-height: 1.5;
}

.panel-grid {
  margin-bottom: 1.5rem;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;
}

.panel-card {
  min-width: 0;
  padding: 1.25rem;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-surface);
}

.panel-card h2 {
  margin-bottom: 1.25rem;
}

.status-details {
  margin: 0;
  display: grid;
  gap: 1rem;
}

.status-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.status-item dt {
  color: var(--color-muted);
}

.status-item dd {
  margin: 0;
  font-weight: 700;
}

.field-label,
.destination-list legend {
  display: block;
  margin-bottom: 0.6rem;
  color: var(--color-muted);
  font-size: 0.9rem;
}

.stream-key-control {
  display: flex;
  gap: 0.5rem;
}

.stream-key-control input {
  width: 100%;
  min-width: 0;
  padding: 0.7rem 0.8rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  background: var(--color-background);
  color: var(--color-text);
  font: inherit;
}

.copy-button {
  padding: 0.7rem 1rem;
  border: 1px solid var(--color-accent);
  border-radius: 6px;
  background: transparent;
  color: var(--color-accent);
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.copy-button:hover,
.copy-button:focus-visible {
  background: rgb(147 197 253 / 12%);
}

.copy-button:focus-visible,
.destination-option input:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 3px;
}

.copy-status {
  min-height: 1.25em;
  margin: 0.6rem 0 0;
  color: var(--color-muted);
  font-size: 0.9rem;
}

.destination-list {
  margin: 0;
  padding: 0;
  border: 0;
}

.destination-list legend {
  padding: 0;
}

.destination-option {
  min-height: 2.5rem;
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.destination-option input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--color-accent);
}

.destination-description {
  color: var(--color-muted);
}

.recordings-empty {
  margin: 0;
  padding: 1rem;
  border: 1px dashed var(--color-border);
  border-radius: 8px;
  color: var(--color-muted);
  text-align: center;
}

.home-link {
  width: fit-content;
  color: var(--color-accent);
  text-decoration: none;
}

.home-link:hover,
.home-link:focus-visible,
.channel-name:hover,
.channel-name:focus-visible {
  text-decoration: underline;
}

.home-link:focus-visible,
.channel-name:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 4px;
}

@media (max-width: 760px) {
  .stream-layout {
    grid-template-columns: 1fr;
    padding-top: 1.75rem;
  }

  .chat-placeholder {
    min-height: 180px;
  }

  .panel-layout {
    padding-top: 1.75rem;
  }
}

@media (max-width: 480px) {
  .header-content {
    align-items: flex-start;
    flex-direction: column;
  }

  .panel-grid {
    grid-template-columns: 1fr;
  }

  .stream-key-control {
    align-items: stretch;
    flex-direction: column;
  }
}
```

### assets/js/streaming.js
```js
const statusBadge = document.querySelector("#stream-status");
const viewerCount = document.querySelector("#viewer-count");
const player = document.querySelector("#owncast-player");

async function updateStreamStatus() {
  try {
    const response = await fetch("/api/stream/status");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const status = await response.json();
    const isOnline = status.online === true;

    if (typeof status.embedUrl === "string" && player.src !== status.embedUrl) {
      player.src = status.embedUrl;
    }

    statusBadge.textContent = isOnline ? "🔴 EN VIVO" : "⚫ OFFLINE";
    statusBadge.setAttribute(
      "aria-label",
      `Estado de la transmisión: ${isOnline ? "en vivo" : "sin conexión"}`,
    );
    statusBadge.classList.toggle("is-live", isOnline);

    if (Number.isFinite(status.viewers)) {
      viewerCount.textContent = `${status.viewers} espectadores`;
      viewerCount.hidden = false;
    } else {
      viewerCount.hidden = true;
    }
  } catch (error) {
    console.error("No se pudo consultar el estado de la transmisión:", error);
  }
}

updateStreamStatus();
window.setInterval(updateStreamStatus, 15000);
```

### assets/js/panel.js
```js
const streamKeyInput = document.querySelector("#stream-key");
const copyButton = document.querySelector("#copy-stream-key");
const saveKeyButton = document.querySelector("#save-stream-key");
const copyStatus = document.querySelector("#copy-status");
const saveKeyStatus = document.querySelector("#save-key-status");
const statusBadge = document.querySelector("#stream-status");
const viewerCount = document.querySelector("#viewer-count");
const statusMessage = document.querySelector("#status-message");
const destinationMessage = document.querySelector("#destination-message");
const destinationInputs = document.querySelectorAll(".destination-list input[type='checkbox']");
const destinationsStorageKey = "corporaciones-cb-destinos-streaming";
const authTokenStorageKey = "token";
const adminLoginNotice = document.querySelector("#admin-login-notice");

let sessionUser;
try {
  sessionUser = JSON.parse(localStorage.getItem("user") || "null");
} catch {
  sessionUser = null;
}
const isAdmin = Boolean(
  localStorage.getItem(authTokenStorageKey) &&
  sessionUser &&
  sessionUser.role === "admin",
);
adminLoginNotice.hidden = isAdmin;
if (!isAdmin) saveKeyButton.disabled = true;

async function updateStreamStatus() {
  try {
    const token = localStorage.getItem(authTokenStorageKey);
    const headers = token ? { Authorization: `Bearer ${token}` } : {};
    const response = await fetch("/api/stream/status", { headers, cache: "no-store" });
    if (response.status === 401) {
      statusMessage.textContent = "Sesión requerida.";
      return;
    }
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const status = await response.json();
    const isOnline = status.online === true;
    statusBadge.textContent = isOnline ? "🔴 EN VIVO" : "⚫ SIN CONEXIÓN";
    statusBadge.setAttribute(
      "aria-label",
      `Estado de la transmisión: ${isOnline ? "en vivo" : "sin conexión"}`,
    );
    statusBadge.classList.toggle("is-live", isOnline);
    viewerCount.textContent = Number.isFinite(status.viewers)
      ? String(status.viewers)
      : "No disponible";
    streamKeyInput.placeholder = status.hasKey === true
      ? (status.streamKeyMasked ? `••••${status.streamKeyMasked}` : "Clave guardada")
      : "PENDIENTE";
    statusMessage.textContent = "";
  } catch (error) {
    statusMessage.textContent = "No se pudo actualizar el estado del canal. Inténtalo de nuevo.";
    console.error("Error al consultar el estado del streaming:", error);
  }
}

function loadDestinations() {
  try {
    const savedDestinations = localStorage.getItem(destinationsStorageKey);
    if (savedDestinations) {
      const selection = JSON.parse(savedDestinations);
      if (!selection || typeof selection !== "object" || Array.isArray(selection)) {
        throw new Error("Formato de destinos guardados no válido");
      }
      destinationInputs.forEach((input) => {
        input.checked = selection[input.name] === true;
      });
    }
  } catch (error) {
    destinationMessage.textContent = "No se pudo cargar la selección guardada.";
    console.error("Error al cargar los destinos guardados:", error);
  }
}

function saveDestinations() {
  try {
    const selection = {};
    destinationInputs.forEach((input) => {
      selection[input.name] = input.checked;
    });
    localStorage.setItem(destinationsStorageKey, JSON.stringify(selection));
    destinationMessage.textContent = "Selección guardada en este navegador.";
  } catch (error) {
    destinationMessage.textContent = "No se pudo guardar la selección en este navegador.";
    console.error("Error al guardar los destinos:", error);
  }
}

loadDestinations();
destinationInputs.forEach((input) => input.addEventListener("change", saveDestinations));
updateStreamStatus();
window.setInterval(updateStreamStatus, 15000);

copyButton.addEventListener("click", async () => {
  const key = streamKeyInput.value.trim();
  if (!key) {
    copyStatus.textContent = "Escribe la clave para copiarla; no se copia la versión enmascarada.";
    return;
  }
  try {
    await navigator.clipboard.writeText(key);
    copyStatus.textContent = "Clave copiada.";
  } catch (error) {
    copyStatus.textContent = "No se pudo copiar la clave desde este navegador.";
    console.error("Error al copiar la clave de transmisión:", error);
  }
});

saveKeyButton.addEventListener("click", async () => {
  const key = streamKeyInput.value.trim();
  if (!key) {
    saveKeyStatus.textContent = "Escribe una clave antes de guardarla.";
    return;
  }

  saveKeyButton.disabled = true;
  try {
    const token = localStorage.getItem(authTokenStorageKey);
    if (!token) {
      saveKeyStatus.textContent = "Sesión requerida. Inicia sesión para guardar la clave.";
      return;
    }

    const response = await fetch("/api/stream/key", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ key }),
    });
    const data = await response.json();
    if (response.status === 401) {
      saveKeyStatus.textContent = "Sesión requerida. Inicia sesión para guardar la clave.";
      return;
    }
    if (response.status === 403) {
      saveKeyStatus.textContent = "Se requieren permisos de administrador.";
      return;
    }
    if (!response.ok) {
      throw new Error(data.message || "No se pudo guardar la clave.");
    }

    streamKeyInput.value = "";
    saveKeyStatus.textContent = "✅ Clave guardada.";
    copyStatus.textContent = "";
    await updateStreamStatus();
  } catch (error) {
    saveKeyStatus.textContent = "No se pudo guardar la clave. Revisa la conexión e inténtalo de nuevo.";
    console.error("Error al guardar la clave de streaming.");
  } finally {
    saveKeyButton.disabled = false;
  }
});
```

## 5. Frontend - Admin

### admin/login.html
```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#0b1120">
    <title>Iniciar sesión — Corporaciones CB</title>
    <link rel="stylesheet" href="../assets/css/style.css">
    <script src="../assets/js/admin-auth.js" defer></script>
  </head>
  <body class="accounts-page">
    <header class="site-header">
      <div class="header-content">
        <h1>Administración — Corporaciones CB</h1>
      </div>
    </header>

    <main class="accounts-main">
      <section class="accounts-form-section" aria-labelledby="admin-login-title">
        <h2 id="admin-login-title">Iniciar sesión como administrador</h2>
        <form id="admin-login-form" class="accounts-form">
          <label class="account-field">
            Correo electrónico
            <input name="email" type="email" autocomplete="username" required>
          </label>
          <label class="account-field">
            Contraseña
            <input name="password" type="password" autocomplete="current-password" required>
          </label>
          <button class="accounts-button" type="submit">Iniciar sesión</button>
        </form>
        <p id="admin-login-message" class="accounts-message" role="status" aria-live="polite"></p>
        <a href="../index.html">Volver al HUB</a>
      </section>
    </main>
  </body>
</html>
```

### admin/cuentas.html
```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#0b1120">
    <title>Cuentas y accesos — Corporaciones CB</title>
    <link rel="stylesheet" href="../assets/css/style.css">
    <script src="../assets/js/cuentas.js" defer></script>
  </head>
  <body class="accounts-page">
    <header class="site-header">
      <div class="header-content accounts-header">
        <h1>Cuentas y accesos — Corporaciones CB</h1>
        <a class="accounts-back" href="./index.html">Volver al panel</a>
      </div>
    </header>

    <main class="accounts-main">
      <p class="accounts-warning" role="note">⚠️ Página solo para localhost. Las keys se guardan en el backend (MongoDB), nunca en el HTML.</p>
      <p id="accounts-login-notice" class="accounts-warning" role="status" aria-live="polite" hidden>
        Inicia sesión como admin para consultar y guardar cuentas.
        <a href="./login.html">Iniciar sesión</a>
      </p>

      <div class="accounts-toolbar">
        <label class="accounts-search" for="account-search">
          Buscar por nombre o servicio
          <input id="account-search" type="search" placeholder="Ej.: GitHub, Railway, YouTube">
        </label>
        <div class="accounts-actions">
          <button class="accounts-button" id="export-accounts" type="button">Exportar JSON</button>
          <button class="accounts-button" id="choose-import" type="button">Importar JSON</button>
          <input id="import-accounts" type="file" accept="application/json,.json" hidden>
        </div>
      </div>

      <p id="accounts-message" class="accounts-message" role="status" aria-live="polite"></p>
      <section aria-labelledby="required-services-title">
        <h2 id="required-services-title">Faltan por registrar</h2>
        <p id="required-services-summary" role="status" aria-live="polite">Verificando cuentas...</p>
        <ul id="required-services-list"></ul>
      </section>
      <div id="account-groups" class="account-groups"></div>
      <p id="accounts-empty" class="accounts-empty" hidden>No hay cuentas que coincidan con la búsqueda.</p>

      <section class="accounts-form-section" aria-labelledby="add-account-title">
        <h2 id="add-account-title">Añadir cuenta personalizada</h2>
        <form id="add-account-form" class="accounts-form">
          <label class="account-field">
            Nombre
            <input name="name" type="text" maxlength="100" required>
          </label>
          <label class="account-field">
            Categoría
            <select name="category" required>
              <option value="Infraestructura">Infraestructura</option>
              <option value="Streaming">Streaming</option>
              <option value="Grabación/edición">Grabación/edición</option>
              <option value="Consola">Consola</option>
              <option value="Dominio/otros" selected>Dominio/otros</option>
            </select>
          </label>
          <label class="account-field">
            URL oficial
            <input name="url" type="url" placeholder="https://ejemplo.com" maxlength="2048" required>
          </label>
          <label class="account-field">
            Usuario o correo
            <input name="username" type="text" maxlength="200" autocomplete="off">
          </label>
          <label class="account-field">
            Nota
            <textarea name="note" rows="3" maxlength="1000" placeholder="No incluyas contraseñas ni claves"></textarea>
          </label>
          <button class="accounts-button" type="submit">Añadir cuenta</button>
        </form>
      </section>
    </main>
  </body>
</html>
```

## 6. Scripts

### scripts/setup-local.ps1
```powershell
param(
  [Parameter(Mandatory = $true)]
  [ValidateNotNullOrEmpty()]
  [string]$Email,

  [Parameter(Mandatory = $true)]
  [ValidateNotNullOrEmpty()]
  [string]$Password
)

$ErrorActionPreference = 'Stop'
$baseUrl = 'http://localhost:3000'
$results = [ordered]@{
  Salud = 'NO PROBADO'
  Registro = 'NO PROBADO'
  Admin = 'NO PROBADO'
  Login = 'NO PROBADO'
  Perfil = 'NO PROBADO'
  Cuentas = 'NO PROBADO'
  Owncast = 'NO PROBADO'
}
$token = $null

function Invoke-JsonApi {
  param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('GET', 'POST')]
    [string]$Method,
    [Parameter(Mandatory = $true)]
    [string]$Path,
    [object]$Body,
    [string]$Token
  )

  $request = @{
    Method = $Method
    Uri = "$baseUrl$Path"
    ErrorAction = 'Stop'
  }
  if ($PSBoundParameters.ContainsKey('Body')) {
    $request.ContentType = 'application/json'
    $request.Body = ConvertTo-Json -InputObject $Body -Depth 10 -Compress
  }
  if ($Token) {
    $request.Headers = @{ Authorization = "Bearer $Token" }
  }
  return Invoke-RestMethod @request
}

function Show-Summary {
  Write-Host ''
  Write-Host 'Resumen de comprobaciones:'
  foreach ($name in $results.Keys) {
    Write-Host "$($results[$name]) - $name"
  }
}

try {
  $null = Invoke-JsonApi -Method GET -Path '/api/health'
  $results.Salud = 'OK'
} catch {
  $results.Salud = 'FALLO'
  Show-Summary
  exit 1
}

try {
  $null = Invoke-JsonApi -Method POST -Path '/api/auth/register' -Body @{
    name = $Email
    email = $Email
    password = $Password
  }
  $results.Registro = 'OK (usuario creado)'
} catch {
  $registerMessage = ''
  try {
    $registerMessage = ($_.ErrorDetails.Message | ConvertFrom-Json).message
  } catch {
    $registerMessage = ''
  }
  if ($registerMessage -eq 'El email ya está registrado') {
    $results.Registro = 'OK (usuario ya existía)'
  } else {
    $results.Registro = 'FALLO'
  }
}

try {
  $promotion = Invoke-JsonApi -Method POST -Path '/api/auth/make-admin' -Body @{
    email = $Email
  }
  if ($promotion.ok -eq $true) {
    $results.Admin = 'OK'
  } else {
    $results.Admin = 'FALLO'
  }
} catch {
  $results.Admin = 'FALLO'
}

try {
  $login = Invoke-JsonApi -Method POST -Path '/api/auth/login' -Body @{
    email = $Email
    password = $Password
  }
  if ($login.token -and $login.user.role -eq 'admin') {
    $token = $login.token
    $results.Login = 'OK'
    Write-Host ''
    Write-Host 'Token JWT (se muestra solo en esta consola; no se guarda en archivo):'
    Write-Host $token
  } else {
    $results.Login = 'FALLO (la cuenta no tiene rol admin)'
  }
} catch {
  $results.Login = 'FALLO'
}

if ($token) {
  try {
    $user = Invoke-JsonApi -Method GET -Path '/api/auth/me' -Token $token
    if ($user.role -eq 'admin' -and
        $user.PSObject.Properties.Name -notcontains 'password') {
      $results.Perfil = 'OK'
    } else {
      $results.Perfil = 'FALLO'
    }
  } catch {
    $results.Perfil = 'FALLO'
  }

  try {
    $accounts = Invoke-JsonApi -Method GET -Path '/api/cuentas' -Token $token
    $results.Cuentas = 'OK'
    Write-Host "Cuentas recibidas: $(@($accounts).Count)"
  } catch {
    $results.Cuentas = 'FALLO'
  }

  try {
    $stream = Invoke-JsonApi -Method GET -Path '/api/stream/status' -Token $token
    if ($stream.error -eq 'owncast_unreachable') {
      $results.Owncast = 'FALLO (owncast_unreachable)'
    } else {
      $results.Owncast = 'OK'
    }
    Write-Host "Streaming: online=$($stream.online), viewers=$($stream.viewers)"
  } catch {
    $results.Owncast = 'FALLO'
  }
}

Show-Summary
if (@($results.Values | Where-Object { $_ -like 'FALLO*' -or $_ -eq 'NO PROBADO' }).Count -gt 0) {
  exit 1
}
exit 0
```

### scripts/check-owncast.ps1
```powershell
$ErrorActionPreference = 'Stop'
$envPath = Join-Path $PSScriptRoot '..\.env'
if (-not (Test-Path $envPath)) {
  Write-Output 'FALLO: no se encontró .env.'
  exit 1
}

$owncastLine = [System.IO.File]::ReadAllLines($envPath) |
  Where-Object { $_ -match '^\s*OWNCAST_URL\s*=' } |
  Select-Object -First 1
if (-not $owncastLine) {
  Write-Output 'FALLO: falta OWNCAST_URL en .env.'
  exit 1
}

$owncastUrl = $owncastLine.Substring($owncastLine.IndexOf('=') + 1).Trim().Trim('"').Trim("'").TrimEnd('/')
if (-not [Uri]::IsWellFormedUriString($owncastUrl, [UriKind]::Absolute)) {
  Write-Output 'FALLO: OWNCAST_URL no es una URL absoluta válida.'
  exit 1
}

$statusCode = 0
$content = ''
try {
  $response = Invoke-WebRequest -UseBasicParsing -Uri "$owncastUrl/api/status" -TimeoutSec 10
  $statusCode = [int]$response.StatusCode
  $content = [string]$response.Content
} catch {
  $webResponse = $_.Exception.Response
  if (-not $webResponse) {
    Write-Output "FALLO de conexión: $($_.Exception.GetType().Name)"
    exit 1
  }

  $statusCode = [int]$webResponse.StatusCode
  if ($webResponse.PSObject.Methods.Name -contains 'GetResponseStream') {
    $reader = New-Object System.IO.StreamReader($webResponse.GetResponseStream())
    try {
      $content = $reader.ReadToEnd()
    } finally {
      $reader.Dispose()
    }
  } elseif ($webResponse.Content) {
    $content = $webResponse.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  }
}

$previewLength = [Math]::Min(200, $content.Length)
Write-Output "HTTP: $statusCode"
Write-Output "Respuesta (primeros $previewLength caracteres):"
Write-Output $content.Substring(0, $previewLength)
if ($statusCode -lt 200 -or $statusCode -ge 300) {
  exit 1
}
exit 0
```

## 7. Búsqueda de PCB/boot

Búsqueda case-insensitive de `pcb`, `boot`, `power-on`, `trace`, `circuit`, `secuencia` y `encendido` en `index.html`, `assets/css/*.css` y `assets/js/*.js`:

- `index.html`: líneas 14, 16, 17, 18, 19, 20, 21, 22, 23, 25, 26, 27, 28, 29, 31, 32, 33, 34, 35, 36, 37, 41.
- `assets/css/hub.css`: líneas 966, 977, 982, 988, 995, 1041, 1043, 1046, 1047, 1048, 1049, 1050, 1052, 1053, 1057, 1058, 1059, 1061, 1063, 1066, 1070, 1074, 1078, 1083, 1084, 1085, 1086, 1087, 1088, 1090, 1095, 1096, 1100, 1104, 1108, 1109, 1110, 1111, 1112, 1113, 1115, 1119, 1126, 1155, 1160, 1164, 1165, 1166, 1167, 1168.
- `assets/js/hub.js`: líneas 7, 10, 12, 16, 17, 20.

## 8. Observaciones

- Se excluyó `.env` del árbol y no se copiaron valores de configuración; también se omitieron del árbol archivos que coincidieran con detectores de credenciales literales.
- `package.json` inicia la aplicación con `node backend/server.js`; su campo `main` apunta a `index.js` en la raíz, pero ese archivo no existe.
- El script `test` de `package.json` es un placeholder que termina con error; no hay una suite configurada allí.
- `streaming/index.html` usa los recursos compartidos de `assets/`; esos CSS/JS existen y se incluyeron arriba. `streaming/panel.html` usa `assets/css/streaming.css` y `assets/js/panel.js`, también existentes.
- `streaming/grabaciones/` contiene únicamente `.gitkeep`; no se encontraron archivos de grabación.
- Las seis rutas del HUB (`streaming/index.html`, `comida/index.html`, `joyeria/index.html`, `renta/index.html`, `cuenta/index.html`, `admin/index.html`) existen en el árbol.

