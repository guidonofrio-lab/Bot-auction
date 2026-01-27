require('dotenv').config();

const { Client, GatewayIntentBits } = require('discord.js');
const interactionCreateHandler = require('./src/events/interactionCreate');
const { loadActiveAuctions } = require('./src/database/auctionRepository');
const { activeAuctions } = require('./src/utils/state');
const { loadSchema } = require('./src/database/schema');
loadSchema();
const { scheduleReminders, scheduleAutoBid } = require('./src/helpers/auctionCore');
const { endAuction } = require('./src/helpers/endAuction');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.DirectMessages
  ]
});

client.once('ready', () => {
  console.log(`🟢 Logged in as ${client.user.tag}`);

  // 🔁 RESTORE AUCTIONS (SAFE)
  let restored = new Map();
  try {
    restored = loadActiveAuctions();
  } catch (err) {
    console.error('❌ Failed to load auctions:', err);
    return;
  }

  for (const [id, auction] of restored) {
    activeAuctions.set(id, auction);

    const remaining = auction.endTime - Date.now();
    if (remaining <= 0) continue;

    auction.endTimeout = setTimeout(() => {
      endAuction(client, id).catch(console.error);
    }, remaining);

    scheduleReminders(client, auction);

    if (auction.autoBids?.size && auction.highestBidderId) {
      scheduleAutoBid(client, auction, auction.highestBidderId);
    }
  }

  console.log(`♻️ Restored ${activeAuctions.size} auctions`);
});

client.on('interactionCreate', interaction =>
  interactionCreateHandler(client, interaction).catch(console.error)
);

client.login(process.env.DISCORD_TOKEN);
