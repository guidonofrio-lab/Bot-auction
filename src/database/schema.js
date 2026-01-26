const db = require('./db');
 
/* =========================
   DATABASE SCHEMA
========================= */

db.exec(`

/* =========================
   SELLS
========================= */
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

/* =========================
   ORDERS
========================= */
CREATE TABLE IF NOT EXISTS orders (
  orderId INTEGER PRIMARY KEY AUTOINCREMENT,
  userId TEXT,
  channelId TEXT,
  createdAt INTEGER
);

/* =========================
   REVIEWS
========================= */
CREATE TABLE IF NOT EXISTS reviews (
  reviewId INTEGER PRIMARY KEY AUTOINCREMENT,
  reviewerId TEXT,
  targetId TEXT,
  stars INTEGER,
  feedback TEXT,
  createdAt INTEGER
);

/* =========================
   GIVEAWAYS
========================= */
CREATE TABLE IF NOT EXISTS giveaways (
  giveawayId INTEGER PRIMARY KEY AUTOINCREMENT,
  channelId TEXT,
  messageId TEXT,
  item TEXT,
  endTime INTEGER,
  data TEXT
);

/* =========================
   AUCTIONS
========================= */
DROP TABLE IF EXISTS auctions;

CREATE TABLE auctions (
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

  bidders TEXT,      -- JSON array
  autoBids TEXT,     -- JSON object

  startTime INTEGER,
  endTime INTEGER
);

/* =========================
   TICKETS
========================= */
CREATE TABLE IF NOT EXISTS tickets (
  ticketId INTEGER PRIMARY KEY AUTOINCREMENT,
  userId TEXT,
  channelId TEXT,
  createdAt INTEGER
);
`);

console.log('🟣 Database schema loaded');
