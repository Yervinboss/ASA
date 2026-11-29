const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['ban', 'blocca'], nome: 'ban', owner: true, categoria: 'proprietario', argomenti: 0,
  descrizione: 'Il bot ignora un utente (anche a tempo)', uso: '.ban @utente [2h] [motivo]',
  async run(ctx) {
    const gente = await persone(ctx)
    if (!gente.length) return ctx.errore('Menziona qualcuno, rispondi a un suo messaggio o scrivi il numero.')
    const parole = ctx.args.filter(a => !/^@?\d{5,}$/.test(a))
    const tempo = /^\d+[smhgd]$/i.test(parole[0] || '') ? leggiDurata(parole.shift()) : null
    const motivo = parole.join(' ') || 'nessun motivo'
    const fatti = []
    for (const { jid, ids } of gente) {
      if (ids.some(i => owners().includes(i))) { await ctx.errore('Non posso bloccare un proprietario.'); continue }
      for (const i of ids) ctx.stato.bloccati[i] = { motivo, da: numeroDi(ctx.chi), quando: Date.now(), ...(tempo ? { scade: Date.now() + tempo } : {}) }
      fatti.push(jid)
    }
    if (!fatti.length) return
    ctx.salva()
    await ctx.reply(cornice('BAN', [
      ...fatti.map(j => '🚫 ' + menzione(j)),
      'Durata: ' + (tempo ? durata(tempo) : 'per sempre'),
      'Motivo: ' + motivo,
    ]), { mentions: fatti })
  },
}
