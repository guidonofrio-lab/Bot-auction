const {
  AUTO_BID_DELAY,
  SNIPER_EXTENSION,
  AUCTION_ROLE_ID,
  LOG_CHANNEL_ID
} = require('../config/constants');

const {
  activeAuctions
} = require('../utils/state');

const {
  repostAuction,
  sendOutbidDM,
  sendBidDMToSeller,
  sendTenMinDMs,
  sendEndDM
} = require('./index');

async function scheduleAutoBid(client, auction, lastBidderId) {
  if (auction.autoBidTimeout) return;

  auction.autoBidTimeout = setTimeout(async () => {
    auction.autoBidTimeout = null;

    let bestUser = null;
    let bestLimit = 0;

    for (const [userId, limit] of auction.autoBids.entries()) {
      if (userId === lastBidderId) continue;
      if (limit > auction.currentBid && limit > bestLimit) {
        bestLimit = limit;
        bestUser = userId;
      }
    }

    if (!bestUser) return;

    const previousHighest = auction.highestBidderId;

    const nextBid = auction.hasBids
      ? auction.currentBid + auction.minIncrement
      : auction.initialBid;

    if (nextBid > bestLimit) return;

    auction.currentBid = nextBid;
    auction.highestBidderId = bestUser;
    auction.hasBids = true;
    auction.bidders.add(bestUser);

    const channel = await client.channels.fetch(auction.channelId);
    await channel.send(
      `<@${bestUser}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
    );

    if (previousHighest && previousHighest !== bestUser) {
      sendOutbidDM(client, previousHighest, auction);
    }

    sendBidDMToSeller(client, auction.sellerId, auction, auction.currentBid, bestUser);

    checkAntiSniper(client, auction);
    await repostAuction(client, auction);

    scheduleAutoBid(client, auction, bestUser);
  }, AUTO_BID_DELAY);
}

function checkAntiSniper(client, auction) {
  const timeRemaining = auction.endTime - Date.now();
  if (timeRemaining <= SNIPER_EXTENSION) {
    auction.endTime = Date.now() + SNIPER_EXTENSION;
    clearTimeout(auction.endTimeout);
    auction.endTimeout = setTimeout(
      () => endAuction(client, auction.auctionId),
      auction.endTime - Date.now()
    );

    client.channels.fetch(auction.channelId)
      .then(channel => channel.send('⏱ Anti-sniper activated! Auction extended by 5 minutes.'))
      .catch(console.error);

    auction.reminderTimeouts.forEach(t => clearTimeout(t));
    auction.reminderTimeouts = [];
    if (auction.tenMinDmTimeout) clearTimeout(auction.tenMinDmTimeout);
    sendTenMinDMs(client, auction);
  }
}

async function endAuction(client, auctionId) {
  const auction = activeAuctions.get(auctionId);
  if (!auction) return;

  const channel = await client.channels.fetch(auction.channelId);

  if (auction.hasBids) {
    await channel.send({
      embeds: [{
        title: 'Auction Ended',
        description: `Winner: <@${auction.highestBidderId}> with **${auction.currentBid} ${auction.currency}**.`,
        color: 0x8000FF
      }]
    });

    sendEndDM(client, auction.highestBidderId, auction, true);
    sendEndDM(client, auction.sellerId, auction, false);
  } else {
    await channel.send({
      embeds: [{
        title: 'Auction Ended',
        description: 'Auction ended with no bids.',
        color: 0x8000FF
      }]
    });

    sendEndDM(client, auction.sellerId, auction, false);
  }

  const logChannel = await client.channels.fetch(LOG_CHANNEL_ID);
  await logChannel.send({
    embeds: [{
      title: `Auction Log: ${auction.item}`,
      description: auction.description,
      color: 0x8000FF
    }]
  });

  activeAuctions.delete(auctionId);
}

module.exports = {
  scheduleAutoBid,
  checkAntiSniper,
  endAuction,
  scheduleReminders
};
