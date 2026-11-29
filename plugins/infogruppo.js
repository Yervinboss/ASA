const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_gruppo')

module.exports = {
  ...base,
  nome: 'infogruppo',
  desc: 'Informazioni sul gruppo',
  cmd: ['infogruppo', 'gp'],
  run: async (ctx) => {
    const { meta, admins } = await ctx.infoGruppo(true)
    const testo = [
      `👥 *${sangue(meta.subject || 'Gruppo')}*`,
      '',
      `✧ *Membri* : ${meta.participants.length}`,
      `✧ *Admin* : ${admins.length}`,
      `✧ *Creato il* : ${meta.creation ? new Date(meta.creation * 1000).toLocaleDateString('it-IT') : '-'}`,
      `✧ *Chat* : ${meta.announce ? 'solo admin' : 'tutti'}`,
      `✧ *Modifica info* : ${meta.restrict ? 'solo admin' : 'tutti'}`,
      ...(meta.desc ? ['', meta.desc.slice(0, 300)] : []),
      '',
      config.stile.firma,
    ].join('\n')
    await ctx.nativo(testo, [{ text: '📋 Copia ID', copy: meta.id }])
  },
}
