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

const fs = require('fs');
const SELLS_FILE = './activeSells.json';

/* =========================
   CONFIG
========================= */
const AUTO_BID_DELAY = 15000;
const SNIPER_EXTENSION = 5 * 60 * 1000; // 5 minutos em ms
const CHANNEL_CHECK_INTERVAL = 30 * 60 * 1000; // 30 minutos

/* =========================
   CLIENT
========================= */
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.DirectMessages
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User]
});

/* =========================
   ENV
========================= */
const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;

const AUCTION_ROLE_ID = '1461781456320725156';
const AUTOBID_ROLE_ID = '1461781794385952941';
const STORE_ROLE_ID = '1462649101496614975';

const MOD_ROLE_ID = process.env.MODERATOR_ROLE_ID;
const ADMIN_ROLE_ID = process.env.ADMIN_ROLE_ID;

const VERIFICATION_CHANNEL_ID = '1462280187512356926';
const VERIFICATION_MESSAGE_ID = '1463269430502097109';
const VERIFIED_ROLE_ID = '1462250487318577353';
const VERIFICATION_EMOJI = '🦖';

const ROLE_REACTION_CHANNEL_ID = '1462515750559547606';
const ROLE_REACTION_MESSAGE_ID = '1463471902013128760';
const ROLE_EMOJI_MAP = {
  '💰': '1461781456320725156',
  '⚔️': '1462513611510513775',
  '🎉': '1462513809410494596',
  '🧬': '1462513906663686236',
  '📜': '1462513993401766002',
  '🦕': '1462514079683051622'
};

const TICKET_CATEGORY_ID = '1462602043347828746';

const CATEGORY_DURATIONS = {
  '1461782523620098233': [12, 24, 36], // RMT
  '1461830930640539762': [12, 24, 36, 48], // Base
  '1461787386550816869': [12, 24], // Ingame
  '1461829563431784600': [12] // Blueprints
};

const LOG_CHANNEL_ID = '1461833885120729333';
const REVIEWS_CHANNEL_ID = '1462942331752808645';
const GIVEAWAY_CHANNEL_ID = '1462748402939858964';
const GIVEAWAY_EMOJI = '🎁';

/* =========================
   STORAGE
========================= */
const auctionDrafts = new Map();
const activeAuctions = new Map();
const messageDrafts = new Map();
const ticketDrafts = new Map();
const sellDrafts = new Map();
const activeSells = new Map();
const reviews = new Map(); // reviewId => {sellerId, buyerId, stars, feedback, auctionId?}
const userStats = new Map(); // userId => {totalStars: 0, reviewCount: 0, reviews: []}
const giveawayDrafts = new Map();
const activeGiveaways = new Map();

let auctionCounter = 0;
let ticketCounter = 0;
let sellCounter = 0;
let orderCounter = 0;
let reviewCounter = 0; // Iniciando em 0 para que o primeiro seja 1
let giveawayCounter = 0;

/* =========================
   LOAD / SAVE SELLS
========================= */
function loadActiveSells() {
  if (fs.existsSync(SELLS_FILE)) {
    try {
      const data = fs.readFileSync(SELLS_FILE, 'utf8');
      const parsed = JSON.parse(data);
      for (const [id, sell] of Object.entries(parsed)) {
        activeSells.set(id, sell);
      }
      console.log(`Carregadas ${activeSells.size} vendas ativas do JSON.`);
    } catch (err) {
      console.error('Erro ao carregar activeSells.json:', err);
    }
  }
}

function saveActiveSells() {
  const serializable = Object.fromEntries(activeSells);
  fs.writeFileSync(SELLS_FILE, JSON.stringify(serializable, null, 2));
}

/* =========================
   COMMANDS
========================= */
const auctionCommand = new SlashCommandBuilder()
  .setName('auction')
  .setDescription('Send this in the chat to create an auction');

const cancelAuctionCommand = new SlashCommandBuilder()
  .setName('cancel_auction')
  .setDescription('Cancel an active auction (mod/admin only)')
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

