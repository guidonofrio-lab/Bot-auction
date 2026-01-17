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

/* =========================================================
   CONFIGURAÇÕES GERAIS DO BOT
   ========================================================= */

/**
 * Delay (em ms) para execução automática de lances
 * via AutoBid, utilizado para evitar spam
 * e permitir registro visual dos lances
 */
const AUTO_BID_DELAY = 15000;

/* =========================================================
   CLIENTE DISCORD
   ========================================================= */

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers
  ]
});

/* =========================================================
   VARIÁVEIS DE AMBIENTE
   ========================================================= */

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;

/**
 * Cargos utilizados pelo sistema
 * - AUCTION_ROLE_ID: pode criar leilões
 * - AUTOBID_ROLE_ID: pode usar AutoBid
 */
const AUCTION_ROLE_ID = '1461781456320725156';
const AUTOBID_ROLE_ID = '1461781794385952941';

/* =========================================================
   STORAGE EM MEMÓRIA
   ========================================================= */

/**
 * auctionDrafts:
 *  Armazena leilões em criação (antes da imagem)
 * activeAuctions:
 *  Armazena leilões ativos no servidor
 */
const auctionDrafts = new Map();
const activeAuctions = new Map();

/* =========================================================
   COMANDO /auction
   ========================================================= */

const auctionCommand = new SlashCommandBuilder()
  .setName('auction')
  .setDescription('Create a new auction');

/* =========================================================
   REGISTRO DE SLASH COMMANDS
   ========================================================= */

async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(
    Routes.applicationGuildCommands(client.user.id, GUILD_ID),
    { body: [auctionCommand.toJSON()] }
  );
}

/* =========================================================
   READY EVENT
   ========================================================= */

client.once('ready', async () => {
  console.log(`Auctioneer ONLINE as ${client.user.tag}`);
  await registerCommands();
});

/* =========================================================
   INTERACTIONS (SLASH / MODALS / BUTTONS)
   ========================================================= */

