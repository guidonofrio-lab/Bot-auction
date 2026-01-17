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

/* =========================
   STORAGE
========================= */
const auctionDrafts = new Map();
const activeAuctions = new Map();

/* =========================
   COMMAND
========================= */
const auctionCommand = new SlashCommandBuilder()
  .setName('auction')
  .setDescription('Create a new auction');

/* =========================
   REGISTER COMMAND
========================= */
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(
    Routes.applicationGuildCommands(client.user.id, GUILD_ID),
    { body: [auctionCommand.toJSON()] }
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

  /* /auction */
  if (interaction.isChatInputCommand() && interaction.commandName === 'auction') {

    if (!interaction.member.roles.cache.has(AUCTION_ROLE_ID)) {
      return interaction.reply({
        content: '❌ You must have the Auction Member role.',
        ephemeral: true
      });
    }

    const modal = new ModalBuilder()
      .setCustomId('auction_modal')
      .setTitle('Create Auction');

    const inputs = [
      ['item', 'Item name'],
      ['description', 'Description'],
      ['bid', 'Starting bid (numbers only)'],
      ['increment', 'Minimum increment (numbers only)'],
      ['currency', 'Currency (text only)']
    ];

    inputs.forEach(([id, label]) => {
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

  /* AUCTION MODAL SUBMIT */
  if (interaction.isModalSubmit() && interaction.customId === 'auction_modal') {

    const bid = interaction.fields.getTextInputValue('bid');
    const inc = interaction.fields.getTextInputValue('increment');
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
      bid: Number(bid),
      increment: Number(inc),
      currency,
      duration: null,
      published: false,
      interaction,
      timeout: null
    });

    const durationMenu = new StringSelectMenuBuilder()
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
      components: [new ActionRowBuilder().addComponents(durationMenu)],
      ephemeral: true
    });
  }

  /* DURATION SELECT */
  if (interaction.isStringSelectMenu() && interaction.customId === 'auction_duration') {

    const draft = auctionDrafts.get(interaction.user.id);
    if (!draft) return;

    draft.duration = Number(interaction.values[0]);

    await interaction.update({
      content: '📸 Send auction image(s) now (60 seconds)',
      components: [],
      ephemeral: true
    });

    draft.timeout = setTimeout(async () => {
      if (!draft.published) {
        auctionDrafts.delete(interaction.user.id);
        try {
          await interaction.editReply({ content: '❌ Auction canceled (no images).' });
        } catch {}
      }
    }, 60000);
  }

  /* BID BUTTONS */
  if (interaction.isButton()) {

    const auction = activeAuctions.get(interaction.message.id);
    if (!auction) {
      return interaction.reply({ content: '❌ Auction inactive.', ephemeral: true });
    }

    if (interaction.user.id === auction.sellerId) {
      return interaction.reply({ content: '❌ Seller cannot bid.', ephemeral: true });
    }

    if (interaction.customId === 'bid_min') {

      auction.currentBid += auction.minIncrement;
      auction.highestBidderId = interaction.user.id;

      await updateAuctionEmbed(interaction.message, auction);

      return interaction.reply({
        content: `✅ Bid placed: ${auction.currentBid} ${auction.currency}`,
        ephemeral: true
      });
    }

    if (interaction.customId === 'bid_custom') {

      const modal = new ModalBuilder()
        .setCustomId(`custom_bid_${interaction.message.id}`)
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
  }

  /* CUSTOM BID MODAL */
  if (interaction.isModalSubmit() && interaction.customId.startsWith('custom_bid_')) {

    const messageId = interaction.customId.replace('custom_bid_', '');
    const auction = activeAuctions.get(messageId);

    if (!auction) {
      return interaction.reply({ content: '❌ Auction inactive.', ephemeral: true });
    }

    const amount = Number(interaction.fields.getTextInputValue('amount'));
    const minAllowed = auction.currentBid + auction.minIncrement;

    if (isNaN(amount) || amount < minAllowed) {
      return interaction.reply({
        content: `❌ Minimum bid: ${minAllowed} ${auction.currency}`,
        ephemeral: true
      });
    }

    auction.currentBid = amount;
    auction.highestBidderId = interaction.user.id;

    const channel = await client.channels.fetch(auction.channelId);
    const message = await channel.messages.fetch(auction.messageId);

    await updateAuctionEmbed(message, auction);

    return interaction.reply({
      content: `✅ Bid placed: ${amount} ${auction.currency}`,
      ephemeral: true
    });
  }
});

/* =========================
   IMAGE HANDLER
========================= */
client.on('messageCreate', async message => {
  if (message.author.bot) return;

  const draft = auctionDrafts.get(message.author.id);
  if (!draft) return;
  if (message.channel.id !== draft.channel.id) return;
  if (message.attachments.size === 0) return;

  const images = [...message.attachments.values()].filter(att =>
    (att.name || '').toLowerCase().match(/\.(png|jpg|jpeg|webp|gif)$/)
  );
  if (images.length === 0) return;

  if (draft.timeout) clearTimeout(draft.timeout);
  draft.published = true;

  const files = [];
  for (const img of images) {
    const res = await fetch(img.url);
    const buffer = Buffer.from(await res.arrayBuffer());
    files.push({ attachment: buffer, name: img.name || 'image.png' });
  }

  await message.delete().catch(() => null);
  await draft.interaction.deleteReply().catch(() => null);

  const embed = new EmbedBuilder()
    .setTitle(draft.item)
    .setDescription(draft.description)
    .setColor(0x00b0f4)
    .addFields(
      { name: 'Seller', value: `<@${draft.seller.id}>`, inline: true },
      { name: 'Current Bid', value: `${draft.bid} ${draft.currency}`, inline: true },
      { name: 'Min Increment', value: `${draft.increment} ${draft.currency}`, inline: true },
      { name: 'Duration', value: `${draft.duration}h`, inline: true },
      { name: 'Highest Bidder', value: 'No bids yet', inline: true }
    )
    .setFooter({ text: 'Auctioneer System' })
    .setTimestamp();

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('bid_min').setLabel('Bid Min Increment').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('bid_custom').setLabel('Custom Bid').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('bid_auto').setLabel('Set Auto-Bid').setStyle(ButtonStyle.Danger)
  );

  await draft.channel.send({ files });

  const auctionMessage = await draft.channel.send({
    embeds: [embed],
    components: [buttons]
  });

  activeAuctions.set(auctionMessage.id, {
    messageId: auctionMessage.id,
    channelId: auctionMessage.channel.id,
    sellerId: draft.seller.id,
    currency: draft.currency,
    minIncrement: draft.increment,
    currentBid: draft.bid,
    highestBidderId: null
  });

  auctionDrafts.delete(message.author.id);
});

/* =========================
   UPDATE EMBED
========================= */
async function updateAuctionEmbed(message, auction) {

  const embed = EmbedBuilder.from(message.embeds[0]);

  embed.setFields(
    { name: 'Current Bid', value: `${auction.currentBid} ${auction.currency}`, inline: true },
    { name: 'Min Increment', value: `${auction.minIncrement} ${auction.currency}`, inline: true },
    { name: 'Highest Bidder', value: auction.highestBidderId ? `<@${auction.highestBidderId}>` : 'No bids yet', inline: true }
  );

  await message.edit({ embeds: [embed] });
}

/* =========================
   LOGIN
========================= */
client.login(TOKEN);
