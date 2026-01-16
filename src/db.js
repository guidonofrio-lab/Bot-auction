import sqlite3 from "sqlite3";

export const db = new sqlite3.Database("./auctions.db");

db.run(`
CREATE TABLE IF NOT EXISTS auctions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  channelId TEXT,
  sellerId TEXT,
  item TEXT,
  description TEXT,
  currency TEXT,
  currentBid INTEGER,
  highestBidder TEXT,
  endTime INTEGER,
  active INTEGER
)
`);
