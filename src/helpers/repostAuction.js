const { buildAuctionEmbed, buildAuctionButtons } = require('./index');

async function repostAuction(client, auction) {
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
}

module.exports = { repostAuction };
