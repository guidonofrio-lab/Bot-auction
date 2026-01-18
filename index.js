require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle,
  REST,
  Routes
} = require('discord.js');

/* =========================
   CONFIG
========================= */
const AUTO_BID_DELAY = 15000;
const SNIPER_EXTENSION = 5 * 60 * 1000; // 5 minutos em ms

/* =========================
   CLIENT
========================= */
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers
  ]
});

/* =========================
   ENV
========================= */
const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;

const AUCTION_ROLE_ID = '1461781456320725156';
const AUTOBID_ROLE_ID = '1461781794385952941';
const ADMIN_ROLE_ID = '1461832208603025552';
const MOD_ROLE_ID = '1461831919649161307';

/* =========================
   STORAGE
========================= */
const auctionDrafts = new Map();
const activeAuctions = new Map();

/* =========================
   COMMANDS
========================= */
const auctionCommand = new SlashCommandBuilder()
  .setName('auction')
  .setDescription('Create a new auction');

const endAuctionCommand = new SlashCommandBuilder()
  .setName('endauction')
  .setDescription('End an active auction (Mod/Admin only)');

/* =========================
   REGISTER COMMANDS
========================= */
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(
    Routes.applicationGuildCommands(client.user.id, GUILD_ID),
    { body: [auctionCommand.toJSON(), endAuctionCommand.toJSON()] }
  );
}

/* =========================
   READY
========================= */
client.once('ready', async () => {
  console.log(`OddMan's BOT ONLINE as ${client.user.tag}`);
  await registerCommands();
});

