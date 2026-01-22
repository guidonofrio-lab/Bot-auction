module.exports = {
  auctionDrafts: new Map(),
  activeAuctions: new Map(),
  messageDrafts: new Map(),
  ticketDrafts: new Map(),
  sellDrafts: new Map(),
  activeSells: new Map(),
  reviews: new Map(),
  userStats: new Map(),
  giveawayDrafts: new Map(),
  activeGiveaways: new Map(),

  counters: {
    auction: 0,
    ticket: 0,
    sell: 0,
    order: 0,
    review: 0,
    giveaway: 0
  }
};
