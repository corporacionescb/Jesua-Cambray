const mongoose = require('mongoose');

const cuentaSchema = new mongoose.Schema({
  servicio: { type: String, required: true, unique: true, trim: true },
  usuario: { type: String, default: '' },
  key: { type: String, select: false, default: '' },
  nota: { type: String, default: '' },
  estado: { type: String, enum: ['configured', 'pending', 'review'], default: 'pending' },
  updatedAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model('Cuenta', cuentaSchema);
