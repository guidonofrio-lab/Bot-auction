async function sendOutbidDM(client, userId, auction) {
  try {
    const user = await client.users.fetch(userId);
    const channel = await client.channels.fetch(auction.channelId);
    await user.send(`Your bid on **${auction.item}** was outbid. Check it now in ${channel.url}`);
  } catch (error) {
    console.error('Failed to send outbid DM:', error);
  }
}

async function sendTenMinDMs(client, auction) {
  for (const bidderId of auction.bidders) {
    try {
      const user = await client.users.fetch(bidderId);
      const channel = await client.channels.fetch(auction.channelId);
      await user.send(`The auction for **${auction.item}** is ending in 10 minutes! Check it in ${channel.url}`);
    } catch (error) {
      console.error('Failed to send 10min DM:', error);
    }
  }
}

async function sendBidDMToSeller(client, sellerId, auction, bidAmount, bidderId) {
  try {
    const user = await client.users.fetch(sellerId);
    const channel = await client.channels.fetch(auction.channelId);
    await user.send(`New bid on your auction for **${auction.item}** in ${channel}: **${bidAmount} ${auction.currency}** by <@${bidderId}>.`);
  } catch (error) {
    console.error('Failed to send bid DM to seller:', error);
  }
}

async function sendEndDM(client, userId, auction, isWinner) {
  try {
    const user = await client.users.fetch(userId);
    const channel = await client.channels.fetch(auction.channelId);
    let msg;

    if (auction.hasBids) {
      msg = `The auction for **${auction.item}** has ended with **${auction.currentBid} ${auction.currency}**.`;
      msg += isWinner
        ? ` You won! Contact <@${auction.sellerId}>.`
        : ` Winner: <@${auction.highestBidderId}>.`;
      msg += ` ${channel.url}`;
    } else {
      msg = `Your auction for **${auction.item}** ended with no bids. ${channel.url}`;
    }

    await user.send(msg);
  } catch (error) {
    console.error('Failed to send end DM:', error);
  }
}

module.exports = {
  sendOutbidDM,
  sendTenMinDMs,
  sendBidDMToSeller,
  sendEndDM
};
