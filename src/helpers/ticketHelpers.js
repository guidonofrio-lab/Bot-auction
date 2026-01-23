const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { MOD_ROLE_ID, ADMIN_ROLE_ID } = require('../config/constants');

async function sendTicketEmbed(client, draft) {
  const embed = new EmbedBuilder()
    .setTitle('🎫 Support Ticket')
    .setDescription(
      `👋 Hello!\n\n` +
      `This channel has been created so you can talk directly with our staff.\n\n` +
      `Please clearly describe your issue or request, and provide any relevant details so we can assist you as quickly as possible.\n\n` +
      `Our moderators and administrators have been notified and will respond shortly.\n\n` +
      `<@&${MOD_ROLE_ID}> <@&${ADMIN_ROLE_ID}>`
    )
    .setColor(0x8000ff)
    .setFooter({ text: 'Ticket System | OddMan’s Store' });

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('create_ticket')
      .setLabel('Create Ticket')
      .setStyle(ButtonStyle.Primary)
  );

  await draft.channel.send({
    files: draft.images || [],
    embeds: [embed],
    components: [buttons]
  });
}

module.exports = {
  sendTicketEmbed
};
