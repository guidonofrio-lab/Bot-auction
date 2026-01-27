console.log('🚀 Bot starting...');
console.log('NODE_ENV:', process.env.NODE_ENV);
console.log('TOKEN exists?', !!process.env.DISCORD_TOKEN);
console.log('GUILD_ID exists?', !!process.env.GUILD_ID);

console.log('BOOT 1');

require('./src/database/db');
console.log('BOOT 2');

require('./src/database/auctionRepository');
console.log('BOOT 3');

require('./src/events/interactionCreate');
console.log('BOOT 4');

process.on('unhandledRejection', err => {
  console.error('UNHANDLED REJECTION:', err);
});

process.on('uncaughtException', err => {
  console.error('UNCAUGHT EXCEPTION:', err);
});

require('dotenv').config();
require('./src/database/schema');

const {
  endAuction,
  scheduleReminders,
  scheduleAutoBid,
  checkAntiSniper
} = require('./src/helpers/auctionCore');

const { loadSells } = require('./src/database/sellRepository');

const { saveSell } = require('./src/database/sellRepository');

const {
  buildAuctionEmbed,
  buildAuctionButtons,
  repostAuction,
  sendOutbidDM,
  sendTenMinDMs,
  sendBidDMToSeller,
  sendEndDM,
  endGiveaway,
  sendMessageEmbed,
  sendTicketEmbed,
  sendGiveawayEmbed
} = require('./src/helpers');

const {
  CHANNEL_CHECK_INTERVAL,

  AUCTION_ROLE_ID,
  STORE_ROLE_ID,

  VERIFICATION_CHANNEL_ID,
  VERIFICATION_MESSAGE_ID,
  VERIFIED_ROLE_ID,
  VERIFICATION_EMOJI,

  ROLE_REACTION_CHANNEL_ID,
  ROLE_REACTION_MESSAGE_ID,
  ROLE_EMOJI_MAP,

  TICKET_CATEGORY_ID,
  CATEGORY_DURATIONS,

  LOG_CHANNEL_ID,
  REVIEWS_CHANNEL_ID,
  GIVEAWAY_CHANNEL_ID,

  GIVEAWAY_EMOJI
} = require('./src/config/constants');

const {
  auctionDrafts,
  activeAuctions,
  messageDrafts,
  ticketDrafts,
  sellDrafts,
  activeSells,
  giveawayDrafts,
  activeGiveaways,
  counters
} = require('./src/utils/state');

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
const { interactionCreateHandler } = require('./src/interactions');

client.on('interactionCreate', interaction =>
  interactionCreateHandler(client, interaction)
);

const TOKEN = process.env.DISCORD_TOKEN;
const GUILD_ID = process.env.GUILD_ID;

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

  /* =========================
     RESTORE AUCTIONS
  ========================= */
  const { loadActiveAuctions } = require('./src/database/auctionRepository');
  const restoredAuctions = loadActiveAuctions();

  for (const [auctionId, auction] of restoredAuctions) {
  activeAuctions.set(auctionId, auction);

  const remaining = auction.endTime - Date.now();
  if (remaining <= 0) continue;

  // 🔔 END TIMEOUT
  auction.endTimeout = setTimeout(
    () => endAuction(client, auctionId),
    remaining
  );

  // 🔔 REMINDERS (UMA ÚNICA VEZ)
  auction.reminderTimeouts = [];
  auction.tenMinDmTimeout = null;

  scheduleReminders(client, auction);

  // 🤖 AUTOBID
  if (
    auction.autoBids &&
    auction.autoBids.size > 0 &&
    auction.highestBidderId
  ) {
    scheduleAutoBid(client, auction, auction.highestBidderId);
  }
}
  console.log(`🟢 Restored ${activeAuctions.size} active auctions`);

  /* =========================
     RESTORE SELLS
  ========================= */
  const dbSells = loadSells();
  for (const [sellId, sell] of dbSells.entries()) {
    activeSells.set(sellId, sell);
  }

  console.log(`🟢 Restored ${activeSells.size} sells from database`);

  /* =========================
     START CHANNEL CHECKER
  ========================= */
  setTimeout(() => {
  setInterval(checkAuctionChannels, CHANNEL_CHECK_INTERVAL);
}, 10000);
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

    const auctionId = `#${String(++counters.auction).padStart(5, '0')}`;

    const embed = buildAuctionEmbed({ ...auctionDraft, auctionId });
    const buttons = buildAuctionButtons(auctionId);

    const auctionMessage = await auctionDraft.channel.send({
      content: `<@&${AUCTION_ROLE_ID}> Auction for **${auctionDraft.item}**`,
      files,
      embeds: [embed],
      components: [buttons]
    });

    const endTime = Date.now() + (auctionDraft.duration * 60 * 60 * 1000);
    const endTimeout = setTimeout(
  () => endAuction(client, auctionId),
  auctionDraft.duration * 60 * 60 * 1000
);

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

    scheduleReminders(client, auction);
    activeAuctions.set(auctionId, auction);
    const { saveAuction } = require('./src/database/auctionRepository');
    saveAuction(auction);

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

    await sendMessageEmbed(client, { ...messageDraft, images: files });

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

    await sendTicketEmbed(client, { ...ticketDraft, images: files });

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

    const sellId = `#${String(++counters.sell).padStart(5, '0')}`;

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

  // /sell
      priceEggEmbryoPair: sellDraft.priceEggEmbryoPair,
      currencyEggEmbryo: sellDraft.currencyEggEmbryo,
      priceAdultPair: sellDraft.priceAdultPair,
      currencyAdult: sellDraft.currencyAdult,

  // /sellitem
      priceIg: sellDraft.priceIg,
      currencyIg: sellDraft.currencyIg,
      priceRmt: sellDraft.priceRmt,
      currencyRmt: sellDraft.currencyRmt,

      isSellItem: sellDraft.isSellItem || false,

      images: files
    });

    saveSell(activeSells.get(sellId));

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

    giveawayDraft.images = files;

    await sendGiveawayEmbed(client, giveawayDraft);

    giveawayDrafts.delete(message.author.id);
    return;
  }
});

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

if (!process.env.DISCORD_TOKEN) {
  throw new Error('DISCORD_TOKEN is missing');
}

if (!process.env.GUILD_ID) {
  throw new Error('GUILD_ID is missing');
}

console.log('BEFORE LOGIN');

await client.login(process.env.TOKEN);

console.log('AFTER LOGIN');

console.log('🚀 Bot starting...');
/* =========================
   LOGIN
========================= */
client.login(TOKEN)
  .then(() => console.log('🤖 Discord login successful'))
  .catch(err => {
    console.error('❌ Discord login failed:', err);
    process.exit(1);
  });
