const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['soloadmin'], nome: 'soloadmin', admin: true, sempre: true, categoria: 'gruppo', argomenti: 1,
  descrizione: 'Solo gli admin possono usare i comandi nel gruppo', uso: '.soloadmin on/off',
  async run(ctx) {
    const v = ctx.args[0]
    if (!ON.test(v) && !OFF.test(v)) return ctx.errore('Scrivi on oppure off.')
    ctx.impostazioni.soloAdmin = ON.test(v)
    ctx.salva()
    await ctx.ok('Modalità solo admin ' + (ctx.impostazioni.soloAdmin ? 'attivata' : 'disattivata') + '.')
  },
}
