const { loadSells } = require('../database/sellRepository');
const { activeSells } = require('../utils/state');

function loadActiveSells() {
  const sellsFromDb = loadSells();

  for (const [sellId, sell] of sellsFromDb.entries()) {
    activeSells.set(sellId, sell);
  }

  console.log(`🟡 Loaded ${activeSells.size} sells from database`);
}

function saveActiveSells() {
  // agora não faz nada
  // persistência é feita individualmente
}

module.exports = {
  loadActiveSells,
  saveActiveSells
};
