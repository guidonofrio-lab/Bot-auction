const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder
} = require('discord.js');

const {
  auctionDrafts,
  activeAuctions
} = require('../utils/state');
const { AUCTION_ROLE_ID } = require('../config/constants');

module.exports = async function interactionCreateHandler(client, interaction) {
  /* ========= /auction ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'auction') {

    if (!interaction.member.roles.cache.has(AUCTION_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must have the Auction Member role.', ephemeral: true });
    }

    // Verificar se já existe um leilão ativo no canal
    const activeInChannel = Array.from(activeAuctions.values()).some(
      auction => auction.channelId === interaction.channel.id
    );
    if (activeInChannel) {
      return interaction.reply({ content: '❌ There is already an active auction in this channel.', ephemeral: true });
    }

    const modal = new ModalBuilder()
      .setCustomId('auction_modal')
      .setTitle('Create Auction');

    [
      ['item', 'Item name'],
      ['description', 'Description'],
      ['bid', 'Starting bid (numbers only)'],
      ['increment', 'Minimum increment (numbers only)'],
      ['currency', 'Currency (text only)']
    ].forEach(([id, label]) => {
      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId(id)
            .setLabel(label)
            .setStyle(id === 'description' ? TextInputStyle.Paragraph : TextInputStyle.Short)
            .setRequired(true)
        )
      );
    });

    return interaction.showModal(modal);
  }

  // ⛔️ O RESTO DO CÓDIGO DO interactionCreate
  // será colado aqui NO PRÓXIMO PASSO
};
