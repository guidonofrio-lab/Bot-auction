const { EmbedBuilder } = require('discord.js');

async function sendMessageEmbed(client, draft) {
  if (!draft) return;

  const { channel, text, images = [] } = draft;

  const embed = new EmbedBuilder()
    .setDescription(text)
    .setColor(0x8000ff)
    .setFooter({ text: 'Announcement | OddMan’s Store' });

  await channel.send({
    embeds: [embed],
    files: images
  });
}

module.exports = {
  sendMessageEmbed
};