client.on('interactionCreate', async interaction => {

  /* =====================================================
     /auction (TRAVA ANTES DO MODAL)
     ===================================================== */
  if (interaction.isChatInputCommand() && interaction.commandName === 'auction') {

    /**
     * TRAVA PRINCIPAL:
     * Impede criar mais de um leilão no mesmo canal
     * antes mesmo do usuário preencher o modal
     */
    const channelHasAuction = [...activeAuctions.values()]
      .some(a => a.channelId === interaction.channel.id);

    if (channelHasAuction) {
      return interaction.reply({
        content: '❌ There is already an active auction in this channel.',
        ephemeral: true
      });
    }

    if (!interaction.member.roles.cache.has(AUCTION_ROLE_ID)) {
      return interaction.reply({
        content: '❌ You must have the Auction Member role.',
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
            .setStyle(
              id === 'description'
                ? TextInputStyle.Paragraph
                : TextInputStyle.Short
            )
            .setRequired(true)
        )
      );
    });

    return interaction.showModal(modal);
  }

  /* =====================================================
     MODAL: CRIAÇÃO DO LEILÃO
     ===================================================== */
  if (interaction.isModalSubmit() && interaction.customId === 'auction_modal') {

    const bid = Number(interaction.fields.getTextInputValue('bid'));
    const inc = Number(interaction.fields.getTextInputValue('increment'));
    const currency = interaction.fields.getTextInputValue('currency');

    if (isNaN(bid) || isNaN(inc) || /\d/.test(currency)) {
      return interaction.reply({
        content: '❌ Invalid values.',
        ephemeral: true
      });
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

  /* =====================================================
     DURAÇÃO DO LEILÃO
     ===================================================== */
  if (interaction.isStringSelectMenu() && interaction.customId === 'auction_duration') {

    const draft = auctionDrafts.get(interaction.user.id);
    if (!draft) return;

    await interaction.update({
      content: '📸 Send auction image(s) now (60 seconds)',
      components: [],
      ephemeral: true
    });

    draft.timeout = setTimeout(() => {
      auctionDrafts.delete(interaction.user.id);
    }, 60000);
  }

  /* =====================================================
     BOTÕES DE LANCE
     ===================================================== */
  if (!interaction.isButton()) return;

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
    );

    return interaction.showModal(modal);
  }

  /* ===== AUTOBID ===== */
  if (action === 'bid_auto') {

    if (!interaction.member.roles.cache.has(AUTOBID_ROLE_ID)) {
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

  /* =====================================================
     MODAL: AUTOBID
     ===================================================== */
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

    auction.autoBids.set(interaction.user.id, max);

    if (auction.hasBids && auction.highestBidderId !== interaction.user.id) {
      scheduleAutoBid(auction, auction.highestBidderId);
    }

    if (!auction.hasBids) {
      auction.currentBid = auction.initialBid;
      auction.highestBidderId = interaction.user.id;
      auction.hasBids = true;

      await interaction.channel.send(
        `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
      );

      await repostAuction(auction);
    }

    return interaction.reply({
      content: `✅ AutoBid enabled up to **${max} ${auction.currency}**`,
      ephemeral: true
    });
  }
});

/* =========================================================
   IMAGE HANDLER (TRAVA DE SEGURANÇA)
   ========================================================= */

client.on('messageCreate', async message => {
  if (message.author.bot) return;

  const draft = auctionDrafts.get(message.author.id);
  if (!draft || message.channel.id !== draft.channel.id || message.attachments.size === 0) return;

  /**
   * TRAVA DE SEGURANÇA:
   * Caso alguém burle o fluxo, bloqueia silenciosamente
   */
  const alreadyActive = [...activeAuctions.values()]
    .some(a => a.channelId === draft.channel.id);

  if (alreadyActive) {
    await message.author.send(
      '❌ There is already an active auction in this channel.'
    ).catch(() => null);

    if (draft.timeout) clearTimeout(draft.timeout);
    auctionDrafts.delete(message.author.id);
    return;
  }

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

  const embed = buildAuctionEmbed(draft);
  const buttons = buildAuctionButtons(auctionId);

  const auctionMessage = await draft.channel.send({
    files,
    embeds: [embed],
    components: [buttons]
  });

  activeAuctions.set(auctionId, {
    auctionId,
    messageId: auctionMessage.id,
    channelId: auctionMessage.channel.id,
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
    description: draft.description
  });

  auctionDrafts.delete(message.author.id);
});

/* =========================================================
   AUTOBID CORE
   ========================================================= */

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

    await repostAuction(auction);
    scheduleAutoBid(auction, bestUser);

  }, AUTO_BID_DELAY);
}

/* =========================================================
   HELPERS
   ========================================================= */

function buildAuctionEmbed(data) {

  return new EmbedBuilder()
    .setTitle(data.item)
    .setDescription(data.description)
    .setColor(0x8000FF) // 🎨 COR FIXA
    .addFields(
      { name: 'Current Bid', value: `${data.currentBid} ${data.currency}`, inline: true },
      { name: 'Min Increment', value: `${data.minIncrement} ${data.currency}`, inline: true },
      {
        name: 'Highest Bidder',
        value: data.highestBidderId ? `<@${data.highestBidderId}>` : 'No bids yet',
        inline: true
      }
    )
    .setFooter({ text: 'Auctioneer System' })
    .setTimestamp();
}

function buildAuctionButtons(auctionId) {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`bid_min:${auctionId}`)
      .setLabel('Bid Min Increment')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`bid_custom:${auctionId}`)
      .setLabel('Custom Bid')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`bid_auto:${auctionId}`)
      .setLabel('Set Auto-Bid')
      .setStyle(ButtonStyle.Danger)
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

/* =========================================================
   LOGIN
   ========================================================= */

client.login(TOKEN);
