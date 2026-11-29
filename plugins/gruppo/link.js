const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_comune')

module.exports = {
  ...base,
  nome: 'link',
  desc: 'Link di invito del gruppo',
  admin: true,
  botAdmin: true,
  cmd: ['link', 'linkgruppo'],
  run: async (ctx) => {
    const url = 'https://chat.whatsapp.com/' + await ctx.sock.groupInviteCode(ctx.jid)
    await ctx.nativo(`🔗 *${sangue('LINK DEL GRUPPO')}*\n${url}`, [{ text: '🌐 Apri', url }, { text: '📋 Copia', copy: url }])
  },
}
