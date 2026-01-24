const { buildAuctionEmbed, buildAuctionButtons } = require('./auctionHelpers');

module.exports.repostAuction = async function repostAuction(client, auction) {
  try {
    if (auction.isUpdating) return;
    auction.isUpdating = true;

    const channel = await client.channels.fetch(auction.channelId).catch(() => null);
    if (!channel) return;

    const oldMessage = await channel.messages.fetch(auction.messageId).catch(() => null);
    if (oldMessage) await oldMessage.delete().catch(() => null);

    const embed = buildAuctionEmbed(auction);
    const buttons = buildAuctionButtons(auction.auctionId);

    const newMessage = await channel.send({
      content: `Auction for **${auction.item}**`,
      files: auction.images ?? [],
      embeds: [embed],
      components: [buttons]
    });

    auction.messageId = newMessage.id;
  } catch (err) {
    console.error('repostAuction error:', err);
  } finally {
    auction.isUpdating = false;
  }
};