const sellCommand = new SlashCommandBuilder()
  .setName('sell')
  .setDescription('Announce an item for sale (admin only)')
  .addStringOption(option =>
    option.setName('item')
      .setDescription('Item name')
      .setRequired(true)
  )
  .addStringOption(option =>
    option.setName('description')
      .setDescription('Description')
      .setRequired(true)
  )
  .addNumberOption(option =>
    option.setName('price_egg_embryo_pair')
      .setDescription('Price for egg/embryo pair')
      .setRequired(true)
  )
  .addStringOption(option =>
    option.setName('currency_egg_embryo')
      .setDescription('Currency for egg/embryo pair (text only)')
      .setRequired(true)
  )
  .addNumberOption(option =>
    option.setName('price_adult_pair')
      .setDescription('Price for adult pair')
      .setRequired(true)
  )
  .addStringOption(option =>
    option.setName('currency_adult')
      .setDescription('Currency for adult pair (text only)')
      .setRequired(true)
  );

const sellItemCommand = new SlashCommandBuilder()
  .setName('sellitem')
  .setDescription('Announce an item for sale with dynamic pricing (admin only)')
  .addStringOption(option =>
    option.setName('item')
      .setDescription('Item name')
      .setRequired(true)
  )
  .addStringOption(option =>
    option.setName('description')
      .setDescription('Description')
      .setRequired(true)
  )
  .addStringOption(option =>
    option.setName('price_ig')
      .setDescription('Price for IG (numbers, characters, letters allowed)')
      .setRequired(true)
  )
  .addStringOption(option =>
    option.setName('currency_ig')
      .setDescription('Currency for IG (text only)')
      .setRequired(true)
  )
  .addNumberOption(option =>
    option.setName('price_rmt')
      .setDescription('Price for RMT')
      .setRequired(true)
  )
  .addStringOption(option =>
    option.setName('currency_rmt')
      .setDescription('Currency for RMT (text only)')
      .setRequired(true)
  );

const reviewCommand = new SlashCommandBuilder()
  .setName('review')
  .setDescription('Submit a review for a trade')
  .addUserOption(option =>
    option.setName('user')
      .setDescription('The user to review (seller or buyer)')
      .setRequired(true)
  )
  .addIntegerOption(option =>
    option.setName('stars')
      .setDescription('Stars (1-5)')
      .setRequired(true)
      .setMinValue(1)
      .setMaxValue(5)
  )
  .addStringOption(option =>
    option.setName('feedback')
      .setDescription('Feedback text')
      .setRequired(true)
  );

const memberStatsCommand = new SlashCommandBuilder()
  .setName('memberstats')
  .setDescription('View member stats')
  .addUserOption(option =>
    option.setName('user')
      .setDescription('The user to view stats for (default: yourself)')
      .setRequired(false)
  );

const giveawayCommand = new SlashCommandBuilder()
  .setName('giveaway')
  .setDescription('Create a giveaway (mod/admin only)');

const clearCommand = new SlashCommandBuilder()
  .setName('clear')
  .setDescription('Clear all messages in the channel (mod/admin only)');

const sellDeleteCommand = new SlashCommandBuilder()
  .setName('selldelete')
  .setDescription('Delete an active sale (admin only)')
  .addStringOption(option =>
    option.setName('sell_id')
      .setDescription('The ID of the sale to delete (e.g., #00001)')
      .setRequired(true)
  );

/* =========================
   REGISTER COMMANDS
========================= */
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(
    Routes.applicationGuildCommands(client.user.id, GUILD_ID),
    { body: [auctionCommand.toJSON(), cancelAuctionCommand.toJSON(), messageCommand.toJSON(), ticketCommand.toJSON(), sellCommand.toJSON(), sellItemCommand.toJSON(), reviewCommand.toJSON(), memberStatsCommand.toJSON(), giveawayCommand.toJSON(), clearCommand.toJSON(), sellDeleteCommand.toJSON()] }
  );
}

