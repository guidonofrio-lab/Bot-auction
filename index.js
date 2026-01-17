require('dotenv').config();

const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  StringSelectMenuBuilder
} = require('discord.js');

// ======================
// CLIENT
// ======================
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

// ======================
// ENV
// ======================
const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;

// Role allowed to create auctions
const AUCTION_ROLE_ID = '1461781456320725156'; // Auction Member

// ======================
// SLASH COMMAND
// ======================
const auctionCommand = new SlashCommandBuilder()
  .setName('auction')
  .setDescription('Create a new auction');

// ======================
// REGISTER COMMANDS
// ======================
async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(
    Routes.applicationGuildCommands(client.user.id, GUILD_ID),
    { body: [auctionCommand.toJSON()] }
  );
  console.log('Slash commands registered successfully.');
}

// ======================
// READY
// ======================
client.once('ready', async () => {
  console.log(`Auctioneer ONLINE as ${client.user.tag}`);
  await registerCommands();
});

// ======================
// TEMP STORAGE
// ======================
const auctionDrafts = new Map();
const imageSessions = new Map();

// ======================
// INTERACTIONS
// ======================
client.on('interactionCreate', async interaction => {

  // ===== SLASH COMMAND =====
  if (interaction.isChatInputCommand() && interaction.commandName === 'auction') {

    if (!interaction.member.roles.cache.has(AUCTION_ROLE_ID)) {
      return interaction.reply({
        content: '❌ You must have the **Auction Member** role.',
        ephemeral: true
      });
    }

    const modal = new ModalBuilder()
      .setCustomId('auction_modal')
      .setTitle('Create Auction');

    const item = new TextInputBuilder()
      .setCustomId('item')
      .setLabel('Item name')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    const description = new TextInputBuilder()
      .setCustomId('description')
      .setLabel('Description')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true);

    const bid = new TextInputBuilder()
      .setCustomId('bid')
      .setLabel('Starting bid (numbers only)')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    const increment = new TextInputBuilder()
      .setCustomId('increment')
      .setLabel('Minimum bid increment (numbers only)')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    const currency = new TextInputBuilder()
      .setCustomId('currency')
      .setLabel('Currency (text only)')
      .setStyle(TextInputStyle.Short)
      .setRequired(true);

    modal.addComponents(
      new ActionRowBuilder().addComponents(item),
      new ActionRowBuilder().addComponents(description),
      new ActionRowBuilder().addComponents(bid),
      new ActionRowBuilder().addComponents(increment),
      new ActionRowBuilder().addComponents(currency)
    );

    await interaction.showModal(modal);
  }

  // ===== MODAL SUBMIT =====
  if (interaction.isModalSubmit() && interaction.customId === 'auction_modal') {

    const bid = interaction.fields.getTextInputValue('bid');
    const increment = interaction.fields.getTextInputValue('increment');
    const currency = interaction.fields.getTextInputValue('currency');

    if (isNaN(bid) || isNaN(increment)) {
      return interaction.reply({ content: '❌ Bid values must be numbers.', ephemeral: true });
    }

    if (/\d/.test(currency)) {
      return interaction.reply({ content: '❌ Currency cannot contain numbers.', ephemeral: true });
    }

    auctionDrafts.set(interaction.user.id, {
      creator: interaction.user.id,
      channelId: interaction.channel.id,
      item: interaction.fields.getTextInputValue('item'),
      description: interaction.fields.getTextInputValue('description'),
      bid: Number(bid),
      increment: Number(increment),
      currency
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

    await interaction.reply({
      content: '⏱ Select auction duration:',
      components: [new ActionRowBuilder().addComponents(durationMenu)],
      ephemeral: true
    });
  }

  // ===== DURATION =====
  if (interaction.isStringSelectMenu() && interaction.customId === 'auction_duration') {

    const draft = auctionDrafts.get(interaction.user.id);
    if (!draft) return;

    draft.duration = Number(interaction.values[0]);
    auctionDrafts.set(interaction.user.id, draft);

    imageSessions.set(interaction.user.id, []);

    await interaction.update({
      content:
        `✅ **Auction draft complete**\n\n` +
        `📦 ${draft.item}\n` +
        `💰 ${draft.bid} ${draft.currency}\n` +
        `➕ Min increment: ${draft.increment} ${draft.currency}\n` +
        `⏱ ${draft.duration} hours\n\n` +
        `📸 **Send auction images now (60 seconds)**`,
      components: [],
      ephemeral: true
    });

    // TIMER
    setTimeout(async () => {
      const images = imageSessions.get(interaction.user.id);
      if (!images || images.length === 0) {
        imageSessions.delete(interaction.user.id);
        auctionDrafts.delete(interaction.user.id);

        await interaction.followUp({
          content: '❌ Auction canceled. No images were sent in time.',
          ephemeral: true
        });
      }
    }, 60000);
  }
});

// ======================
// IMAGE LISTENER
// ======================
client.on('messageCreate', async message => {
  if (message.author.bot) return;

  const draft = auctionDrafts.get(message.author.id);
  if (!draft) return;
  if (message.channel.id !== draft.channelId) return;

  if (message.attachments.size === 0) return;

  const images = imageSessions.get(message.author.id);
  if (!images) return;

  for (const attachment of message.attachments.values()) {
    if (attachment.contentType?.startsWith('image/')) {
      images.push(attachment.url);
    }
  }

  imageSessions.set(message.author.id, images);

  await message.reply(`📸 Image received (${images.length})`);
});

// ======================
// LOGIN
// ======================
client.login(TOKEN);
