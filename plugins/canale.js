const config = require('../config')
const { serif, maiuscoletto } = require('../stile')

module.exports = {
  nome: 'canale',
  categoria: 'canale',
  desc: 'Il canale ufficiale di Asa',
  cmd: ['canale', 'channel'],
  run: async ({ reply }) => {
    await reply([
      '╭━━━━━━━━━━━━━━━━━━╮',
      `   📢 *${serif('CANALE UFFICIALE')}*`,
      '╰━━━━━━━━━━━━━━━━━━╯',
      '',
      `_${maiuscoletto('novità, aggiornamenti e comandi nuovi')}_ 🩸`,
      '',
      '──➤ ⚔️ *Segui il canale*',
      config.canale.link,
      '',
      config.stile.firma,
    ].join('\n'))
  },
}