/* =========================
   READY
========================= */
client.once('ready', async () => {
  console.log(`Auctioneer ONLINE as ${client.user.tag}`);
  await registerCommands();

  loadActiveSells();

  // Iniciar verificação periódica de canais de leilão
  setInterval(checkAuctionChannels, CHANNEL_CHECK_INTERVAL);
  await checkAuctionChannels(); // Executar imediatamente na inicialização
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

    // Cancelar timeouts
    if (auction.endTimeout) clearTimeout(auction.endTimeout);
    if (auction.autoBidTimeout) clearTimeout(auction.autoBidTimeout);
    if (auction.reminderTimeouts) auction.reminderTimeouts.forEach(t => clearTimeout(t));
    if (auction.tenMinDmTimeout) clearTimeout(auction.tenMinDmTimeout);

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

  /* ========= /sell ========= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'sell') {

    if (!interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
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

    if (!interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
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

    const reviewId = ++reviewCounter;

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

    if (!interaction.member.roles.cache.has(MOD_ROLE_ID) && !interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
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

    if (!interaction.member.roles.cache.has(MOD_ROLE_ID) && !interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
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

    if (!interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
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
      await sendGiveawayEmbed(draft);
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

    if (durationHours === 0.5) {
      if (!interaction.member.roles.cache.has(MOD_ROLE_ID) && !interaction.member.roles.cache.has(ADMIN_ROLE_ID)) {
        return interaction.reply({ content: '❌ 30 minutes auctions are exclusive for mods and admins.', ephemeral: true });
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
      content: `<@${user.id}>, please describe what you need here and the staff will assist you shortly. <@&${MOD_ROLE_ID}> <@&${ADMIN_ROLE_ID}>`,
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

    const orderChannel = await guild.channels.create({
      name: `order-${String(++orderCounter).padStart(4, '0')}-${user.username}`,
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
        .setCustomId('close_order')
        .setLabel('Close Order')
        .setStyle(ButtonStyle.Danger)
    );

    await orderChannel.send({
      content: `<@${user.id}>, do you want a egg/embryo or adult pair? \nWhat is the payment method? \nItem: **${sell.item}**, \nDescription: **${sell.description}**, \nPrice Egg/Embryo pair: **${sell.priceEggEmbryoPair} ${sell.currencyEggEmbryo}**.\nPrice Adult pair: **${sell.priceAdultPair} ${sell.currencyAdult}**. \n<@&${STORE_ROLE_ID}>`,
      components: [closeButton]
    });

    return interaction.editReply({ content: `✅ Order created: ${orderChannel}`, ephemeral: true });
  }

  if (interaction.isButton() && interaction.customId === 'close_order') {
    await interaction.deferReply({ ephemeral: true });

    const channel = interaction.channel;

    await interaction.editReply({ content: '✅ Closing order...', ephemeral: true });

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
        sendOutbidDM(previousHighest, auction);
      }

      sendBidDMToSeller(auction.sellerId, auction, auction.currentBid, interaction.user.id);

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
      sendOutbidDM(previousHighest, auction);
    }

    sendBidDMToSeller(auction.sellerId, auction, auction.currentBid, interaction.user.id);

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
    auction.bidders.add(interaction.user.id);

    // se já tem lances e não é o líder, agenda reação
    if (auction.hasBids && auction.highestBidderId !== interaction.user.id) {
      scheduleAutoBid(auction, auction.highestBidderId);
    }

    // se leilão vazio, assume imediatamente
    if (!auction.hasBids) {
      auction.currentBid = auction.initialBid;
      auction.hasBids = true;

      await interaction.channel.send(
        `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
      );

      sendBidDMToSeller(auction.sellerId, auction, auction.currentBid, interaction.user.id);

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
   IMAGE HANDLER
========================= */
client.on('messageCreate', async message => {
  if (message.author.bot) return;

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
      content: `<@&${AUCTION_ROLE_ID}> Auction for **${auctionDraft.item}**`,
      files,
      embeds: [embed],
      components: [buttons]
    });

    const endTime = Date.now() + (auctionDraft.duration * 60 * 60 * 1000);
    const endTimeout = setTimeout(() => endAuction(auctionId), auctionDraft.duration * 60 * 60 * 1000);

    const auction = {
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
      startTime: Date.now(),
      endTime,
      endTimeout,
      reminderTimeouts: [],
      tenMinDmTimeout: null,
      bidders: new Set()
    };

    scheduleReminders(auction);
    activeAuctions.set(auctionId, auction);

    auctionDrafts.delete(message.author.id);
    return;
  }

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
    return;
  }

  const sellDraft = sellDrafts.get(message.author.id);
  if (sellDraft && message.channel.id === sellDraft.channel.id && message.attachments.size > 0) {
    if (sellDraft.timeout) clearTimeout(sellDraft.timeout);

    const files = [];
    for (const img of message.attachments.values()) {
      const res = await fetch(img.url);
      const buffer = Buffer.from(await res.arrayBuffer());
      files.push({ attachment: buffer, name: img.name || 'image.png' });
    }

    await message.delete().catch(() => null);
    await sellDraft.interaction.deleteReply().catch(() => null);

    const sellId = `#${String(++sellCounter).padStart(5, '0')}`;

    const embed = new EmbedBuilder()
      .setTitle(sellDraft.item)
      .setDescription(sellDraft.description)
      .addFields(
        { name: 'Price Egg/Embryo Pair', value: `${sellDraft.priceEggEmbryoPair} ${sellDraft.currencyEggEmbryo}`, inline: true },
        { name: 'Price Adult Pair', value: `${sellDraft.priceAdultPair} ${sellDraft.currencyAdult}`, inline: true }
      )
      .setColor(0x8000FF)
      .setFooter({ text: `Sell ${sellId} | OddMan’s Store` });

    const buttons = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(`buy_item:${sellId}`)
        .setLabel('Buy this item')
        .setStyle(ButtonStyle.Success)
    );

    const sellMessage = await sellDraft.channel.send({
      files,
      embeds: [embed],
      components: [buttons]
    });

    activeSells.set(sellId, {
      sellId,
      messageId: sellMessage.id,
      channelId: sellMessage.channel.id,
      sellerId: sellDraft.seller.id,
      item: sellDraft.item,
      description: sellDraft.description,
      priceEggEmbryoPair: sellDraft.priceEggEmbryoPair,
      currencyEggEmbryo: sellDraft.currencyEggEmbryo,
      priceAdultPair: sellDraft.priceAdultPair,
      currencyAdult: sellDraft.currencyAdult,
      images: files
    });

    saveActiveSells();

    sellDrafts.delete(message.author.id);
    return;
  }

  const giveawayDraft = giveawayDrafts.get(message.author.id);
  if (giveawayDraft && message.channel.id === giveawayDraft.channel.id) {
    if (giveawayDraft.timeout) clearTimeout(giveawayDraft.timeout);

    const files = [];
    if (message.attachments.size > 0) {
      for (const img of message.attachments.values()) {
        const res = await fetch(img.url);
        const buffer = Buffer.from(await res.arrayBuffer());
        files.push({ attachment: buffer, name: img.name || 'image.png' });
      }
    }

    await message.delete().catch(() => null);
    await giveawayDraft.interaction.deleteReply().catch(() => null);

    await sendGiveawayEmbed({ ...giveawayDraft, images: files });

    giveawayDrafts.delete(message.author.id);
    return;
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

    const previousHighest = auction.highestBidderId;

    const nextBid = auction.hasBids
      ? auction.currentBid + auction.minIncrement
      : auction.initialBid;

    if (nextBid > bestLimit) return;

    auction.currentBid = nextBid;
    auction.highestBidderId = bestUser;
    auction.hasBids = true;
    auction.bidders.add(bestUser);

    const channel = await client.channels.fetch(auction.channelId);
    await channel.send(
      `<@${bestUser}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
    );

    if (previousHighest && previousHighest !== bestUser) {
      sendOutbidDM(previousHighest, auction);
    }

    sendBidDMToSeller(auction.sellerId, auction, auction.currentBid, bestUser);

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

  const initialBid = data.initialBid ?? data.bid; // Correção para drafts iniciais
  const currentBid = data.currentBid ?? initialBid;
  const minIncrement = data.minIncrement ?? data.increment;
  const auctionId = data.auctionId ?? 'N/A';
  const startUnix = Math.floor((data.startTime ?? Date.now()) / 1000);

  return new EmbedBuilder()
    .setTitle(data.item)
    .setDescription(data.description)
    .setColor(0x8000FF)
    .addFields(
      { name: 'Initial Bid', value: `${initialBid} ${data.currency}`, inline: true },
      { name: 'Current Bid', value: `${currentBid} ${data.currency}`, inline: true },
      { name: 'Min Increment', value: `${minIncrement} ${data.currency}`, inline: true },
      { name: 'Duration', value: `${data.duration} hours`, inline: true },
      {
        name: 'Highest Bidder',
        value: data.highestBidderId ? `<@${data.highestBidderId}>` : 'No bids yet',
        inline: true
      },
      {
        name: 'Started At',
        value: `<t:${startUnix}:t> • <t:${startUnix}:R>`,
        inline: true
      }
    )
    .setFooter({ text: `Auction ${auctionId} | OddMan’s Store` });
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
    auction.endTime = Date.now() + SNIPER_EXTENSION;
    clearTimeout(auction.endTimeout);
    auction.endTimeout = setTimeout(() => endAuction(auction.auctionId), auction.endTime - Date.now());

    // Enviar mensagem no canal
    client.channels.fetch(auction.channelId).then(channel => {
      channel.send('Anti-sniper activated! Auction extended by 5 minutes.');
    }).catch(console.error);

    // Cancelar e reagendar reminders
    auction.reminderTimeouts.forEach(t => clearTimeout(t));
    auction.reminderTimeouts = [];
    if (auction.tenMinDmTimeout) clearTimeout(auction.tenMinDmTimeout);
    scheduleReminders(auction);
  }
}

async function endAuction(auctionId) {
  const auction = activeAuctions.get(auctionId);
  if (!auction) return;

  const channel = await client.channels.fetch(auction.channelId);
  if (auction.hasBids) {
    const embed = new EmbedBuilder()
      .setTitle('Auction Ended')
      .setDescription(`Winner: <@${auction.highestBidderId}> with **${auction.currentBid} ${auction.currency}**.`)
      .setColor(0x8000FF)
      .setFooter({ text: `OddMan’s Store` });

    await channel.send({ embeds: [embed] });
    sendEndDM(auction.highestBidderId, auction, true);
    sendEndDM(auction.sellerId, auction, false);
  } else {
    const embed = new EmbedBuilder()
      .setTitle('Auction Ended')
      .setDescription('Auction ended with no bids.')
      .setColor(0x8000FF)
      .setFooter({ text: `OddMan’s Store` });

    await channel.send({ embeds: [embed] });
    sendEndDM(auction.sellerId, auction, false);
  }

  // Send log to log channel
  const logChannel = await client.channels.fetch(LOG_CHANNEL_ID);
  const logEmbed = new EmbedBuilder()
    .setTitle(`Auction Log: ${auction.item}`)
    .setDescription(auction.description)
    .addFields(
      { name: 'Seller', value: `<@${auction.sellerId}>`, inline: true },
      { name: 'Duration', value: `${auction.duration} hours`, inline: true },
      { name: 'Initial Bid', value: `${auction.initialBid} ${auction.currency}`, inline: true },
      { name: 'Final Bid', value: `${auction.currentBid} ${auction.currency}`, inline: true },
      { name: 'Winner', value: auction.highestBidderId ? `<@${auction.highestBidderId}>` : 'No bids', inline: true },
      { name: 'Channel', value: `<#${auction.channelId}>`, inline: true }
    )
    .setColor(0x8000FF)
    .setFooter({ text: `OddMan’s Store` });

  await logChannel.send({ embeds: [logEmbed] });

  // Remove o leilão ativo (mas a mensagem permanece)
  activeAuctions.delete(auctionId);
}

