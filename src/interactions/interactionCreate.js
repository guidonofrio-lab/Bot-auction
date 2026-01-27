const { activeAuctions } = require('../utils/state');
const { saveAuction } = require('../database/auctionRepository');

module.exports = async (client, interaction) => {
  if (!interaction.guild) return;

  if (
    interaction.isButton() &&
    interaction.customId.startsWith('bid_min:')
  ) {
    const [, auctionId] = interaction.customId.split(':');
    const auction = activeAuctions.get(auctionId);

    if (!auction) {
      return interaction.reply({ content: 'Auction inactive.', ephemeral: true });
    }

    auction.currentBid += 1;
    auction.highestBidderId = interaction.user.id;
    auction.bidders.add(interaction.user.id);

    saveAuction(auction);

    return interaction.reply({
      content: `✅ Bid placed: ${auction.currentBid}`,
      ephemeral: true
    });
  }
};
