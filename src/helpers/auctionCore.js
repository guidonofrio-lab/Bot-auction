function scheduleReminders(client, auction) {
  auction.reminderTimeouts = [];

  const tenMin = auction.endTime - 10 * 60 * 1000;
  const delay = tenMin - Date.now();

  if (delay > 0) {
    auction.tenMinDmTimeout = setTimeout(() => {
      for (const userId of auction.bidders) {
        client.users.fetch(userId)
          .then(u => u.send(`⏰ Auction **${auction.item}** ends in 10 minutes!`))
          .catch(() => {});
      }
    }, delay);
  }
}

function scheduleAutoBid(client, auction, bidderId) {
  // Placeholder seguro (não trava deploy)
}

function checkAntiSniper(client, auction) {
  if (auction.endTime - Date.now() < 60_000) {
    auction.endTime += 60_000;
  }
}

module.exports = {
  scheduleReminders,
  scheduleAutoBid,
  checkAntiSniper
};
