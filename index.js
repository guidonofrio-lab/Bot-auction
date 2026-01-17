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

  /* ================= AUCTION COMMAND ================= */
  if (interaction.isChatInputCommand() && interaction.commandName === 'auction') {

    if (!interaction.member.roles.cache.has(AUCTION_ROLE_ID)) {
      return interaction.reply({ content: '❌ You must have the Auction Member role.', ephemeral: true });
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

  /* ================= BID BUTTONS ================= */
  if (interaction.isButton()) {

    const auction = activeAuctions.get(interaction.message.id);
    if (!auction) return interaction.reply({ content: '❌ Auction inactive.', ephemeral: true });

    if (interaction.user.id === auction.sellerId) {
      return interaction.reply({ content: '❌ Seller cannot bid.', ephemeral: true });
    }

    // 🔑 ACK IMEDIATO
    await interaction.deferUpdate();

    /* ===== BID MIN ===== */
    if (interaction.customId === 'bid_min') {

      auction.currentBid += auction.minIncrement;
      auction.highestBidderId = interaction.user.id;

      await interaction.channel.send(
        `<@${interaction.user.id}> has bid **${auction.currentBid} ${auction.currency}** on the auction!`
      );

      const channel = await client.channels.fetch(auction.channelId);
      const currentMessage = await channel.messages.fetch(auction.messageId);

      await repostAuction(currentMessage, auction);
    }

    /* ===== CUSTOM BID ===== */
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

  /* ================= CUSTOM BID MODAL ================= */
  if (interaction.isModalSubmit() && interaction.customId.startsWith('custom_bid_')) {

    const messageId = interaction.customId.replace('custom_bid_', '');
    const auction = activeAuctions.get(messageId);
    if (!auction) return interaction.reply({ content: '❌ Auction inactive.', ephemeral: true });

    const amount = Number(interaction.fields.getTextInputValue('amount'));
    const minAllowed = auction.currentBid + auction.minIncrement;

    if (isNaN(amount) || amount < minAllowed) {
      return interaction.reply({
        content: `❌ Minimum bid is ${minAllowed} ${auction.currency}`,
        ephemeral: true
      });
    }

    await interaction.deferReply({ ephemeral: true });

    auction.currentBid = amount;
    auction.highestBidderId = interaction.user.id;

    await interaction.channel.send(
      `<@${interaction.user.id}> has bid **${amount} ${auction.currency}** on the auction!`
    );

    const channel = await client.channels.fetch(auction.channelId);
    const currentMessage = await channel.messages.fetch(auction.messageId);

    await repostAuction(currentMessage, auction);

    return interaction.deleteReply();
  }
});

/* ================= IMAGE HANDLER ================= */
client.on('messageCreate', async message => {
  if (message.author.bot) return;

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

  const embed = buildAuctionEmbed(draft, null);
  const buttons = buildAuctionButtons();

  const auctionMessage = await draft.channel.send({
    files,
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
    highestBidderId: null,
    images: files
  });

  auctionDrafts.delete(message.author.id);
});

/* ================= HELPERS ================= */
function buildAuctionEmbed(data, highestBidder) {
  return new EmbedBuilder()
    .setTitle(data.item || 'Auction')
    .setDescription(data.description || '')
    .setColor(0x00b0f4)
    .addFields(
      { name: 'Current Bid', value: `${data.currentBid ?? data.bid} ${data.currency}`, inline: true },
      { name: 'Min Increment', value: `${data.minIncrement ?? data.increment} ${data.currency}`, inline: true },
      {
        name: 'Highest Bidder',
        value: highestBidder ? `<@${highestBidder}>` : 'No bids yet',
        inline: true
      }
    )
    .setFooter({ text: 'Auctioneer System' })
    .setTimestamp();
}

function buildAuctionButtons() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('bid_min').setLabel('Bid Min Increment').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('bid_custom').setLabel('Custom Bid').setStyle(ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('bid_auto').setLabel('Set Auto-Bid').setStyle(ButtonStyle.Danger)
  );
}

async function repostAuction(oldMessage, auction) {
  const channel = oldMessage.channel;

  const embed = buildAuctionEmbed(auction, auction.highestBidderId);
  const buttons = buildAuctionButtons();

  await oldMessage.delete().catch(() => null);

  const newMessage = await channel.send({
    files: auction.images,
    embeds: [embed],
    components: [buttons]
  });

  activeAuctions.delete(oldMessage.id);
  activeAuctions.set(newMessage.id, { ...auction, messageId: newMessage.id });
}

/* ================= LOGIN ================= */
client.login(TOKEN);
