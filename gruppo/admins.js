const { sangue } = require('../../stile')
const { menzione } = require('../../lib')
const { base, idDi } = require('./_comune')

module.exports = {
  ...base,
  nome: 'admins',
  desc: 'Elenco degli admin',
  cmd: ['admins', 'staff'],
  run: async (ctx) => {
    const { admins } = await ctx.infoGruppo()
    const ids = admins.map(idDi)
    await ctx.invia({ text: ['🛡️ *' + sangue('ADMIN DEL GRUPPO') + '*', '', ...ids.map(j => '➤ ' + menzione(j))].join('\n'), mentions: ids })
  },
}
