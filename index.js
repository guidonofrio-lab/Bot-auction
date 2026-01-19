require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  Partials,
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
  Routes,
  PermissionFlagsBits,
  ChannelType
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
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction]
});

/* =========================
   ENV
========================= */
const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;

const AUCTION_ROLE_ID = '1461781456320725156';
const AUTOBID_ROLE_ID = '1461781794385952941';

const MOD_ROLE_ID = process.env.MODERATOR_ROLE_ID;
const ADMIN_ROLE_ID = process.env.ADMIN_ROLE_ID;

const VERIFICATION_CHANNEL_ID = '1462280187512356926';
const VERIFICATION_MESSAGE_ID = '1462285987509178560';
const VERIFIED_ROLE_ID = '1462250487318577353';
const VERIFICATION_EMOJI = '🦖';

const ROLE_REACTION_CHANNEL_ID = '1462515750559547606';
const ROLE_REACTION_MESSAGE_ID = '1462517744200056913';
const ROLE_EMOJI_MAP = {
  '💰': '1461781456320725156',
  '⚔️': '1462513611510513775',
  '🎉': '1462513809410494596',
  '🧬': '1462513906663686236',
  '📜': '1462513993401766002',
  '🦕': '1462514079683051622'
};

const TICKET_CATEGORY_ID = '1462602043347828746';

/* =========================
   STORAGE
========================= */
const auctionDrafts = new Map();
const activeAuctions = new Map();
const messageDrafts = new Map();
const ticketDrafts = new Map();

let auctionCounter = 0;
let ticketCounter = 0;

/* =========================
   COMMANDS
========================= */
const auctionCommand = new SlashCommandBuilder()
  .setName('auction')
  .setDescription('Create a new auction');

const cancelAuctionCommand = new SlashCommandBuilder()
  .setName('cancel_auction')
  .setDescription('Cancel an active auction')
  .addStringOption(option =>
    option.setName('auction_id')
      .setDescription('The ID of the auction to cancel')
      .setRequired(true)
  );

const messageCommand = new SlashCommandBuilder()
  .setName('message')
  .setDescription('Send a message via embed (mod/admin only)');

const ticketCommand = new SlashCommandBuilder()
  .setName('ticket')
  .setDescription('Setup ticket system message (mod/admin only)');

/* =========================
   REGISTER COMMANDS
========================= */
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(
    Routes.applicationGuildCommands(client.user.id, GUILD_ID),
    { body: [auctionCommand.toJSON(), cancelAuctionCommand.toJSON(), messageCommand.toJSON(), ticketCommand.toJSON()] }
  );
}

