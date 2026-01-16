import {
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  Collection
} from "discord.js";

export const imageWait = new Collection();

export async function handleCommand(interaction) {
  if (!interaction.member.roles.cache.has(process.env.SELLER_ROLE_ID))
    return interaction.reply({ content: "No permission.", ephemeral: true });

  if (!process.env.AUCTION_CHANNEL_IDS.split(",").includes(interaction.channelId))
    return interaction.reply({ content: "Wrong channel.", ephemeral: true });

  const modal = new ModalBuilder()
    .setCustomId("auctionCreate")
    .setTitle("Create Auction")
    .addComponents(
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("item")
          .setLabel("Item Name")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("desc")
          .setLabel("Description")
          .setStyle(TextInputStyle.Paragraph)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("currency")
          .setLabel("Currency (text only)")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("start")
          .setLabel("Starting Bid")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      ),
      new ActionRowBuilder().addComponents(
        new TextInputBuilder()
          .setCustomId("duration")
          .setLabel("Duration (12h / 24h / 36h / 48h)")
          .setStyle(TextInputStyle.Short)
          .setRequired(true)
      )
    );

  await interaction.showModal(modal);
}

export async function handleModal(interaction) {
  const currency = interaction.fields.getTextInputValue("currency");
  if (/\d/.test(currency))
    return interaction.reply({ content: "Currency cannot contain numbers.", ephemeral: true });

  await interaction.reply({
    content: "Send the item images now. You have **60 seconds**.",
    ephemeral: true
  });

  imageWait.set(interaction.user.id, {
    interaction,
    data: interaction.fields
  });
}
