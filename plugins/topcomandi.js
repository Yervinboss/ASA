const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['topcomandi'], nome: 'topcomandi', categoria: 'bot', sempre: true,
  descrizione: 'I comandi più usati',
  async run(ctx) {
    const lista = Object.entries(ctx.stato.comandi).sort((a, b) => b[1] - a[1]).slice(0, 10)
    if (!lista.length) return ctx.reply('Nessun comando usato per ora.')
    const max = lista[0][1]
    await ctx.reply(cornice('TOP COMANDI', lista.map(([n, v], i) => (i + 1) + '. ' + ctx.prefisso + n + '  ·  ' + v + '\n    ' + barra(v, max, 8))))
  },
}
