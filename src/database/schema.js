const db = require('./db');

function loadSchema() {
  // =========================
  // AUCTIONS
  // =========================
  db.prepare(`
    CREATE TABLE IF NOT EXISTS auctions (
      auctionId TEXT PRIMARY KEY,
      channelId TEXT NOT NULL,
      messageId TEXT NOT NULL,
      sellerId TEXT NOT NULL,

      item TEXT NOT NULL,
      description TEXT NOT NULL,
      currency TEXT NOT NULL,

      initialBid INTEGER NOT NULL,
      currentBid INTEGER NOT NULL,
      highestBidderId TEXT,

      bidders TEXT NOT NULL,
      autoBids TEXT NOT NULL,

      startTime INTEGER NOT NULL,
      endTime INTEGER NOT NULL
    )
  `).run();

  // =========================
  // OPTIONAL: INDEXES
  // (melhora performance, não quebra nada)
  // =========================
  db.prepare(`
    CREATE INDEX IF NOT EXISTS idx_auctions_endTime
    ON auctions(endTime)
  `).run();

  console.log('🟣 Database schema loaded');
}

module.exports = { loadSchema };
