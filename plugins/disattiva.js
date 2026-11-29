const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['disattiva'], nome: 'disattiva', admin: true, sempre: true, categoria: 'gruppo', argomenti: 1,
  descrizione: 'Spegne un comando in questo gruppo', uso: '.disattiva nomecomando',
  async run(ctx) {
    const p = ctx.plugins.get(senzaPrefisso(ctx.args[0], ctx.prefisso))
    if (!p) return ctx.errore('Comando non trovato.')
    if (p.sempre || p.owner) return ctx.errore('Questo comando non si può disattivare.')
    const imp = ctx.impostazioni
    if (!imp.disattivati.includes(p.nome)) imp.disattivati.push(p.nome)
    ctx.salva()
    await ctx.ok(ctx.prefisso + p.nome + ' disattivato in questo gruppo.')
  },
}
