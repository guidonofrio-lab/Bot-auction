const dbPath = path.join(__dirname, 'database.sqlite');

/* =========================
   INSERT / UPDATE SELL
========================= */
function saveSell(sell) {
  const stmt = dbPath.prepare(`
    INSERT OR REPLACE INTO sells (
      sell_id,
      channel_id,
      message_id,
      seller_id,
      item,
      description,
      price_egg_embryo_pair,
      currency_egg_embryo,
      price_adult_pair,
      currency_adult,
      price_ig,
      currency_ig,
      price_rmt,
      currency_rmt,
      is_sell_item,
      data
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
      @data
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
    data: JSON.stringify(sell)
  });
}

/* =========================
   LOAD ALL SELLS
========================= */
function loadSells() {
  const rows = db.prepare(`SELECT * FROM sells`).all();

  const sells = new Map();

  for (const row of rows) {
    const parsed = JSON.parse(row.data);
    sells.set(row.sell_id, parsed);
  }

  return sells;
}

/* =========================
   DELETE SELL
========================= */
function deleteSell(sellId) {
  db.prepare(`DELETE FROM sells WHERE sell_id = ?`).run(sellId);
}

module.exports = {
  saveSell,
  loadSells,
  deleteSell
};
