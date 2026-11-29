const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_comune')

module.exports = {
  ...base,
  nome: 'chiudi',
  desc: 'Solo gli admin possono scrivere',
  admin: true,
  botAdmin: true,
  cmd: ['chiudi', 'close'],
  run: async (ctx) => {
    await ctx.sock.groupSettingUpdate(ctx.jid, 'announcement')
    await ctx.reply('🔒 Gruppo chiuso: scrivono solo gli admin.')
  },
}
