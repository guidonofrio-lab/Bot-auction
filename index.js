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

// Roles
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
// TEMP STORAGE (memory)
// ======================
const auctionDrafts = new Map();

// ======================
// INTERACTIONS
// ======================
client.on('interactionCreate', async interaction => {

  // ===== SLASH COMMAND =====
  if (interaction.isChatInputCommand()) {

    if (interaction.commandName === 'auction') {

      // Role check
      if (!interaction.member.roles.cache.has(AUCTION_ROLE_ID)) {
        return interaction.reply({
          content: '❌ You must have the **Auction Member** role to create auctions.',
          ephemeral: true
        });
      }

      const modal = new ModalBuilder()
        .setCustomId('auction_modal')
        .setTitle('Create Auction');

      const itemName = new TextInputBuilder()
        .setCustomId('item')
        .setLabel('Item name')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const description = new TextInputBuilder()
        .setCustomId('description')
        .setLabel('Description')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      const startingBid = new TextInputBuilder()
        .setCustomId('bid')
        .setLabel('Starting bid (numbers only)')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const currency = new TextInputBuilder()
        .setCustomId('currency')
        .setLabel('Currency (text only, no numbers)')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      modal.addComponents(
        new ActionRowBuilder().addComponents(itemName),
        new ActionRowBuilder().addComponents(description),
        new ActionRowBuilder().addComponents(startingBid),
        new ActionRowBuilder().addComponents(currency)
      );

      await interaction.showModal(modal);
    }
  }

  // ===== MODAL SUBMIT =====
  if (interaction.isModalSubmit() && interaction.customId === 'auction_modal') {

    const item = interaction.fields.getTextInputValue('item');
    const description = interaction.fields.getTextInputValue('description');
    const bid = interaction.fields.getTextInputValue('bid');
    const currency = interaction.fields.getTextInputValue('currency');

    if (/\d/.test(currency)) {
      return interaction.reply({
        content: '❌ Currency must NOT contain numbers.',
        ephemeral: true
      });
    }

    auctionDrafts.set(interaction.user.id, {
      item,
      description,
      bid,
      currency,
      channelId: interaction.channel.id
    });

    const durationMenu = new StringSelectMenuBuilder()
      .setCustomId('auction_duration')
      .setPlaceholder('Select auction duration')
      .addOptions(
        { label: '12 Hours', value: '12' },
        { label: '24 Hours', value: '24' },
        { label: '36 Hours (RMT only)', value: '36' },
        { label: '48 Hours (Bases only)', value: '48' }
      );

    await interaction.reply({
      content: '⏱ Select the auction duration:',
      components: [new ActionRowBuilder().addComponents(durationMenu)],
      ephemeral: true
    });
  }

  // ===== DURATION SELECT =====
  if (interaction.isStringSelectMenu() && interaction.customId === 'auction_duration') {

    const draft = auctionDrafts.get(interaction.user.id);
    if (!draft) {
      return interaction.reply({
        content: '❌ Auction draft not found.',
        ephemeral: true
      });
    }

    const duration = interaction.values[0];

    draft.duration = duration;
    auctionDrafts.set(interaction.user.id, draft);

    await interaction.update({
      content:
        `✅ **Auction draft complete**\n\n` +
        `📦 Item: ${draft.item}\n` +
        `💰 Starting bid: ${draft.bid} ${draft.currency}\n` +
        `⏱ Duration: ${duration} hours\n\n` +
        `📸 Next step: send auction images (coming next).`,
      components: [],
      ephemeral: true
    });
  }
});

// ======================
// LOGIN
// ======================
client.login(TOKEN);
