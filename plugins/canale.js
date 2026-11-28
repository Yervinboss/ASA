const config = require('../config')
const { maiuscoletto, sangue, intestazione } = require('../stile')

module.exports = {
  nome: 'canale',
  categoria: 'canale',
  desc: 'Il canale ufficiale di Asa',
  cmd: ['canale', 'channel'],
  run: async ({ nativo }) => {
    const testo = [
      intestazione('📢', 'canale ufficiale', 'canale'),
      '',
      `_${maiuscoletto('novità, aggiornamenti e comandi nuovi')}_ 🩸`,
      '',
      `──➤ ⛓️ *${sangue('SEGUI IL CANALE')}*`,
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
