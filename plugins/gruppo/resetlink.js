const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_comune')

module.exports = {
  ...base,
  nome: 'resetlink',
  desc: 'Annulla e rigenera il link',
  admin: true,
  botAdmin: true,
  cmd: ['resetlink', 'revoca'],
  run: async (ctx) => {
    await ctx.sock.groupRevokeInvite(ctx.jid)
    await ctx.reply(`✅ Link annullato. Scrivi ${ctx.prefisso}link per quello nuovo.`)
  },
}