/* =========================
   READY
========================= */
client.once('ready', async () => {
  console.log(`Auctioneer ONLINE as ${client.user.tag}`);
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
      );
    });

    return interaction.showModal(modal);
  }

  /* ========= /cancel_auction ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'cancel_auction') {

    if (!interaction.member.roles.cache.has(MOD_ROLE_ID) && !interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must be a moderator or admin to use this command.', ephemeral: true });
    }

    const auctionId = interaction.options.getString('auction_id');
    const auction = activeAuctions.get(auctionId);

    if (!auction) {
      return interaction.reply({ content: '❌ No active auction found with that ID.', ephemeral: true });
    }

    // Cancelar o timeout de fim
    if (auction.endTimeout) clearTimeout(auction.endTimeout);
    if (auction.autoBidTimeout) clearTimeout(auction.autoBidTimeout);

    // Deletar a mensagem do leilão
    const channel = await client.channels.fetch(auction.channelId);
    const auctionMessage = await channel.messages.fetch(auction.messageId).catch(() => null);
    if (auctionMessage) await auctionMessage.delete().catch(() => null);

    // Remover do mapa de ativos
    activeAuctions.delete(auctionId);

    // Notificar o canal
    await channel.send(`❌ Auction ${auctionId} has been canceled by <@${interaction.user.id}>.`);

    return interaction.reply({ content: `✅ Auction ${auctionId} canceled successfully.`, ephemeral: true });
  }

  /* ========= /message ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'message') {

    if (!interaction.member.roles.cache.has(MOD_ROLE_ID) && !interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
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

    if (!interaction.member.roles.cache.has(MOD_ROLE_ID) && !interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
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
      await sendMessageEmbed(draft);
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
      await sendTicketEmbed(draft);
      ticketDrafts.delete(interaction.user.id);
    }, 60000);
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

  /* ========= TICKET BUTTONS ========= */
  if (interaction.isButton() && interaction.customId === 'create_ticket') {
    await interaction.deferReply({ ephemeral: true });

    const guild = interaction.guild;
    const user = interaction.user;

    const ticketChannel = await guild.channels.create({
      name: `ticket-${String(++ticketCounter).padStart(4, '0')}-${user.username}`,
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
          id: MOD_ROLE_ID,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
        },
        {
          id: ADMIN_ROLE_ID,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
        },
        {
          id: client.user.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory]
        }
      ]
    });

    const closeButton = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('close_ticket')
        .setLabel('Close Ticket')
        .setStyle(ButtonStyle.Danger)
    );

    await ticketChannel.send({
      content: `Ticket created by <@${user.id}>. Staff will assist you shortly.`,
      components: [closeButton]
    });

    return interaction.editReply({ content: `✅ Ticket created: ${ticketChannel}`, ephemeral: true });
  }

  if (interaction.isButton() && interaction.customId === 'close_ticket') {
    await interaction.deferReply({ ephemeral: true });

    const channel = interaction.channel;

    await interaction.editReply({ content: '✅ Closing ticket...', ephemeral: true });

    await channel.delete().catch(console.error);
  }

  /* ========= BID BUTTONS ========= */
  if (interaction.isButton() && interaction.customId.includes(':')) {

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
   VERIFICATION REACTION HANDLER
========================= */
client.on('messageReactionAdd', async (reaction, user) => {
  if (reaction.partial) {
    try {
      await reaction.fetch();
    } catch (error) {
      console.error('Failed to fetch reaction:', error);
      return;
    }
  }

  if (user.bot) return;

  const guild = reaction.message.guild;
  if (!guild) return;

  // Verification reaction
  if (reaction.message.id === VERIFICATION_MESSAGE_ID && reaction.emoji.name === VERIFICATION_EMOJI) {
    try {
      const member = await guild.members.fetch(user.id);
      const role = guild.roles.cache.get(VERIFIED_ROLE_ID);
      if (role && !member.roles.cache.has(VERIFIED_ROLE_ID)) {
        await member.roles.add(role);
        console.log(`Added verified role to ${user.tag}`);
      }
    } catch (error) {
      console.error('Failed to add verified role:', error);
    }
  }

  // Role assignment reactions
  if (reaction.message.id === ROLE_REACTION_MESSAGE_ID) {
    const roleId = ROLE_EMOJI_MAP[reaction.emoji.name];
    if (roleId) {
      try {
        const member = await guild.members.fetch(user.id);
        const role = guild.roles.cache.get(roleId);
        if (role && !member.roles.cache.has(roleId)) {
          await member.roles.add(role);
          console.log(`Added role ${role.name} to ${user.tag}`);
        }
      } catch (error) {
        console.error('Failed to add role:', error);
      }
    }
  }
});

client.on('messageReactionRemove', async (reaction, user) => {
  if (reaction.partial) {
    try {
      await reaction.fetch();
    } catch (error) {
      console.error('Failed to fetch reaction:', error);
      return;
    }
  }

  if (user.bot) return;

  const guild = reaction.message.guild;
  if (!guild) return;

  // Only handle remove for role assignment, not verification
  if (reaction.message.id === ROLE_REACTION_MESSAGE_ID) {
    const roleId = ROLE_EMOJI_MAP[reaction.emoji.name];
    if (roleId) {
      try {
        const member = await guild.members.fetch(user.id);
        const role = guild.roles.cache.get(roleId);
        if (role && member.roles.cache.has(roleId)) {
          await member.roles.remove(role);
          console.log(`Removed role ${role.name} from ${user.tag}`);
        }
      } catch (error) {
        console.error('Failed to remove role:', error);
      }
    }
  }
});

/* =========================
   IMAGE HANDLER FOR AUCTION
========================= */
client.on('messageCreate', async message => {
  if (message.author.bot) return;

  // Handler para auction images
  const auctionDraft = auctionDrafts.get(message.author.id);
  if (auctionDraft && message.channel.id === auctionDraft.channel.id && message.attachments.size > 0) {
    if (auctionDraft.timeout) clearTimeout(auctionDraft.timeout);

    const files = [];
    for (const img of message.attachments.values()) {
      const res = await fetch(img.url);
      const buffer = Buffer.from(await res.arrayBuffer());
      files.push({ attachment: buffer, name: img.name || 'image.png' });
    }

    await message.delete().catch(() => null);
    await auctionDraft.interaction.deleteReply().catch(() => null);

    const auctionId = `#${String(++auctionCounter).padStart(5, '0')}`;

    const embed = buildAuctionEmbed({ ...auctionDraft, auctionId });
    const buttons = buildAuctionButtons(auctionId);

    const auctionMessage = await auctionDraft.channel.send({
      files,
      embeds: [embed],
      components: [buttons]
    });

    const endTime = Date.now() + (auctionDraft.duration * 60 * 60 * 1000);
    const endTimeout = setTimeout(() => endAuction(auctionId), auctionDraft.duration * 60 * 60 * 1000);

    activeAuctions.set(auctionId, {
      auctionId,
      messageId: auctionMessage.id,
      channelId: auctionMessage.channel.id,
      sellerId: auctionDraft.seller.id,
      currency: auctionDraft.currency,
      initialBid: auctionDraft.bid,
      minIncrement: auctionDraft.increment,
      currentBid: auctionDraft.bid,
      highestBidderId: null,
      hasBids: false,
      autoBids: new Map(),
      autoBidTimeout: null,
      isUpdating: false,
      images: files,
      item: auctionDraft.item,
      description: auctionDraft.description,
      duration: auctionDraft.duration,
      endTime,
      endTimeout
    });

    auctionDrafts.delete(message.author.id);
    return;
  }

  // Handler para message images (ou sem images, mas permite attachments)
  const messageDraft = messageDrafts.get(message.author.id);
  if (messageDraft && message.channel.id === messageDraft.channel.id) {
    if (messageDraft.timeout) clearTimeout(messageDraft.timeout);

    const files = [];
    if (message.attachments.size > 0) {
      for (const img of message.attachments.values()) {
        const res = await fetch(img.url);
        const buffer = Buffer.from(await res.arrayBuffer());
        files.push({ attachment: buffer, name: img.name || 'image.png' });
      }
    }

    await message.delete().catch(() => null);
    await messageDraft.interaction.deleteReply().catch(() => null);

    await sendMessageEmbed({ ...messageDraft, images: files });

    messageDrafts.delete(message.author.id);
    return;
  }

  // Handler para ticket images (ou sem images)
  const ticketDraft = ticketDrafts.get(message.author.id);
  if (ticketDraft && message.channel.id === ticketDraft.channel.id) {
    if (ticketDraft.timeout) clearTimeout(ticketDraft.timeout);

    const files = [];
    if (message.attachments.size > 0) {
      for (const img of message.attachments.values()) {
        const res = await fetch(img.url);
        const buffer = Buffer.from(await res.arrayBuffer());
        files.push({ attachment: buffer, name: img.name || 'image.png' });
      }
    }

    await message.delete().catch(() => null);
    await ticketDraft.interaction.deleteReply().catch(() => null);

    await sendTicketEmbed({ ...ticketDraft, images: files });

    ticketDrafts.delete(message.author.id);
  }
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
  const auctionId = data.auctionId ?? 'N/A'; // Para drafts iniciais, mas como geramos ID antes, sempre terá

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
    .setFooter({ text: `Auction ${auctionId}` })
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

async function sendMessageEmbed(draft) {
  const embed = new EmbedBuilder()
    .setDescription(draft.text)
    .setColor(0x8000FF)
    .setFooter({ text: 'Announcement' })
    .setTimestamp();

  await draft.channel.send({
    files: draft.images || [],
    embeds: [embed]
  });
}

async function sendTicketEmbed(draft) {
  const embed = new EmbedBuilder()
    .setDescription(draft.text)
    .setColor(0x8000FF)
    .setFooter({ text: 'Ticket System' })
    .setTimestamp();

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

/* =========================
   LOGIN
========================= */
client.login(TOKEN);
