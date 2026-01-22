const {
  buildAuctionEmbed,
  buildAuctionButtons
} = require('./index');

/**
 * Reposta (edita) a mensagem original do leilão
 * Mantém 100% do comportamento do index monolítico
 */
async function repostAuction(client, auction) {
  try {
    const channel = await client.channels.fetch(auction.channelId).catch(() => null);
    if (!channel) return;

    const message = await channel.messages.fetch(auction.messageId).catch(() => null);
    if (!message) return;

    const embed = buildAuctionEmbed(auction);
    const buttons = buildAuctionButtons(auction.auctionId);

    await message.edit({
      embeds: [embed],
      components: [buttons]
    });
  } catch (err) {
    console.error('repostAuction error:', err);
  }
}

module.exports = {
  repostAuction
};
