const Database = require('better-sqlite3');
const path = require('path');

let db;

try {
  const dbPath = path.resolve(process.cwd(), 'database.sqlite');
  db = new Database(dbPath);

  db.prepare(`
    CREATE TABLE IF NOT EXISTS auctions (
      auctionId TEXT PRIMARY KEY,
      channelId TEXT,
      messageId TEXT,
      sellerId TEXT,
      item TEXT,
      description TEXT,
      currency TEXT,
      initialBid INTEGER,
      currentBid INTEGER,
      highestBidderId TEXT,
      bidders TEXT,
      autoBids TEXT,
      startTime INTEGER,
      endTime INTEGER
    )
  `).run();

} catch (err) {
  console.error('❌ DATABASE INIT FAILED', err);
  process.exit(1);
}

module.exports = db;
