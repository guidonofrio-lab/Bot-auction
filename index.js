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
  StringSelectMenuBuilder,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle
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
const AUCTION_ROLE_ID = '1461781456320725156';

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

  if (interaction.isChatInputCommand() && interaction.commandName === 'auction') {

    if (!interaction.member.roles.cache.has(AUCTION_ROLE_ID)) {
      return interaction.reply({ content: '❌ Auction Member role required.', ephemeral: true });
    }

    const modal = new ModalBuilder()
      .setCustomId('auction_modal')
      .setTitle('Create Auction');

    const fields = [
      ['item', 'Item name'],
      ['description', 'Description'],
      ['bid', 'Starting bid (numbers only)'],
      ['increment', 'Minimum increment (numbers only)'],
      ['currency', 'Currency (text only)']
    ];

    fields.forEach(([id, label]) => {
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

    await interaction.showModal(modal);
  }

  if (interaction.isModalSubmit() && interaction.customId === 'auction_modal') {

    const bid = interaction.fields.getTextInputValue('bid');
    const inc = interaction.fields.getTextInputValue('increment');
    const currency = interaction.fields.getTextInputValue('currency');

    if (isNaN(bid) || isNaN(inc) || /\d/.test(currency)) {
      return interaction.reply({ content: '❌ Invalid values.', ephemeral: true });
    }

    auctionDrafts.set(interaction.user.id, {
      seller: interaction.user,
      channel: interaction.channel,
      item: interaction.fields.getTextInputValue('item'),
      description: interaction.fields.getTextInputValue('description'),
      bid: Number(bid),
      increment: Number(inc),
      currency
    });

    const menu = new StringSelectMenuBuilder()
      .setCustomId('auction_duration')
      .setPlaceholder('Select duration')
      .addOptions(
        { label: '12 Hours', value: '12' },
        { label: '24 Hours', value: '24' },
        { label: '36 Hours (RMT Only)', value: '36' },
        { label: '48 Hours (Bases Only)', value: '48' }
      );

    await interaction.reply({
      content: '⏱ Select duration:',
      components: [new ActionRowBuilder().addComponents(menu)],
      ephemeral: true
    });
  }

  if (interaction.isStringSelectMenu() && interaction.customId === 'auction_duration') {

    const draft = auctionDrafts.get(interaction.user.id);
    if (!draft) return;

    draft.duration = Number(interaction.values[0]);
    auctionDrafts.set(interaction.user.id, draft);
    imageSessions.set(interaction.user.id, []);

    await interaction.update({
      content: '📸 Send auction images now (60 seconds)',
      components: [],
      ephemeral: true
    });

    const timeout = setTimeout(async () => {
      const draft = auctionDrafts.get(interaction.user.id);
      if (!draft || draft.published) return;

      auctionDrafts.delete(interaction.user.id);
      imageSessions.delete(interaction.user.id);

     await interaction.followUp({
       content: '❌ Auction canceled (no images).',
       ephemeral: true
     });
   }, 60000);

   // salva o timer no draft
   draft.timeout = timeout;
   auctionDrafts.set(interaction.user.id, draft);
  }
});

// ======================
// IMAGE HANDLER + PUBLISH
// ======================
client.on('messageCreate', async message => {
  if (message.author.bot) return;

  const draft = auctionDrafts.get(message.author.id);
  if (!draft) return;
  if (message.channel.id !== draft.channel.id) return;
  if (message.attachments.size === 0) return;

  const images = imageSessions.get(message.author.id);
  if (!images) return;

  let validImage = null;

  for (const att of message.attachments.values()) {
    const name = att.name?.toLowerCase() || '';
    if (
      name.endsWith('.png') ||
      name.endsWith('.jpg') ||
      name.endsWith('.jpeg') ||
      name.endsWith('.webp') ||
      name.endsWith('.gif')
    ) {
      validImage = att.url;
      break;
    }
  }

  if (!validImage) return;

  // salva imagem PRIMEIRO
  images.push(validImage);
  imageSessions.set(message.author.id, images);

  // agora pode apagar com segurança
  await message.delete().catch(() => null);

  // PUBLICA IMEDIATAMENTE NO PRIMEIRO IMAGE OK
  const embed = new EmbedBuilder()
    .setTitle(draft.item)
    .setDescription(draft.description)
    .setColor(0x00b0f4)
    .setImage(validImage)
    .addFields(
      { name: 'Seller', value: `<@${draft.seller.id}>`, inline: true },
      { name: 'Starting Bid', value: `${draft.bid} ${draft.currency}`, inline: true },
      { name: 'Min Increment', value: `${draft.increment} ${draft.currency}`, inline: true },
      { name: 'Duration', value: `${draft.duration}h`, inline: true },
      { name: 'Status', value: '🟢 ACTIVE', inline: true }
    )
    .setFooter({ text: 'Auctioneer System' })
    .setTimestamp();

  const buttons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('bid_min')
      .setLabel('Bid Min Increment')
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('bid_custom')
      .setLabel('Custom Bid')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId('bid_auto')
      .setLabel('Set Auto-Bid')
      .setStyle(ButtonStyle.Danger)
  );

  await draft.channel.send({ embeds: [embed], components: [buttons] });

  // cleanup
  auctionDrafts.delete(message.author.id);
  imageSessions.delete(message.author.id);
});

// ======================
// LOGIN
// ======================
client.login(TOKEN);
