const Database = require('better-sqlite3');
 
const db = new Database('/data/database.sqlite');

db.pragma('journal_mode = WAL');

console.log('🟢 SQLite database connected at /data/database.sqlite');

module.exports = db;
