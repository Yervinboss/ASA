module.exports = {
  nome: 'miaid',
  nascosto: true,
  cmd: ['miaid'],
  run: async ({ m, reply }) => {
    await reply('ID: ' + (m.key.participant || m.key.remoteJid))
  },
}
