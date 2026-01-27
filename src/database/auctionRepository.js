const db = require('./db');

/* =========================
   SAVE / UPDATE AUCTION
========================= */
function saveAuction(auction) {
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO auctions (
      auctionId,
      channelId,
      messageId,
      sellerId,
      item,
      description,
      currency,
      initialBid,
      currentBid,
      highestBidderId,
      bidders,
      autoBids,
      startTime,
      endTime
    ) VALUES (
      @auctionId,
      @channelId,
      @messageId,
      @sellerId,
      @item,
      @description,
      @currency,
      @initialBid,
      @currentBid,
      @highestBidderId,
      @bidders,
      @autoBids,
      @startTime,
      @endTime
    )
  `);

  stmt.run({
    auctionId: auction.auctionId,
    channelId: auction.channelId,
    messageId: auction.messageId,
    sellerId: auction.sellerId,

    item: auction.item,
    description: auction.description,
    currency: auction.currency,

    initialBid: auction.initialBid,
    currentBid: auction.currentBid,
    highestBidderId: auction.highestBidderId ?? null,

    bidders: JSON.stringify([...auction.bidders]),
    autoBids: JSON.stringify(
      Object.fromEntries(auction.autoBids ?? new Map())
    ),

    startTime: Number(auction.startTime),
    endTime: Number(auction.endTime)
  });
}

/* =========================
   LOAD ACTIVE AUCTIONS
========================= */
function loadActiveAuctions() {
  const rows = db.prepare(`
    SELECT * FROM auctions
    WHERE CAST(endTime AS INTEGER) > ?
  `).all(Date.now());

  const auctions = new Map();

  for (const row of rows) {
     const durationHours = Math.round(
  (Number(row.endTime) - Number(row.startTime)) / (60 * 60 * 1000)
);
    auctions.set(row.auctionId, {
      auctionId: row.auctionId,
      channelId: row.channelId,
      messageId: row.messageId,
      sellerId: row.sellerId,

      item: row.item,
      description: row.description,
      currency: row.currency,

      initialBid: Number(row.initialBid),
      currentBid: Number(row.currentBid),
      highestBidderId: row.highestBidderId,

      bidders: new Set(JSON.parse(row.bidders || '[]')),
      autoBids: new Map(
        Object.entries(JSON.parse(row.autoBids || '{}'))
      ),

      startTime: Number(row.startTime),
      endTime: Number(row.endTime),

      duration: durationHours,

      endTimeout: null,
      reminderTimeouts: [],
      tenMinDmTimeout: null,
      isUpdating: false
    });
  }

  return auctions;
}

/* =========================
   DELETE AUCTION
========================= */
function deleteAuction(auctionId) {
  db.prepare(`DELETE FROM auctions WHERE auctionId = ?`).run(auctionId);
}

module.exports = {
  saveAuction,
  loadActiveAuctions,
  deleteAuction
};
