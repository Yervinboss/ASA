const config = require('../config')

module.exports = {
  nome: 'canalemsg',
  cmd: ['canalemsg'],
  run: async ({ sock, reply }) => {
    const r = await sock.newsletterFetchMessages('jid', config.canale.jid, 5, 0, 0)
    await reply(JSON.stringify(r, null, 1).slice(0, 1500))
  },
}
