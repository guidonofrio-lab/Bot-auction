const db = require('./db');

/* =========================
   INSERT / UPDATE SELL
========================= */
function saveSell(sell) {
  const stmt = db.prepare(`
    INSERT OR REPLACE INTO sells (
      sellId,
      channelId,
      messageId,
      sellerId,
      item,
      description,
      priceEggEmbryoPair,
      currencyEggEmbryo,
      priceAdultPair,
      currencyAdult,
      priceIg,
      currencyIg,
      priceRmt,
      currencyRmt,
      isSellItem,
      images
    ) VALUES (
      @sellId,
      @channelId,
      @messageId,
      @sellerId,
      @item,
      @description,
      @priceEggEmbryoPair,
      @currencyEggEmbryo,
      @priceAdultPair,
      @currencyAdult,
      @priceIg,
      @currencyIg,
      @priceRmt,
      @currencyRmt,
      @isSellItem,
      @images
    )
  `);

  stmt.run({
    sellId: sell.sellId,
    channelId: sell.channelId,
    messageId: sell.messageId,
    sellerId: sell.sellerId,
    item: sell.item,
    description: sell.description,
    priceEggEmbryoPair: sell.priceEggEmbryoPair ?? null,
    currencyEggEmbryo: sell.currencyEggEmbryo ?? null,
    priceAdultPair: sell.priceAdultPair ?? null,
    currencyAdult: sell.currencyAdult ?? null,
    priceIg: sell.priceIg ?? null,
    currencyIg: sell.currencyIg ?? null,
    priceRmt: sell.priceRmt ?? null,
    currencyRmt: sell.currencyRmt ?? null,
    isSellItem: sell.isSellItem ? 1 : 0,
    images: JSON.stringify(sell.images ?? [])
  });
}

/* =========================
   LOAD ALL SELLS
========================= */
function loadSells() {
  const rows = db.prepare(`SELECT * FROM sells`).all();
  const sells = new Map();

  for (const row of rows) {
    sells.set(row.sellId, {
      ...row,
      isSellItem: !!row.isSellItem,
      images: JSON.parse(row.images || '[]')
    });
  }

  return sells;
}

/* =========================
   DELETE SELL
========================= */
function deleteSell(sellId) {
  db.prepare(`DELETE FROM sells WHERE sellId = ?`).run(sellId);
}

module.exports = {
  saveSell,
  loadSells,
  deleteSell
};
