const db = require('./db');

function saveAuction(auction) {
  db.prepare(`
    INSERT OR REPLACE INTO auctions VALUES (
      @auctionId,@channelId,@messageId,@sellerId,
      @item,@description,@currency,
      @initialBid,@currentBid,@highestBidderId,
      @bidders,@autoBids,@startTime,@endTime
    )
  `).run({
    ...auction,
    bidders: JSON.stringify([...auction.bidders]),
    autoBids: JSON.stringify(Object.fromEntries(auction.autoBids || new Map()))
  });
}

function loadActiveAuctions() {
  const rows = db.prepare(`
    SELECT * FROM auctions WHERE endTime > ?
  `).all(Date.now());

  const map = new Map();

  for (const r of rows) {
    map.set(r.auctionId, {
      ...r,
      initialBid: Number(r.initialBid),
      currentBid: Number(r.currentBid),
      bidders: new Set(JSON.parse(r.bidders || '[]')),
      autoBids: new Map(Object.entries(JSON.parse(r.autoBids || '{}'))),
      startTime: Number(r.startTime),
      endTime: Number(r.endTime),
      endTimeout: null,
      reminderTimeouts: [],
      tenMinDmTimeout: null,
      isUpdating: false
    });
  }

  return map;
}

function deleteAuction(id) {
  db.prepare(`DELETE FROM auctions WHERE auctionId = ?`).run(id);
}

module.exports = { saveAuction, loadActiveAuctions, deleteAuction };
