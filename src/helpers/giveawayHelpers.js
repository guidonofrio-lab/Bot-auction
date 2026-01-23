const { EmbedBuilder } = require('discord.js');
const { GIVEAWAY_EMOJI } = require('../config/constants');

/* =========================
   CREATE GIVEAWAY
========================= */
async function sendGiveawayEmbed(client, draft) {
  if (!draft) return;

  const { creator, channel, item, duration } = draft;
  const images = Array.isArray(draft.images) ? draft.images : [];

  const embed = new EmbedBuilder()
    .setTitle('🎁 New Giveaway')
    .setDescription(`**${item}**`)
    .addFields({ name: 'Hosted by', value: `<@${creator.id}>` })
    .setColor(0x8000ff);

  const message = await channel.send({
    embeds: [embed],
    files: images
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
