require('dotenv').config();

const dns = require('dns');
if (process.env.DNS_SERVERS) {
  dns.setServers(process.env.DNS_SERVERS.split(',').map(s => s.trim()));
  console.log('[dns] usando servidores configurados');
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

const defaultCorsOrigins = ['http://localhost:3000', 'http://127.0.0.1:3000'];
const configuredCorsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map(origin => origin.trim())
  .filter(Boolean);
const allowedCorsOrigins = configuredCorsOrigins.length
  ? configuredCorsOrigins
  : defaultCorsOrigins;

app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, false);
    if (allowedCorsOrigins.includes(origin)) return callback(null, true);
    return callback(new Error('Origen no permitido'));
  },
  credentials: false,
}));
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
const publicRoot = path.join(__dirname, '..');
app.use('/assets', express.static(path.join(publicRoot, 'assets')));
app.use('/admin', express.static(path.join(publicRoot, 'admin')));
app.use('/streaming', express.static(path.join(publicRoot, 'streaming')));
app.use('/comida', express.static(path.join(publicRoot, 'comida')));
app.use('/joyeria', express.static(path.join(publicRoot, 'joyeria')));
app.use('/renta', express.static(path.join(publicRoot, 'renta')));
app.use('/cuenta', express.static(path.join(publicRoot, 'cuenta')));
app.get('/', (req, res) => res.sendFile(path.join(publicRoot, 'index.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(publicRoot, 'index.html')));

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