/* =========================
   INTERACTIONS
========================= */
client.on('interactionCreate', async interaction => {

  /* ========= /auction ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'auction') {

    if (!interaction.member.roles.cache.has(AUCTION_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must have the Auction Member role.', ephemeral: true });
    }

    // Verificar se já existe um leilão ativo no canal
    const activeInChannel = Array.from(activeAuctions.values()).some(auction => auction.channelId === interaction.channel.id);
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
        )
      );
    });

    return interaction.showModal(modal);
  }

  /* ========= /endauction ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'endauction') {

    if (!interaction.member.roles.cache.has(ADMIN_ROLE_ID) && !interaction.member.roles.cache.has(MOD_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must be a Moderator or Admin.', ephemeral: true });
    }

    // Encontrar leilão ativo no canal
    const auction = Array.from(activeAuctions.values()).find(a => a.channelId === interaction.channel.id);
    if (!auction) {
      return interaction.reply({ content: '❌ No active auction in this channel.', ephemeral: true });
    }

    // Encerrar o leilão
    endAuction(auction.auctionId);
    return interaction.reply({ content: '✅ Auction ended.', ephemeral: true });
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
        { label: '12 Hours', value: '12' },
        { label: '24 Hours', value: '24' },
        { label: '36 Hours', value: '36' },
        { label: '48 Hours', value: '48' }
      );

    return interaction.reply({
      content: '⏱ Select auction duration:',
      components: [new ActionRowBuilder().addComponents(menu)],
      ephemeral: true
    });
  }

  /* ========= DURATION ========= */
  if (interaction.isStringSelectMenu() && interaction.customId === 'auction_duration') {

    const draft = auctionDrafts.get(interaction.user.id);
    if (!draft) return;

    const durationHours = Number(interaction.values[0]);
    if (![12, 24, 36, 48].includes(durationHours)) {
      return interaction.reply({ content: '❌ Invalid duration.', ephemeral: true });
    }

    draft.duration = durationHours;

    await interaction.update({
      content: '📸 Send auction image(s) now (60 seconds)',
      components: [],
      ephemeral: true
    });

    draft.timeout = setTimeout(() => auctionDrafts.delete(interaction.user.id), 60000);
  }

  /* ========= BID BUTTONS ========= */
  if (interaction.isButton()) {

    const [action, auctionId] = interaction.customId.split(':');
    const auction = activeAuctions.get(auctionId);

    if (!auction) {
      return interaction.reply({ content: '❌ Auction inactive.', ephemeral: true });
    }

    if (interaction.user.id === auction.sellerId) {
      return interaction.reply({ content: '❌ Seller cannot bid.', ephemeral: true });
    }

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

      await interaction.channel.send(
        `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
      );

      checkAntiSniper(auction);
      scheduleAutoBid(auction, interaction.user.id);
      await repostAuction(auction);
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
        )
      );

      return interaction.showModal(modal);
    }

    /* ===== AUTOBID ===== */
    if (action === 'bid_auto') {

      if (!interaction.member.roles.cache.has(AUTOBID_ROLE_ID)) {
        return interaction.reply({ content: '❌ AutoBid is a premium feature.', ephemeral: true });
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

    if (!auction.hasBids) {
      auction.currentBid = amount;
      auction.hasBids = true;
    } else {
      auction.currentBid = amount;
    }

    auction.highestBidderId = interaction.user.id;

    await interaction.channel.send(
      `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
    );

    checkAntiSniper(auction);
    scheduleAutoBid(auction, interaction.user.id);
    await repostAuction(auction);

    await interaction.deleteReply();
  }

  /* ========= AUTOBID MODAL ========= */
  if (interaction.isModalSubmit() && interaction.customId.startsWith('auto_bid:')) {

    const auctionId = interaction.customId.split(':')[1];
    const auction = activeAuctions.get(auctionId);

    const max = Number(interaction.fields.getTextInputValue('max'));
    if (isNaN(max) || max <= auction.currentBid) {
      return interaction.reply({ content: '❌ Max bid must be higher than current bid.', ephemeral: true });
    }

    auction.autoBids.set(interaction.user.id, max);

    // se já tem lances e não é o líder, agenda reação
    if (auction.hasBids && auction.highestBidderId !== interaction.user.id) {
      scheduleAutoBid(auction, auction.highestBidderId);
    }

    // se leilão vazio, assume imediatamente
    if (!auction.hasBids) {
      auction.currentBid = auction.initialBid;
      auction.highestBidderId = interaction.user.id;
      auction.hasBids = true;

      await interaction.channel.send(
        `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
      );

      checkAntiSniper(auction);
      await repostAuction(auction);
    }

    return interaction.reply({
      content: `✅ AutoBid enabled up to **${max} ${auction.currency}**`,
      ephemeral: true
    });
  }
});

/* =========================
   IMAGE HANDLER & MESSAGE COMMANDS
========================= */
client.on('messageCreate', async message => {
  if (message.author.bot) return;

  // Handler para /message (comando de mensagem para Mod/Admin)
  if (message.content.startsWith('/message ')) {
    if (!message.member.roles.cache.has(ADMIN_ROLE_ID) && !message.member.roles.cache.has(MOD_ROLE_ID)) {
      return message.reply('❌ You must be a Moderator or Admin.').then(m => setTimeout(() => m.delete(), 5000));
    }

    const text = message.content.slice('/message '.length);
    const files = [];
    for (const attachment of message.attachments.values()) {
      const res = await fetch(attachment.url);
      const buffer = Buffer.from(await res.arrayBuffer());
      files.push({ attachment: buffer, name: attachment.name || 'image.png' });
    }

    await message.delete();

    const embed = new EmbedBuilder()
      .setDescription(text)
      .setColor(0x8000FF)
      .setFooter({ text: `Message from ${message.author.tag}` })
      .setTimestamp();

    await message.channel.send({ embeds: [embed], files });
    return;
  }

  const draft = auctionDrafts.get(message.author.id);
  if (!draft || message.channel.id !== draft.channel.id || message.attachments.size === 0) return;

  if (draft.timeout) clearTimeout(draft.timeout);

  const files = [];
  for (const img of message.attachments.values()) {
    const res = await fetch(img.url);
    const buffer = Buffer.from(await res.arrayBuffer());
    files.push({ attachment: buffer, name: img.name || 'image.png' });
  }

  await message.delete().catch(() => null);
  await draft.interaction.deleteReply().catch(() => null);

  const auctionId = `auction_${Date.now()}`;

  const endTime = Date.now() + (draft.duration * 60 * 60 * 1000);
  const endTimeout = setTimeout(() => endAuction(auctionId), draft.duration * 60 * 60 * 1000);

  const auction = {
    auctionId,
    messageId: null, // será definido depois
    channelId: draft.channel.id,
    sellerId: draft.seller.id,
    currency: draft.currency,
    initialBid: draft.bid,
    minIncrement: draft.increment,
    currentBid: draft.bid,
    highestBidderId: null,
    hasBids: false,
    autoBids: new Map(),
    autoBidTimeout: null,
    isUpdating: false,
    images: files,
    item: draft.item,
    description: draft.description,
    duration: draft.duration,
    endTime,
    endTimeout
  };

  const embed = buildAuctionEmbed(auction);
  const buttons = buildAuctionButtons(auctionId);

  const auctionMessage = await draft.channel.send({
    files,
    embeds: [embed],
    components: [buttons]
  });

  auction.messageId = auctionMessage.id;

  activeAuctions.set(auctionId, auction);

  auctionDrafts.delete(message.author.id);
});

/* =========================
   AUTOBID CORE
========================= */
function scheduleAutoBid(auction, lastBidderId) {

  if (auction.autoBidTimeout) return;

  auction.autoBidTimeout = setTimeout(async () => {

    auction.autoBidTimeout = null;

    let bestUser = null;
    let bestLimit = 0;

    for (const [userId, limit] of auction.autoBids.entries()) {
      if (userId === lastBidderId) continue;
      if (limit > auction.currentBid && limit > bestLimit) {
        bestLimit = limit;
        bestUser = userId;
      }
    }

    if (!bestUser) return;

    const nextBid = auction.hasBids
      ? auction.currentBid + auction.minIncrement
      : auction.initialBid;

    if (nextBid > bestLimit) return;

    auction.currentBid = nextBid;
    auction.highestBidderId = bestUser;
    auction.hasBids = true;

    const channel = await client.channels.fetch(auction.channelId);
    await channel.send(
      `<@${bestUser}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
    );

    checkAntiSniper(auction);
    await repostAuction(auction);

    // 🔁 agenda próximo ciclo para outros autobids
    scheduleAutoBid(auction, bestUser);

  }, AUTO_BID_DELAY);
}

/* =========================
   HELPERS
========================= */
function buildAuctionEmbed(data) {

  const currentBid = data.currentBid ?? data.bid;
  const minIncrement = data.minIncrement ?? data.increment;

  return new EmbedBuilder()
    .setTitle(data.item)
    .setDescription(data.description)
    .setColor(0x8000FF)
    .addFields(
      { name: 'Current Bid', value: `${currentBid} ${data.currency}`, inline: true },
      { name: 'Min Increment', value: `${minIncrement} ${data.currency}`, inline: true },
      {
        name: 'Highest Bidder',
        value: data.highestBidderId ? `<@${data.highestBidderId}>` : 'No bids yet',
        inline: true
      }
    )
    .setFooter({ text: `Auction ${data.auctionId}` })
    .setTimestamp();
}

function buildAuctionButtons(auctionId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(`bid_min:${auctionId}`).setLabel('Bid Min Increment').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId(`bid_custom:${auctionId}`).setLabel('Custom Bid').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId(`bid_auto:${auctionId}`).setLabel('Set Auto-Bid').setStyle(ButtonStyle.Danger)
  );
}

