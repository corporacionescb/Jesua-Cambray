require('dotenv').config();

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

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB Atlas conectado correctamente');
    app.listen(port, () => {
      console.log(`Servidor escuchando en el puerto ${port}`);
    });
  })
  .catch((err) => {
    console.error('Error de conexión a MongoDB:', err.message);
    console.log('👉 Abre http://localhost:3000/setup para configurar la conexión.');
    app.listen(port, () => {
      console.log(`Servidor escuchando en el puerto ${port} (modo configuración)`);
    });
  });
