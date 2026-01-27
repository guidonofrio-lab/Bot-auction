const {
  scheduleAutoBid,
  checkAntiSniper
} = require('../helpers/auctionCore');
 
const {
  saveAuction,
  deleteAuction
} = require('../database/auctionRepository');

const {
  buildOrderOpenEmbed,
  buildOrderAddItemEmbed
} = require('../helpers/orderEmbeds');

const { saveActiveSells } = require('../helpers/sellStorage');

const { repostAuction } = require('../helpers/repostAuction');

const {
  sendOutbidDM,
  sendBidDMToSeller,
  sendEndDM,
  sendGiveawayEmbed,
  sendMessageEmbed,
  sendTicketEmbed,
  endGiveaway
} = require('../helpers');

const {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  ChannelType
} = require('discord.js');

const {
  auctionDrafts,
  activeAuctions,
  messageDrafts,
  ticketDrafts,
  sellDrafts,
  activeSells,
  reviews,
  userStats,
  giveawayDrafts,
  activeGiveaways,
  counters
} = require('../utils/state');

const {
  AUCTION_ROLE_ID,
  AUTOBID_ROLE_ID,
  STORE_ROLE_ID,
  MOD_ROLE_ID,
  ADMIN_ROLE_ID,
  REVIEWS_CHANNEL_ID,
  GIVEAWAY_CHANNEL_ID,
  CATEGORY_DURATIONS,
  TICKET_CATEGORY_ID
} = require('../config/constants');