async function repostAuction(auction) {

  if (auction.isUpdating) return;
  auction.isUpdating = true;

  try {
    const channel = await client.channels.fetch(auction.channelId);
    const oldMessage = await channel.messages.fetch(auction.messageId).catch(() => null);
    if (oldMessage) await oldMessage.delete().catch(() => null);

    const embed = buildAuctionEmbed(auction);
    const buttons = buildAuctionButtons(auction.auctionId);

    const newMsg = await channel.send({
      files: auction.images,
      embeds: [embed],
      components: [buttons]
    });

    auction.messageId = newMsg.id;
  } finally {
    auction.isUpdating = false;
  }
}

function checkAntiSniper(auction) {
  const timeRemaining = auction.endTime - Date.now();
  if (timeRemaining <= SNIPER_EXTENSION) {
    auction.endTime += SNIPER_EXTENSION;
    clearTimeout(auction.endTimeout);
    auction.endTimeout = setTimeout(() => endAuction(auction.auctionId), auction.endTime - Date.now());
  }
}

async function endAuction(auctionId) {
  const auction = activeAuctions.get(auctionId);
  if (!auction) return;

  const channel = await client.channels.fetch(auction.channelId);
  if (auction.hasBids) {
    await channel.send(`🏁 Auction ended! Winner: <@${auction.highestBidderId}> with **${auction.currentBid} ${auction.currency}**.`);
  } else {
    await channel.send('🏁 Auction ended with no bids.');
  }

  // Remove o leilão ativo (mas a mensagem permanece)
  activeAuctions.delete(auctionId);
}

/* =========================
   LOGIN
========================
