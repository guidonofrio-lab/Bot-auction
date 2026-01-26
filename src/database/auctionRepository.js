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
    autoBids: JSON.stringify(Object.fromEntries(auction.autoBids)),

    startTime: auction.startTime,
    endTime: auction.endTime
  });
}

/* =========================
   LOAD ACTIVE AUCTIONS
========================= */
function loadAuctions() {
  return db.prepare(`SELECT * FROM auctions`).all();
}

/* =========================
   DELETE AUCTION
========================= */
function deleteAuction(auctionId) {
  db.prepare(`DELETE FROM auctions WHERE auctionId = ?`).run(auctionId);
}

module.exports = {
  saveAuction,
  loadAuctions,
  deleteAuction
};
