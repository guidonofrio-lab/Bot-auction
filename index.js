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
  ActionRowBuilder
} = require('discord.js');

// ======================
// CLIENT SETUP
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
// ENV VARIABLES
// ======================
const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;

if (!TOKEN) throw new Error('DISCORD_TOKEN is not defined');
if (!GUILD_ID) throw new Error('GUILD_ID is not defined');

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

  try {
    console.log('Registering slash commands...');
    await rest.put(
      Routes.applicationGuildCommands(client.user.id, GUILD_ID),
      { body: [auctionCommand.toJSON()] }
    );
    console.log('Slash commands registered successfully.');
  } catch (error) {
    console.error('Error registering commands:', error);
  }
}

// ======================
// BOT READY
// ======================
client.once('ready', async () => {
  console.log(`Auctioneer ONLINE as ${client.user.tag}`);
  await registerCommands();
});

// ======================
// INTERACTIONS
// ======================
client.on('interactionCreate', async interaction => {

  // ===== SLASH COMMAND =====
  if (interaction.isChatInputCommand()) {
    if (interaction.commandName === 'auction') {

      const modal = new ModalBuilder()
        .setCustomId('create_auction_modal')
        .setTitle('Create Auction');

      const itemName = new TextInputBuilder()
        .setCustomId('item_name')
        .setLabel('Item name')
        .setStyle(TextInputStyle.Short)
        .setRequired(true);

      const description = new TextInputBuilder()
        .setCustomId('description')
        .setLabel('Item description')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true);

      const startingBid = new TextInputBuilder()
        .setCustomId('starting_bid')
        .setLabel('Starting bid (number only)')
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
  if (interaction.isModalSubmit()) {

    if (interaction.customId === 'create_auction_modal') {

      const item = interaction.fields.getTextInputValue('item_name');
      const description = interaction.fields.getTextInputValue('description');
      const bid = interaction.fields.getTextInputValue('starting_bid');
      const currency = interaction.fields.getTextInputValue('currency');

      // Simple currency validation (no numbers allowed)
      if (/\d/.test(currency)) {
        return interaction.reply({
          content: '❌ Currency field must NOT contain numbers.',
          ephemeral: true
        });
      }

      await interaction.reply({
        content:
          `📦 **Item:** ${item}\n` +
          `📝 **Description:** ${description}\n` +
          `💰 **Starting bid:** ${bid} ${currency}\n\n` +
          `✅ Auction created successfully (next steps coming).`,
        ephemeral: true
      });
    }
  }
});

// ======================
// LOGIN
// ======================
client.login(TOKEN);
