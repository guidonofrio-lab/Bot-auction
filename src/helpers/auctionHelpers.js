const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { AUCTION_ROLE_ID } = require('../config/constants');

function buildAuctionEmbed(data) {
  const initialBid = data.initialBid ?? data.bid;
  const currentBid = data.currentBid ?? initialBid;
  const minIncrement = data.minIncrement ?? data.increment;
  const auctionId = data.auctionId ?? 'N/A';
  const startUnix = Math.floor((data.startTime ?? Date.now()) / 1000);

  return new EmbedBuilder()
    .setTitle(data.item)
    .setDescription(data.description)
    .setColor(0x8000FF)
    .addFields(
      { name: 'Initial Bid', value: `${initialBid} ${data.currency}`, inline: true },
      { name: 'Current Bid', value: `${currentBid} ${data.currency}`, inline: true },
      { name: 'Min Increment', value: `${minIncrement} ${data.currency}`, inline: true },
      { name: 'Duration', value: `${data.duration} hours`, inline: true },
      {
        name: 'Highest Bidder',
        value: data.highestBidderId ? `<@${data.highestBidderId}>` : 'No bids yet',
        inline: true
      },
      {
        name: 'Started At',
        value: `<t:${startUnix}:t> • <t:${startUnix}:R>`,
        inline: true
      }
    )
    .setFooter({ text: `Auction ${auctionId} | OddMan’s Store` });
}

function buildAuctionButtons(auctionId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`bid_min:${auctionId}`).setLabel('Bid Min Increment').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`bid_custom:${auctionId}`).setLabel('Custom Bid').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`bid_auto:${auctionId}`).setLabel('Set Auto-Bid').setStyle(ButtonStyle.Danger)
  );
}

async function repostAuction(client, auction) {
  if (auction.isUpdating) return;
  auction.isUpdating = true;

  try {
    const channel = await client.channels.fetch(auction.channelId);
    const oldMessage = await channel.messages.fetch(auction.messageId).catch(() => null);
    if (oldMessage) await oldMessage.delete().catch(() => null);

    const embed = buildAuctionEmbed(auction);
    const buttons = buildAuctionButtons(auction.auctionId);

    const newMsg = await channel.send({
      files: auction.images,
      embeds: [embed],
      components: [buttons]
    });

    auction.messageId = newMsg.id;
  } finally {
    auction.isUpdating = false;
  }
}

module.exports = {
  buildAuctionEmbed,
  buildAuctionButtons,
  repostAuction
};
