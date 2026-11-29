const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_comune')

module.exports = {
  ...base,
  nome: 'tutti',
  desc: 'Tagga tutti i membri',
  uso: '[messaggio]',
  admin: true,
  cmd: ['tutti', 'tagall', 'everyone'],
  run: async (ctx) => {
    const testo = `📢 *${sangue('ATTENZIONE')}*\n${ctx.testo || 'Chiamata generale!'}`
    try {
      await ctx.invia({ text: testo + '\n\n@all', mentionAll: true })
    } catch {
      const { meta } = await ctx.infoGruppo()
      const ids = meta.participants.map(idDi)
      await ctx.invia({ text: testo + '\n\n' + ids.map(menzione).join(' '), mentions: ids })
    }
  },
}
