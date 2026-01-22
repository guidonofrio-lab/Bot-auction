const { EmbedBuilder } = require('discord.js');
const { GIVEAWAY_EMOJI } = require('../config/constants');

async function endGiveaway(client, activeGiveaways, giveawayId) {
  const giveaway = activeGiveaways.get(giveawayId);
  if (!giveaway) return;

  const channel = await client.channels.fetch(giveaway.channelId);
  const message = await channel.messages.fetch(giveaway.messageId).catch(() => null);
  if (!message) return activeGiveaways.delete(giveawayId);

  const reaction = message.reactions.cache.get(GIVEAWAY_EMOJI);
  if (!reaction) return;

  const users = await reaction.users.fetch();
  const participants = users.filter(u => !u.bot);

  if (participants.size === 0) {
    await channel.send(`❌ Giveaway **${giveaway.item}** ended without participants.`);
  } else {
    const winner = participants.random();
    await channel.send(`🎉 Winner of **${giveaway.item}**: <@${winner.id}>`);
  }

  activeGiveaways.delete(giveawayId);
}

module.exports = { endGiveaway };
