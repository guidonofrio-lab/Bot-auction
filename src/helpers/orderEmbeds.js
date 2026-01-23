const { EmbedBuilder } = require('discord.js');

function buildOrderOpenEmbed(user, sell) {
  return new EmbedBuilder()
    .setTitle('🛒 New Order Created')
    .setDescription(
      `Do you want an **egg/embryo** or **adult pair**?\n` +
      `What is the **payment method**?\n\n` +
      `**Item:** ${sell.item}\n` +
      `**Description:** ${sell.description}\n\n` +
      formatPrices(sell)
    )
    .setColor(0x8000ff)
    .setFooter({ text: 'Order System | OddMan’s Store' });
}

function buildOrderAddItemEmbed(user, sell) {
  return new EmbedBuilder()
    .setTitle('➕ Item Added to Existing Order')
    .setDescription(
      `**Item:** ${sell.item}\n` +
      `**Description:** ${sell.description}\n\n` +
      formatPrices(sell)
    )
    .setColor(0x8000ff)
    .setFooter({ text: 'Order Update | OddMan’s Store' });
}

function formatPrices(sell) {
  // /sell
  if (sell.priceEggEmbryoPair) {
    return (
      `**Price Egg/Embryo pair:** ${sell.priceEggEmbryoPair} ${sell.currencyEggEmbryo}\n` +
      `**Price Adult pair:** ${sell.priceAdultPair} ${sell.currencyAdult}`
    );
  }

  // /sellitem
  return (
    `**Price Ingame:** ${sell.priceIg} ${sell.currencyIg}\n` +
    `**Price RMT:** ${sell.priceRmt} ${sell.currencyRmt}`
  );
}

module.exports = {
  buildOrderOpenEmbed,
  buildOrderAddItemEmbed
};
