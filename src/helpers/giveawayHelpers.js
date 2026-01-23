const { EmbedBuilder } = require('discord.js');
const { GIVEAWAY_EMOJI } = require('../config/constants');

/* =========================
   CREATE GIVEAWAY
========================= */
async function sendGiveawayEmbed(client, draft) {
  const {
    creator,
    channel,
    item,
    duration,
    images
  } = draft;

  const embed = new EmbedBuilder()
    .setTitle('🎁 GIVEAWAY')
    .setDescription(`**Item:** ${item}\n\nReact with ${GIVEAWAY_EMOJI} to participate!`)
    .setColor(0x8000FF)
    .setFooter({ text: `Ends in ${duration} hour(s)` });

  const message = await channel.send({
    embeds: [embed],
    files: images || []
  });

  await message.react(GIVEAWAY_EMOJI);

  return message;
}

/* =========================
   END GIVEAWAY
========================= */
async function endGiveaway(client, activeGiveaways, giveawayId) {
  const giveaway = activeGiveaways.get(giveawayId);
  if (!giveaway) return;

  const channel = await client.channels.fetch(giveaway.channelId);
  const message = await channel.messages.fetch(giveaway.messageId).catch(() => null);
  if (!message) {
    activeGiveaways.delete(giveawayId);
    return;
  }

  const reaction = message.reactions.cache.get(GIVEAWAY_EMOJI);
  if (!reaction) {
    activeGiveaways.delete(giveawayId);
    return;
  }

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

/* =========================
   EXPORTS
========================= */
module.exports = {
  sendGiveawayEmbed,
  endGiveaway
};
