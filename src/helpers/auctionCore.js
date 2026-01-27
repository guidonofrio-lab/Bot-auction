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

function scheduleReminders(client, auction) {
  const remaining = auction.endTime - Date.now();
if (remaining <= 0) return;
  const durationMs = auction.duration * 60 * 60 * 1000;
  const reminders = [];

  switch (auction.duration) {
    case 0.5:
      reminders.push({ time: 15 * 60 * 1000, text: '15 minutes' });
      reminders.push({ time: 5 * 60 * 1000, text: '5 minutes' });
      break;
    case 12:
      reminders.push({ time: durationMs / 2, text: '6 hours' });
      reminders.push({ time: 30 * 60 * 1000, text: '30 minutes' });
      break;
    case 24:
      reminders.push({ time: durationMs / 2, text: '12 hours' });
      reminders.push({ time: durationMs / 4, text: '6 hours' });
      reminders.push({ time: 30 * 60 * 1000, text: '30 minutes' });
      break;
    case 36:
      reminders.push({ time: 24 * 60 * 60 * 1000, text: '24 hours' });
      reminders.push({ time: 12 * 60 * 60 * 1000, text: '12 hours' });
      reminders.push({ time: 6 * 60 * 60 * 1000, text: '6 hours' });
      reminders.push({ time: 30 * 60 * 1000, text: '30 minutes' });
      break;
    case 48:
      reminders.push({ time: 36 * 60 * 60 * 1000, text: '36 hours' });
      reminders.push({ time: 24 * 60 * 60 * 1000, text: '24 hours' });
      reminders.push({ time: 12 * 60 * 60 * 1000, text: '12 hours' });
      reminders.push({ time: 6 * 60 * 60 * 1000, text: '6 hours' });
      reminders.push({ time: 30 * 60 * 1000, text: '30 minutes' });
      break;
  }

  reminders.forEach(rem => {
    const timeoutMs = auction.endTime - Date.now() - rem.time;
    if (timeoutMs > 0) {
      const t = setTimeout(async () => {
        const channel = await client.channels.fetch(auction.channelId).catch(() => null);
if (!channel) return;

await channel.send(
  `<@&${AUCTION_ROLE_ID}> Auction for **${auction.item}** ending in ${rem.text}!`
);
      }, timeoutMs);
      auction.reminderTimeouts.push(t);
    }
  });

  const tenMinMs = auction.endTime - Date.now() - 10 * 60 * 1000;
  if (tenMinMs > 0) {
    auction.tenMinDmTimeout = setTimeout(
      () => sendTenMinDMs(client, auction),
      tenMinMs
    );
  }
}

async function scheduleAutoBid(client, auction, lastBidderId) {
  const remaining = auction.endTime - Date.now();
if (remaining <= 0) return;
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

    const channel = await client.channels.fetch(auction.channelId).catch(() => null);
if (!channel) return;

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
  .then(channel => {
    if (!channel) return;
    channel.send('⏱ Anti-sniper activated! Auction extended by 5 minutes.');
  })
  .catch(() => null);

    auction.reminderTimeouts.forEach(t => clearTimeout(t));
    auction.reminderTimeouts = [];
    if (auction.tenMinDmTimeout) clearTimeout(auction.tenMinDmTimeout);
    sendTenMinDMs(client, auction);
  }
}

async function endAuction(client, auctionId) {
  const auction = activeAuctions.get(auctionId);
  if (!auction) return;

  if (auction.autoBidTimeout) {
    clearTimeout(auction.autoBidTimeout);
    auction.autoBidTimeout = null;
  }

  const channel = await client.channels.fetch(auction.channelId).catch(() => null);
  if (!channel) return;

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

  const logChannel = await client.channels.fetch(LOG_CHANNEL_ID).catch(() => null);
if (!logChannel) return;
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

