const fs = require('fs');
const { activeSells } = require('../utils/state');

const SELLS_FILE = './activeSells.json';

function loadActiveSells() {
  if (!fs.existsSync(SELLS_FILE)) return;

  const data = JSON.parse(fs.readFileSync(SELLS_FILE, 'utf8'));
  for (const [id, sell] of Object.entries(data)) {
    activeSells.set(id, sell);
  }
}

function saveActiveSells() {
  const serializable = Object.fromEntries(activeSells);
  fs.writeFileSync(SELLS_FILE, JSON.stringify(serializable, null, 2));
}

module.exports = {
  loadActiveSells,
  saveActiveSells
};
