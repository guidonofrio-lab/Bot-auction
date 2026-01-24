const db = require('./db');

// Tabelas principais do bot
db.exec(`
CREATE TABLE IF NOT EXISTS sells (
  sell_id TEXT PRIMARY KEY,
  channel_id TEXT,
  message_id TEXT,
  seller_id TEXT,

  item TEXT,
  description TEXT,

  price_egg_embryo_pair REAL,
  currency_egg_embryo TEXT,
  price_adult_pair REAL,
  currency_adult TEXT,

  price_ig TEXT,
  currency_ig TEXT,
  price_rmt REAL,
  currency_rmt TEXT,

  is_sell_item INTEGER,
  data TEXT
);

CREATE TABLE IF NOT EXISTS orders (
  order_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  channel_id TEXT,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS reviews (
  review_id INTEGER PRIMARY KEY AUTOINCREMENT,
  reviewer_id TEXT,
  target_id TEXT,
  stars INTEGER,
  feedback TEXT,
  created_at INTEGER
);

CREATE TABLE IF NOT EXISTS giveaways (
  giveaway_id INTEGER PRIMARY KEY AUTOINCREMENT,
  channel_id TEXT,
  message_id TEXT,
  item TEXT,
  end_time INTEGER,
  data TEXT
);

CREATE TABLE IF NOT EXISTS auctions (
  auction_id TEXT PRIMARY KEY,
  channel_id TEXT,
  message_id TEXT,
  seller_id TEXT,
  item TEXT,
  description TEXT,
  currency TEXT,
  initial_bid REAL,
  current_bid REAL,
  highest_bidder_id TEXT,
  end_time INTEGER,
  data TEXT
);

CREATE TABLE IF NOT EXISTS tickets (
  ticket_id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT,
  channel_id TEXT,
  created_at INTEGER
);
`);

console.log('🟣 Database schema loaded');
