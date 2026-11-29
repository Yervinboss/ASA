const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['manutenzione'], nome: 'manutenzione', owner: true, sempre: true, categoria: 'proprietario', argomenti: 1,
  descrizione: 'In manutenzione il bot risponde solo ai proprietari', uso: '.manutenzione on/off',
  async run(ctx) {
    const v = ctx.args[0]
    if (!ON.test(v) && !OFF.test(v)) return ctx.errore('Scrivi on oppure off.')
    ctx.stato.manutenzione = ON.test(v)
    ctx.salva()
    await ctx.ok('Manutenzione ' + (ctx.stato.manutenzione ? 'attivata' : 'disattivata') + '.')
  },
}
