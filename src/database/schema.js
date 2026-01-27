const db = require('./db');

try {
  db.exec(`
    CREATE TABLE IF NOT EXISTS sells (
      sellId TEXT PRIMARY KEY,
      channelId TEXT,
      messageId TEXT,
      sellerId TEXT,
      item TEXT,
      description TEXT,
      priceEggEmbryoPair REAL,
      currencyEggEmbryo TEXT,
      priceAdultPair REAL,
      currencyAdult TEXT,
      priceIg TEXT,
      currencyIg TEXT,
      priceRmt REAL,
      currencyRmt TEXT,
      isSellItem INTEGER DEFAULT 0,
      images TEXT
    );

    CREATE TABLE IF NOT EXISTS orders (
      orderId INTEGER PRIMARY KEY AUTOINCREMENT,
      userId TEXT,
      channelId TEXT,
      createdAt INTEGER
    );

    CREATE TABLE IF NOT EXISTS reviews (
      reviewId INTEGER PRIMARY KEY AUTOINCREMENT,
      reviewerId TEXT,
      targetId TEXT,
      stars INTEGER,
      feedback TEXT,
      createdAt INTEGER
    );

    CREATE TABLE IF NOT EXISTS giveaways (
      giveawayId INTEGER PRIMARY KEY AUTOINCREMENT,
      channelId TEXT,
      messageId TEXT,
      item TEXT,
      endTime INTEGER,
      data TEXT
    );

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
    );

    CREATE TABLE IF NOT EXISTS tickets (
      ticketId INTEGER PRIMARY KEY AUTOINCREMENT,
      userId TEXT,
      channelId TEXT,
      createdAt INTEGER
    );
  `);

  console.log('🟣 Database schema loaded');
} catch (err) {
  console.error('🔥 SCHEMA LOAD FAILED:', err.message);
  throw err;
}
