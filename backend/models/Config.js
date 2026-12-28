const mongoose = require('mongoose');

const configSchema = new mongoose.Schema({
  _id: { type: String, default: 'stream' },
  streamKey: { type: String, default: '', select: false },
  updatedAt: { type: Date, default: Date.now },
}, { collection: 'config' });

module.exports = mongoose.model('Config', configSchema);
