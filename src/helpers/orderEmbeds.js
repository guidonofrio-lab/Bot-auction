const { EmbedBuilder } = require('discord.js');

function buildOrderOpenEmbed(user, sell) {
  return new EmbedBuilder()
    .setTitle('🛒 New Order Created')
    .setDescription(
      `👋 <@${user.id}>, use this channel to communicate with the store regarding your order(s).\n\n` +
      `To help us process your order faster, please reply to the items added to your cart with the following information:\n` +
      `• Do you want an **egg/embryo** or an **adult pair**?\n` +
      `• What is the **payment method**?\n\n` +
      buildItemBlock(sell)
    )
    .setColor(0x8000ff)
    .setFooter({ text: 'Order System | OddMan’s Store' });
}

function buildOrderAddItemEmbed(user, sell) {
  return new EmbedBuilder()
    .setTitle('➕ Item Added to Existing Order')
    .setDescription(
      `👤 Added by <@${user.id}>\n\n` +
      buildItemBlock(sell)
    )
    .setColor(0x8000ff)
    .setFooter({ text: 'Order Update | OddMan’s Store' });
}

/* =========================
   ITEM FORMATTER
========================= */
function buildItemBlock(sell) {
  // /sell
  if (sell.priceEggEmbryoPair !== undefined) {
    return (
      `**Item:** ${sell.item}\n` +
      `**Description:** ${sell.description}\n\n` +
      `**Price (Egg/Embryo Pair):** ${sell.priceEggEmbryoPair} ${sell.currencyEggEmbryo}\n` +
      `**Price (Adult Pair):** ${sell.priceAdultPair} ${sell.currencyAdult}`
    );
  }

  // /sellitem
  return (
    `**Item:** ${sell.item}\n` +
    `**Description:** ${sell.description}\n\n` +
    `**Price (InGame):** ${sell.priceIg} ${sell.currencyIg}\n` +
    `**Price (RMT):** ${sell.priceRmt} ${sell.currencyRmt}`
  );
}

module.exports = {
  buildOrderOpenEmbed,
  buildOrderAddItemEmbed
};
