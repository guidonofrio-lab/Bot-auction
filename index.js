import { Client, GatewayIntentBits } from "discord.js";
import dotenv from "dotenv";
import "./src/db.js";
import { handleCommand, handleModal, imageWait } from "./src/interactions.js";

dotenv.config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

client.once("ready", () => {
  console.log("Auctioneer ONLINE");
});

client.on("interactionCreate", async (i) => {
  if (i.isChatInputCommand() && i.commandName === "auction") handleCommand(i);
  if (i.isModalSubmit() && i.customId === "auctionCreate") handleModal(i);
});

client.on("messageCreate", async (msg) => {
  const waiting = imageWait.get(msg.author.id);
  if (!waiting || msg.attachments.size === 0) return;

  imageWait.delete(msg.author.id);

  const embed = {
    title: `Auction Started: ${waiting.data.getTextInputValue("item")}`,
    description: waiting.data.getTextInputValue("desc"),
    image: { url: msg.attachments.first().url }
  };

  msg.channel.send({ embeds: [embed] });
});

client.login(process.env.TOKEN);
