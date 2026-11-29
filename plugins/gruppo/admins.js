const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_comune')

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
