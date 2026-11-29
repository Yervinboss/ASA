const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['attiva'], nome: 'attiva', admin: true, sempre: true, categoria: 'gruppo', argomenti: 1,
  descrizione: 'Riaccende un comando spento in questo gruppo', uso: '.attiva nomecomando',
  async run(ctx) {
    const p = ctx.plugins.get(senzaPrefisso(ctx.args[0], ctx.prefisso))
    if (!p) return ctx.errore('Comando non trovato.')
    const imp = ctx.impostazioni
    if (!imp.disattivati.includes(p.nome)) return ctx.errore('Quel comando era già attivo.')
    imp.disattivati = imp.disattivati.filter(x => x !== p.nome)
    ctx.salva()
    await ctx.ok(ctx.prefisso + p.nome + ' riattivato.')
  },
}
