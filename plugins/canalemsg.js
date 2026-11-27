const config = require('../config')

module.exports = {
  nome: 'canalemsg',
  categoria: 'canale',
  nascosto: true,
  owner: true,
  desc: 'Ultimi messaggi del canale (debug)',
  cmd: ['canalemsg'],
  run: async ({ sock, reply }) => {
    if (!config.canale.jid) return reply('Manca canale.jid in config.js. Usa prima .canaleid <link>.')
    const r = await sock.newsletterFetchMessages('jid', config.canale.jid, 5, 0, 0)
    await reply(JSON.stringify(r, null, 1).slice(0, 1500))
  },
}
