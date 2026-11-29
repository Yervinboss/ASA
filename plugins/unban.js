const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['unban', 'sblocca'], nome: 'unban', owner: true, categoria: 'proprietario', argomenti: 0,
  descrizione: 'Toglie il blocco a un utente', uso: '.unban @utente',
  async run(ctx) {
    const gente = await persone(ctx)
    if (!gente.length) return ctx.errore('Menziona qualcuno, rispondi a un suo messaggio o scrivi il numero.')
    let tolti = 0
    for (const { ids } of gente) for (const i of ids) if (ctx.stato.bloccati[i]) { delete ctx.stato.bloccati[i]; tolti++ }
    ctx.salva()
    if (tolti) await ctx.ok('Utente sbloccato.')
    else await ctx.errore('Quell\'utente non era bloccato.')
  },
}
