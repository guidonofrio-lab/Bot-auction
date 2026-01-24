const Database = require('better-sqlite3');
const path = require('path');

// arquivo físico do banco
const dbPath = path.join(__dirname, 'database.sqlite');

// abre ou cria o banco automaticamente
const db = new Database(dbPath);

// melhora estabilidade em ambiente cloud
db.pragma('journal_mode = WAL');

console.log('🟢 SQLite database connected');

module.exports = db;
