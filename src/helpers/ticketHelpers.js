const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { MOD_ROLE_ID, ADMIN_ROLE_ID } = require('../config/constants');

async function sendTicketEmbed(client, draft) {
  const embed = new EmbedBuilder()
    .setTitle('🎫 Support Ticket')
    .setDescription(
      `👋 Hello!\n\n` +
      `This channel has been created so you can communicate directly with our staff.\n\n` +
      `Please clearly describe your issue or request, and provide any relevant details so we can assist you as quickly as possible.\n\n` +
      `Our moderation team will review your ticket shortly.`
    )
    .setColor(0x8000ff)
    .setFooter({ text: 'Ticket System | OddMan’s Store' });

  const closeButton = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('close_ticket')
      .setLabel('Close Ticket')
      .setStyle(ButtonStyle.Danger)
  );

  await draft.channel.send({
    content: `<@&${MOD_ROLE_ID}> <@&${ADMIN_ROLE_ID}>`,
    embeds: [embed],
    components: [closeButton]
  });
}

module.exports = {
  sendTicketEmbed
};
