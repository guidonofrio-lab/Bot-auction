const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join('/tmp', 'auctions.db');

const db = new Database(dbPath);

// cria tabela se não existir
db.prepare(`
  CREATE TABLE IF NOT EXISTS auctions (
    auctionId TEXT PRIMARY KEY,
    channelId TEXT,
    messageId TEXT,
    sellerId TEXT,
    item TEXT,
    description TEXT,
    currency TEXT,
    initialBid REAL,
    currentBid REAL,
    highestBidderId TEXT,
    bidders TEXT,
    autoBids TEXT,
    startTime INTEGER,
    endTime INTEGER
  )
`).run();

module.exports = db;