async function sendMessageEmbed(draft) {
  const embed = new EmbedBuilder()
    .setDescription(draft.text)
    .setColor(0x8000FF)
    .setFooter({ text: 'Announcement | OddMan’s Store' });

  await draft.channel.send({
    files: draft.images || [],
    embeds: [embed]
  });
}

async function sendTicketEmbed(draft) {
  const embed = new EmbedBuilder()
    .setDescription(draft.text)
    .setColor(0x8000FF)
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

async function sendGiveawayEmbed(draft) {
  const giveawayId = `#${String(++giveawayCounter).padStart(5, '0')}`;

  const endTime = Date.now() + draft.duration * 60 * 60 * 1000;
  const endUnix = Math.floor(endTime / 1000);

  const embed = new EmbedBuilder()
    .setTitle(`Giveaway: ${draft.item}`)
    .setDescription('To participate, react with 🎁 to this message.\nThe bot will ignore other reactions.')
    .addFields(
      { name: 'Created by', value: `<@${draft.creator.id}>`, inline: true },
      { name: 'Ends at', value: `<t:${endUnix}:F>`, inline: true }
    )
    .setColor(0x8000FF)
    .setFooter({ text: `Giveaway ${giveawayId} | OddMan’s Store` });

  const giveawayMessage = await draft.channel.send({
    files: draft.images || [],
    embeds: [embed]
  });

  await giveawayMessage.react(GIVEAWAY_EMOJI);

  const endTimeout = setTimeout(() => endGiveaway(giveawayId), draft.duration * 60 * 60 * 1000);

  activeGiveaways.set(giveawayId, {
    giveawayId,
    messageId: giveawayMessage.id,
    channelId: giveawayMessage.channel.id,
    item: draft.item,
    endTime,
    endTimeout
  });
}

async function endGiveaway(giveawayId) {
  const giveaway = activeGiveaways.get(giveawayId);
  if (!giveaway) return;

  const channel = await client.channels.fetch(giveaway.channelId);
  const message = await channel.messages.fetch(giveaway.messageId).catch(() => null);
  if (!message) {
    activeGiveaways.delete(giveawayId);
    return;
  }

  const reaction = message.reactions.cache.get(GIVEAWAY_EMOJI);
  if (reaction) {
    const users = await reaction.users.fetch();
    const participants = users.filter(user => !user.bot);
    if (participants.size > 0) {
      const winner = participants.random();
      await channel.send(`🎉 The winner of the giveaway **${giveaway.item}** is <@${winner.id}>! Congratulations!`);
    } else {
      await channel.send(`❌ The giveaway **${giveaway.item}** ended without participants.`);
    }
  } else {
    await channel.send(`❌ The giveaway **${giveaway.item}** ended without reactions.`);
  }

  activeGiveaways.delete(giveawayId);
}

function scheduleReminders(auction) {
  const durationMs = auction.duration * 60 * 60 * 1000;
  const reminders = [];

  switch (auction.duration) {
    case 0.5:
      reminders.push({ time: 15 * 60 * 1000, text: '15 minutes' }); // 15min
      reminders.push({ time: 5 * 60 * 1000, text: '5 minutes' }); // 5min
      break;
    case 12:
      reminders.push({ time: durationMs / 2, text: '6 hours' }); // 6h
      reminders.push({ time: 30 * 60 * 1000, text: '30 minutes' }); // 30min
      break;
    case 24:
      reminders.push({ time: durationMs / 2, text: '12 hours' }); // 12h
      reminders.push({ time: durationMs / 4, text: '6 hours' }); // 6h
      reminders.push({ time: 30 * 60 * 1000, text: '30 minutes' }); // 30min
      break;
    case 36:
      reminders.push({ time: 24 * 60 * 60 * 1000, text: '24 hours' }); // 24h
      reminders.push({ time: 12 * 60 * 60 * 1000, text: '12 hours' }); // 12h
      reminders.push({ time: 6 * 60 * 60 * 1000, text: '6 hours' }); // 6h
      reminders.push({ time: 30 * 60 * 1000, text: '30 minutes' }); // 30min
      break;
    case 48:
      reminders.push({ time: 36 * 60 * 60 * 1000, text: '36 hours' }); // 36h
      reminders.push({ time: 24 * 60 * 60 * 1000, text: '24 hours' }); // 24h
      reminders.push({ time: 12 * 60 * 60 * 1000, text: '12 hours' }); // 12h
      reminders.push({ time: 6 * 60 * 60 * 1000, text: '6 hours' }); // 6h
      reminders.push({ time: 30 * 60 * 1000, text: '30 minutes' }); // 30min
      break;
  }

  reminders.forEach(rem => {
    const timeoutMs = auction.endTime - Date.now() - rem.time;
    if (timeoutMs > 0) {
      const t = setTimeout(async () => {
        const channel = await client.channels.fetch(auction.channelId);
        await channel.send(`<@&${AUCTION_ROLE_ID}> Auction for **${auction.item}** ending in ${rem.text}!`);
      }, timeoutMs);
      auction.reminderTimeouts.push(t);
    }
  });

  // Schedule 10min DM to bidders
  const tenMinMs = auction.endTime - Date.now() - 10 * 60 * 1000;
  if (tenMinMs > 0) {
    auction.tenMinDmTimeout = setTimeout(() => sendTenMinDMs(auction), tenMinMs);
  }
}

async function sendOutbidDM(userId, auction) {
  try {
    const user = await client.users.fetch(userId);
    const channel = await client.channels.fetch(auction.channelId);
    await user.send(`Your bid on **${auction.item}** was outbid. Check it now in ${channel.url}`);
  } catch (error) {
    console.error('Failed to send outbid DM:', error);
  }
}

async function sendTenMinDMs(auction) {
  for (const bidderId of auction.bidders) {
    try {
      const user = await client.users.fetch(bidderId);
      const channel = await client.channels.fetch(auction.channelId);
      await user.send(`The auction for **${auction.item}** is ending in 10 minutes! Check it in ${channel.url}`);
    } catch (error) {
      console.error('Failed to send 10min DM:', error);
    }
  }
}

async function sendBidDMToSeller(sellerId, auction, bidAmount, bidderId) {
  try {
    const user = await client.users.fetch(sellerId);
    const channel = await client.channels.fetch(auction.channelId);
    await user.send(`New bid on your auction for **${auction.item}** in ${channel}: **${bidAmount} ${auction.currency}** by <@${bidderId}>.`);
  } catch (error) {
    console.error('Failed to send bid DM to seller:', error);
  }
}

async function sendEndDM(userId, auction, isWinner) {
  try {
    const user = await client.users.fetch(userId);
    const channel = await client.channels.fetch(auction.channelId);
    const guild = channel.guild;
    let msg;
    if (auction.hasBids) {
      msg = `The auction for **${auction.item}** (Description: ${auction.description}) has ended with winning bid **${auction.currentBid} ${auction.currency}**.`;
      if (isWinner) {
        msg += ` You won! Contact the seller <@${auction.sellerId}> to complete the trade. See details in: ${channel.url}`;
      } else {
        msg += ` The winner is <@${auction.highestBidderId}>. Contact them to complete the trade. See details in: ${channel.url}`;
      }
    } else {
      msg = `Your auction for **${auction.item}** (Description: ${auction.description}) has ended with no bids. See details in: ${channel.url}`;
    }
    await user.send(msg);
  } catch (error) {
    console.error('Failed to send end DM:', error);
  }
}

/* =========================
   CHANNEL CHECKER
========================= */
async function checkAuctionChannels() {
  const guild = await client.guilds.fetch(GUILD_ID);
  for (const categoryId of Object.keys(CATEGORY_DURATIONS)) {
    const category = await guild.channels.fetch(categoryId).catch(() => null);
    if (category && category.type === ChannelType.GuildCategory) {
      for (const channel of category.children.cache.values()) {
        if (channel.type === ChannelType.GuildText) {
          const isActive = Array.from(activeAuctions.values()).some(a => a.channelId === channel.id);
          if (!isActive) {
            const messages = await channel.messages.fetch({ limit: 1 }).catch(() => null);
            const lastMessage = messages?.first();
            if (!lastMessage || lastMessage.content !== 'There is currently no active auction in this channel.\nRoom is free — use /auction to start a new auction!') {
              await channel.send('There is currently no active auction in this channel.\nRoom is free — use /auction to start a new auction!');
            }
          }
        }
      }
    }
  }
}

/* =========================
   LOGIN
========================= */
client.login(TOKEN);