module.exports = async function interactionCreateHandler(client, interaction) {
  
    // 🔒 Ignora interações fora de servidores (DM, webhook, etc)
  if (!interaction.guild) return;

  let member = null;

  if (interaction.guild) {
    try {
      member = await interaction.guild.members.fetch(interaction.user.id);
    } catch (err) {
      member = null;
    }
  }

    /* ========= /auction ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'auction') {

    if (!member || !member.roles.cache.has(AUCTION_ROLE_ID)) {
      return interaction.reply({
        content: '❌ You must have the Auction Member role.',
        ephemeral: true
      });
    }

    // Verificar se já existe um leilão ativo no canal
    const activeInChannel = Array.from(activeAuctions.values())
      .some(auction => auction.channelId === interaction.channel.id);

    if (activeInChannel) {
      return interaction.reply({
        content: '❌ There is already an active auction in this channel.',
        ephemeral: true
      });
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
            .setStyle(id === 'description'
              ? TextInputStyle.Paragraph
              : TextInputStyle.Short
            )
            .setRequired(true)
        )
      );
    });

    return interaction.showModal(modal);
  }

  /* ========= /cancel_auction ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'cancel_auction') {

    if (!member.roles.cache.has(MOD_ROLE_ID) && !member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must be a moderator or admin to use this command.', ephemeral: true });
    }

    const auctionId = interaction.options.getString('auction_id');
    const auction = activeAuctions.get(auctionId);

    if (!auction) {
      return interaction.reply({ content: '❌ No active auction found with that ID.', ephemeral: true });
    }

    // Cancelar timeouts
    if (auction.endTimeout) clearTimeout(auction.endTimeout);
    if (auction.reminderTimeouts) auction.reminderTimeouts.forEach(t => clearTimeout(t));
    if (auction.tenMinDmTimeout) clearTimeout(auction.tenMinDmTimeout);

    // Deletar a mensagem do leilão
    const channel = await client.channels.fetch(auction.channelId).catch(() => null);
if (!channel) {
  auction.isUpdating = false;
  activeAuctions.delete(auctionId);

deleteAuction(auctionId);
  return interaction.reply({ content: `✅ Auction ${auctionId} canceled.`, ephemeral: true });
}
    const auctionMessage = await channel.messages.fetch(auction.messageId).catch(() => null);
    if (auctionMessage) await auctionMessage.delete().catch(() => null);

    // Remover do mapa de ativos
    auction.isUpdating = false;
    activeAuctions.delete(auctionId);

    // Notificar o canal
    await channel.send(`❌ Auction ${auctionId} has been canceled by <@${interaction.user.id}>.`);

    return interaction.reply({ content: `✅ Auction ${auctionId} canceled successfully.`, ephemeral: true });
  }

  /* ========= /message ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'message') {

    if (!member.roles.cache.has(MOD_ROLE_ID) && !member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must be a moderator or admin to use this command.', ephemeral: true });
    }

    const modal = new ModalBuilder()
      .setCustomId('message_modal')
      .setTitle('Create Message');

    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('text')
          .setLabel('Message text')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
      )
    );

    return interaction.showModal(modal);
  }

  /* ========= /ticket ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'ticket') {

    if (!member.roles.cache.has(MOD_ROLE_ID) && !member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must be a moderator or admin to use this command.', ephemeral: true });
    }

    const modal = new ModalBuilder()
      .setCustomId('ticket_modal')
      .setTitle('Ticket Setup');

    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('text')
          .setLabel('Ticket message text')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
      )
    );

    return interaction.showModal(modal);
  }

  /* ========= /sell ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'sell') {

    if (!member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ This command is exclusive for admins.', ephemeral: true });
    }

    const item = interaction.options.getString('item');
    const description = interaction.options.getString('description');
    const priceEggEmbryoPair = interaction.options.getNumber('price_egg_embryo_pair');
    const currencyEggEmbryo = interaction.options.getString('currency_egg_embryo');
    const priceAdultPair = interaction.options.getNumber('price_adult_pair');
    const currencyAdult = interaction.options.getString('currency_adult');

    sellDrafts.set(interaction.user.id, {
      seller: interaction.user,
      channel: interaction.channel,
      item,
      description,
      priceEggEmbryoPair,
      currencyEggEmbryo,
      priceAdultPair,
      currencyAdult,
      interaction,
      timeout: null
    });

    await interaction.reply({
      content: '📸 Send sale image(s) now (60 seconds)',
      ephemeral: true
    });

    const draft = sellDrafts.get(interaction.user.id);
    draft.timeout = setTimeout(() => sellDrafts.delete(interaction.user.id), 60000);
  }

  /* ========= /sellitem ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'sellitem') {

    if (!member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ This command is exclusive for admins.', ephemeral: true });
    }

    const item = interaction.options.getString('item');
    const description = interaction.options.getString('description');
    const priceIg = interaction.options.getString('price_ig');
    const currencyIg = interaction.options.getString('currency_ig');
    const priceRmt = interaction.options.getNumber('price_rmt');
    const currencyRmt = interaction.options.getString('currency_rmt');

    sellDrafts.set(interaction.user.id, {
      seller: interaction.user,
      channel: interaction.channel,
      item,
      description,
      priceIg,
      currencyIg,
      priceRmt,
      currencyRmt,
      interaction,
      timeout: null,
      isSellItem: true // Flag para diferenciar no handler
    });

    await interaction.reply({
      content: '📸 Send sale image(s) now (60 seconds)',
      ephemeral: true
    });

    const draft = sellDrafts.get(interaction.user.id);
    draft.timeout = setTimeout(() => sellDrafts.delete(interaction.user.id), 60000);
  }

  /* ========= /review ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'review') {

    if (interaction.channel.id !== REVIEWS_CHANNEL_ID) {
      return interaction.reply({ content: '❌ This command can only be used in the reviews channel.', ephemeral: true });
    }

    const targetUser = interaction.options.getUser('user');
    const stars = interaction.options.getInteger('stars');
    const feedback = interaction.options.getString('feedback');

    // Simples validação (pode adicionar mais, como verificar se houve trade recente)
    if (targetUser.id === interaction.user.id) {
      return interaction.reply({ content: '❌ You cannot review yourself.', ephemeral: true });
    }

    const reviewId = ++counters.review;

    // Armazenar review (aqui assumindo que o reviewer é o buyer e target é seller, mas como bidirectional, talvez inverter baseado em contexto; por simplicidade, armazenamos como is)
    reviews.set(reviewId, {
      reviewerId: interaction.user.id,
      targetId: targetUser.id,
      stars,
      feedback
    });

    // Atualizar stats do target (quem está sendo avaliado)
    let stats = userStats.get(targetUser.id) || { totalStars: 0, reviewCount: 0, reviews: [] };
    stats.totalStars += stars;
    stats.reviewCount++;
    stats.reviews.push({ reviewId, stars, feedback, reviewerId: interaction.user.id });
    userStats.set(targetUser.id, stats);

    // Enviar notificação na sala de reviews
    const reviewsChannel = await client.channels.fetch(REVIEWS_CHANNEL_ID);
    const embed = new EmbedBuilder()
      .setTitle('⭐ | New Review Administered')
      .addFields(
        { name: 'Seller:', value: `<@${targetUser.id}>` }, // Assumindo target como seller
        { name: 'Buyer:', value: `<@${interaction.user.id}>` },
        { name: 'Review ID:', value: `${reviewId}` },
        { name: 'Stars:', value: `${'⭐'.repeat(stars)}` },
        { name: 'Feedback:', value: feedback }
      )
      .setColor(0x8000FF) // Roxo igual às demais embeds
      .setFooter({ text: `OddMan’s Store` });

    await reviewsChannel.send({ embeds: [embed] });

    return interaction.reply({ content: `✅ Review submitted successfully! ID: ${reviewId}`, ephemeral: true });
  }

  /* ========= /memberstats ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'memberstats') {
    const targetUser = interaction.options.getUser('user') || interaction.user;
    const stats = userStats.get(targetUser.id);

    if (!stats || stats.reviewCount === 0) {
      return interaction.reply({ content: `No stats available for <@${targetUser.id}>.`, ephemeral: true });
    }

    const average = (stats.totalStars / stats.reviewCount).toFixed(1);
    const embed = new EmbedBuilder()
      .setTitle(`Member Stats for ${targetUser.username}`)
      .addFields(
        { name: 'Average Stars', value: `${average} ⭐` },
        { name: 'Total Reviews', value: `${stats.reviewCount}` }
      )
      .setColor(0x8000FF)
      .setFooter({ text: `OddMan’s Store` });

    // Opcional: listar reviews recentes
    stats.reviews.slice(-5).forEach(rev => {
      embed.addFields({ name: `Review ${rev.reviewId} from <@${rev.reviewerId}>`, value: `${'⭐'.repeat(rev.stars)} - ${rev.feedback}`, inline: false });
    });

    return interaction.reply({ embeds: [embed], ephemeral: true });
  }

  /* ========= /giveaway ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'giveaway') {

    if (!member.roles.cache.has(MOD_ROLE_ID) && !member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must be a moderator or admin to use this command.', ephemeral: true });
    }

    if (interaction.channel.id !== GIVEAWAY_CHANNEL_ID) {
      return interaction.reply({ content: '❌ This command can only be used in the giveaway channel.', ephemeral: true });
    }

    const modal = new ModalBuilder()
      .setCustomId('giveaway_modal')
      .setTitle('Create Giveaway');

    modal.addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('item')
          .setLabel('What is being given away?')
          .setStyle(TextInputStyle.Paragraph)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId('duration')
          .setLabel('Duration in hours (numbers only)')
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );

    return interaction.showModal(modal);
  }

  /* ========= /clear ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'clear') {

    console.log('USER:', interaction.user.id);
    console.log(
      'ROLES:',
      member.roles.cache.map(r => `${r.name} (${r.id})`)
    );
    console.log('MOD_ROLE_ID:', MOD_ROLE_ID);
    console.log('ADMIN_ROLE_ID:', ADMIN_ROLE_ID);

    if (!member.roles.cache.has(MOD_ROLE_ID) && !member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must be a moderator or admin to use this command.', ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    const channel = interaction.channel;

    let deleted;
    do {
      const fetched = await channel.messages.fetch({ limit: 100 });
      deleted = await channel.bulkDelete(fetched).catch(error => {
        console.error('Failed to delete messages:', error);
        return 0;
      });
    } while (deleted.size >= 100);

    return interaction.editReply({ content: '✅ Channel cleared successfully.', ephemeral: true });
  }

  /* ========= /selldelete ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'selldelete') {

    if (!member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ This command is exclusive for admins.', ephemeral: true });
    }

    const sellId = interaction.options.getString('sell_id');
    const sell = activeSells.get(sellId);

    if (!sell) {
      return interaction.reply({ content: '❌ Sale not found or inactive.', ephemeral: true });
    }

    const channel = await client.channels.fetch(sell.channelId).catch(() => null);
    if (channel) {
      const message = await channel.messages.fetch(sell.messageId).catch(() => null);
      if (message) await message.delete().catch(console.error);
    }

    activeSells.delete(sellId);
    saveActiveSells();

    return interaction.reply({ content: `✅ Sale ${sellId} deleted successfully.`, ephemeral: true });
  }

  /* ========= MODAL SUBMIT ========= */
  if (interaction.isModalSubmit() && interaction.customId === 'auction_modal') {

    const bid = Number(interaction.fields.getTextInputValue('bid'));
    const inc = Number(interaction.fields.getTextInputValue('increment'));
    const currency = interaction.fields.getTextInputValue('currency');

    if (isNaN(bid) || isNaN(inc) || /\d/.test(currency)) {
      return interaction.reply({ content: '❌ Invalid values.', ephemeral: true });
    }

    auctionDrafts.set(interaction.user.id, {
      seller: interaction.user,
      channel: interaction.channel,
      item: interaction.fields.getTextInputValue('item'),
      description: interaction.fields.getTextInputValue('description'),
      bid,
      increment: inc,
      currency,
      interaction,
      timeout: null
    });

    const menu = new StringSelectMenuBuilder()
      .setCustomId('auction_duration')
      .setPlaceholder('Select duration')
      .addOptions(
        { label: '30 Minutes (mod/admin only)', value: '0.5' },
        { label: '12 Hours (Only BPs)', value: '12' },
        { label: '24 Hours', value: '24' },
        { label: '36 Hours (Only RMT)', value: '36' },
        { label: '48 Hours (Only Bases)', value: '48' }
      );

    return interaction.reply({
      content: '⏱ Select auction duration:',
      components: [new ActionRowBuilder().addComponents(menu)],
      ephemeral: true
    });
  }

  /* ========= GIVEAWAY MODAL SUBMIT ========= */
  if (interaction.isModalSubmit() && interaction.customId === 'giveaway_modal') {

    const item = interaction.fields.getTextInputValue('item');
    const duration = Number(interaction.fields.getTextInputValue('duration'));

    if (isNaN(duration) || duration <= 0) {
      return interaction.reply({ content: '❌ Invalid duration.', ephemeral: true });
    }

    giveawayDrafts.set(interaction.user.id, {
      creator: interaction.user,
      channel: interaction.channel,
      item,
      duration,
      interaction,
      timeout: null
    });

    await interaction.reply({
      content: '📸 Send giveaway image(s) now (60 seconds, or none)',
      ephemeral: true
    });

    const draft = giveawayDrafts.get(interaction.user.id);
    draft.timeout = setTimeout(async () => {
      await sendGiveawayEmbed(client, draft);
      giveawayDrafts.delete(interaction.user.id);
    }, 60000);
  }

  /* ========= MESSAGE MODAL SUBMIT ========= */
  if (interaction.isModalSubmit() && interaction.customId === 'message_modal') {

    const text = interaction.fields.getTextInputValue('text');

    messageDrafts.set(interaction.user.id, {
      sender: interaction.user,
      channel: interaction.channel,
      text,
      interaction,
      timeout: null
    });

    await interaction.reply({
      content: '📸 Send message image(s) now (60 seconds, or none)',
      ephemeral: true
    });

    const draft = messageDrafts.get(interaction.user.id);
    draft.timeout = setTimeout(async () => {
      await sendMessageEmbed(client, draft);
      messageDrafts.delete(interaction.user.id);
    }, 60000);
  }

  /* ========= TICKET MODAL SUBMIT ========= */
  if (interaction.isModalSubmit() && interaction.customId === 'ticket_modal') {

    const text = interaction.fields.getTextInputValue('text');

    ticketDrafts.set(interaction.user.id, {
      sender: interaction.user,
      channel: interaction.channel,
      text,
      interaction,
      timeout: null
    });

    await interaction.reply({
      content: '📸 Send ticket image(s) now (60 seconds, or none)',
      ephemeral: true
    });

    const draft = ticketDrafts.get(interaction.user.id);
    draft.timeout = setTimeout(async () => {
      await sendTicketEmbed(client, draft);
      ticketDrafts.delete(interaction.user.id);
    }, 60000);
  }

  /* ========= DURATION ========= */
  if (interaction.isStringSelectMenu() && interaction.customId === 'auction_duration') {

    const draft = auctionDrafts.get(interaction.user.id);
    if (!draft) return;

    const durationHours = Number(interaction.values[0]);

    if (durationHours === 0.5) {

      const isMod = member.roles.cache.has(MOD_ROLE_ID);
      const isAdmin = member.roles.cache.has(ADMIN_ROLE_ID);

      if (!isMod && !isAdmin) {
        return interaction.reply({
          content: '❌ 30 minutes auctions are exclusive for mods and admins.',
          ephemeral: true
        });
      }
    } else if (![12, 24, 36, 48].includes(durationHours)) {
      return interaction.reply({ content: '❌ Invalid duration.', ephemeral: true });
    } else {
      // Validar duração com base na categoria para durations normais
      const categoryId = draft.channel.parentId;
      const allowedDurations = CATEGORY_DURATIONS[categoryId] || [];
      if (!allowedDurations.includes(durationHours)) {
        return interaction.reply({ content: '❌ This duration is not allowed in this channel.', ephemeral: true });
      }
    }

    draft.duration = durationHours;

    await interaction.update({
      content: '📸 Send auction image(s) now (60 seconds)',
      components: [],
      ephemeral: true
    });

    draft.timeout = setTimeout(() => auctionDrafts.delete(interaction.user.id), 60000);
  }

  /* ========= CLOSE ORDER BUTTON ========= */
  if (interaction.isButton() && interaction.customId === 'close_order') {
    await interaction.deferReply({ ephemeral: true });


    if (
      !member.roles.cache.has(MOD_ROLE_ID) &&
      !member.roles.cache.has(ADMIN_ROLE_ID)
    ) {
      return interaction.editReply({
        content: '❌ Only moderators or admins can close orders.',
        ephemeral: true
      });
    }

    await interaction.editReply({
      content: '🛑 Closing order...',
      ephemeral: true
    });

    await interaction.channel.delete().catch(() => null);
  }
  
  /* ========= TICKET BUTTONS ========= */
  if (interaction.isButton() && interaction.customId === 'create_ticket') {
    await interaction.deferReply({ ephemeral: true });

    const guild = interaction.guild;
    const user = interaction.user;

    const ticketChannel = await guild.channels.create({
      name: `ticket-${String(++counters.ticket).padStart(4, '0')}-${user.username}`,
      type: ChannelType.GuildText,
      parent: TICKET_CATEGORY_ID,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel]
        },
        {
          id: user.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
        },
        {
          id: client.user.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
        }
      ]
    });

    await ticketChannel.permissionOverwrites.edit(MOD_ROLE_ID, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true
    });

    await ticketChannel.permissionOverwrites.edit(ADMIN_ROLE_ID, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true
    });

    const closeButton = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('close_ticket')
        .setLabel('Close Ticket')
        .setStyle(ButtonStyle.Danger)
    );

    await sendTicketEmbed(client, {
      channel: ticketChannel,
      images: []
    });

    return interaction.editReply({ content: `✅ Ticket created: ${ticketChannel}`, ephemeral: true });
  }

  if (interaction.isButton() && interaction.customId === 'close_ticket') {
    await interaction.deferReply({ ephemeral: true });

    const channel = interaction.channel;

    await interaction.editReply({ content: '✅ Closing ticket...', ephemeral: true });

    await channel.delete().catch(console.error);
  }

  /* ========= SELL BUTTON ========= */
    if (interaction.isButton() && interaction.customId.startsWith('buy_item:')) {

      const sellId = interaction.customId.split(':')[1];
      const sell = activeSells.get(sellId);

      if (!sell) {
        return interaction.reply({ content: '❌ Sale inactive.', ephemeral: true });
      }

      await interaction.deferReply({ ephemeral: true });

      const guild = interaction.guild;
      const user = interaction.user;

      // 🔎 Procurar order existente do mesmo comprador
      const existingOrder = guild.channels.cache.find(channel =>
        channel.type === ChannelType.GuildText &&
        channel.parentId === TICKET_CATEGORY_ID &&
        channel.permissionOverwrites.cache.has(user.id) &&
        channel.name.startsWith('order-')
      );

      // ✅ Se existir order, apenas REENVIA O MESMO TEXTO ORIGINAL
      if (existingOrder) {

        await existingOrder.send({
      content: `<@&${STORE_ROLE_ID}>`,
      embeds: [buildOrderAddItemEmbed(user, sell)]
    });

        return interaction.editReply({
          content: `✅ Order updated: ${existingOrder}`,
          ephemeral: true
        });
      }

      // 🆕 Criar order nova (texto original, sem alteração)
      const orderChannel = await guild.channels.create({
        name: `order-${String(++counters.order).padStart(4, '0')}-${user.username}`,
        type: ChannelType.GuildText,
        parent: TICKET_CATEGORY_ID,
        permissionOverwrites: [
          {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
          },
          {
            id: user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory
            ]
          },
          {
            id: MOD_ROLE_ID,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory
            ]
          },
          {
            id: ADMIN_ROLE_ID,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory
            ]
          },
          {
            id: client.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory
            ]
          }
        ]
      });

      const closeButton = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId('close_order')
          .setLabel('Close Order')
          .setStyle(ButtonStyle.Danger)
      );

      await orderChannel.send({
      content: `<@&${STORE_ROLE_ID}>`,
      embeds: [buildOrderOpenEmbed(user, sell)],
      components: [closeButton]
    });

      return interaction.editReply({
        content: `✅ Order created: ${orderChannel}`,
        ephemeral: true
      });
    }

  /* ========= BID BUTTONS ========= */
  if (
  interaction.isButton() &&
  (
    interaction.customId.startsWith('bid_min:') ||
    interaction.customId.startsWith('bid_custom:') ||
    interaction.customId.startsWith('bid_auto:')
  )
) {

    const [action, auctionId] = interaction.customId.split(':');
    const auction = activeAuctions.get(auctionId);

    if (!auction) {
      return interaction.reply({ content: '❌ Auction inactive.', ephemeral: true });
    }

    if (interaction.user.id === auction.sellerId) {
      return interaction.reply({ content: '❌ Seller cannot bid.', ephemeral: true });
    }

    const previousHighest = auction.highestBidderId;

    /* ===== BID MIN ===== */
    if (action === 'bid_min') {

      await interaction.deferUpdate();

      if (!auction.hasBids) {
        auction.currentBid = auction.initialBid;
        auction.hasBids = true;
      } else {
        auction.currentBid += auction.minIncrement;
      }

      auction.highestBidderId = interaction.user.id;
      auction.bidders.add(interaction.user.id);

      await interaction.channel.send(
        `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
      );

      if (previousHighest && previousHighest !== interaction.user.id) {
        sendOutbidDM(client, previousHighest, auction);
      }

      sendBidDMToSeller(client, auction.sellerId, auction, auction.currentBid, interaction.user.id);

      checkAntiSniper(client, auction);
scheduleAutoBid(client, auction, interaction.user.id);
      await repostAuction(client, auction);
saveAuction(auction);
    }

    /* ===== CUSTOM BID ===== */
    if (action === 'bid_custom') {

      const modal = new ModalBuilder()
        .setCustomId(`custom_bid:${auctionId}`)
        .setTitle('Custom Bid');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('amount')
            .setLabel('Bid amount (numbers only)')
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        )
      );

      return interaction.showModal(modal);
    }

    /* ===== AUTOBID ===== */
    if (action === 'bid_auto') {

      if (!member || !member.roles.cache.has(AUTOBID_ROLE_ID)) {
  return interaction.reply({
    content: '❌ AutoBid is a premium feature.',
    ephemeral: true
  });
}

      const modal = new ModalBuilder()
        .setCustomId(`auto_bid:${auctionId}`)
        .setTitle('Set Auto-Bid');

      modal.addComponents(
        new ActionRowBuilder().addComponents(
          new TextInputBuilder()
            .setCustomId('max')
            .setLabel('Maximum bid limit (numbers only)')
            .setStyle(TextInputStyle.Short)
            .setRequired(true)
        )
      );

      return interaction.showModal(modal);
    }
  }

  /* ========= CUSTOM BID MODAL ========= */
  if (interaction.isModalSubmit() && interaction.customId.startsWith('custom_bid:')) {

    const auctionId = interaction.customId.split(':')[1];
    const auction = activeAuctions.get(auctionId);

    const amount = Number(interaction.fields.getTextInputValue('amount'));
    if (isNaN(amount)) {
      return interaction.reply({ content: '❌ Invalid bid.', ephemeral: true });
    }

    await interaction.deferReply({ ephemeral: true });

    const previousHighest = auction.highestBidderId;

    if (!auction.hasBids) {
      auction.currentBid = amount;
      auction.hasBids = true;
    } else {
      auction.currentBid = amount;
    }

    auction.highestBidderId = interaction.user.id;
    auction.bidders.add(interaction.user.id);

    await interaction.channel.send(
      `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
    );

    if (previousHighest && previousHighest !== interaction.user.id) {
      sendOutbidDM(client, previousHighest, auction);
    }

    sendBidDMToSeller(client, auction.sellerId, auction, auction.currentBid, interaction.user.id);

    checkAntiSniper(client, auction);
scheduleAutoBid(client, auction, interaction.user.id);
    await repostAuction(client, auction);
    saveAuction(auction);

    await interaction.deleteReply();
  }

 /* ========= AUTOBID MODAL ========= */
if (interaction.isModalSubmit() && interaction.customId.startsWith('auto_bid:')) {

  const auctionId = interaction.customId.split(':')[1];
  const auction = activeAuctions.get(auctionId);

  const max = Number(interaction.fields.getTextInputValue('max'));
  if (isNaN(max) || max <= auction.currentBid) {
    return interaction.reply({
      content: '❌ Max bid must be higher than current bid.',
      ephemeral: true
    });
  }

  if (!auction.autoBids) auction.autoBids = new Map();
  auction.autoBids.set(interaction.user.id, max);
  auction.bidders.add(interaction.user.id);

  // ✅ salva depois de alterar
  saveAuction(auction);

  // se já tem lances e não é o líder, agenda reação
  if (auction.hasBids && auction.highestBidderId !== interaction.user.id) {
    scheduleAutoBid(client, auction, auction.highestBidderId);
  }

  // se leilão vazio, assume imediatamente
  if (!auction.hasBids) {
    auction.currentBid = auction.initialBid;
    auction.hasBids = true;
    auction.highestBidderId = interaction.user.id;

    await interaction.channel.send(
      `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
    );

    sendBidDMToSeller(
      client,
      auction.sellerId,
      auction,
      auction.currentBid,
      interaction.user.id
    );

    checkAntiSniper(client, auction);
    await repostAuction(client, auction);

    // ✅ salva novamente porque o estado mudou
    saveAuction(auction);
  }

  return interaction.reply({
    content: `✅ AutoBid enabled up to **${max} ${auction.currency}**`,
    ephemeral: true
  });
}
};
