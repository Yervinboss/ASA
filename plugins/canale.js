const config = require('../config')
const { serif, maiuscoletto } = require('../stile')

module.exports = {
  nome: 'canale',
  categoria: 'canale',
  desc: 'Il canale ufficiale di Asa',
  cmd: ['canale', 'channel'],
  run: async ({ nativo }) => {
    const testo = [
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
    ].join('\n')
    await nativo(testo, [
      { text: '⚔️ Segui il canale', url: config.canale.link },
      { text: '📋 Copia link', copy: config.canale.link },
    ])
  },
}
