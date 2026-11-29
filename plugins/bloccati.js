const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['bloccati'], nome: 'bloccati', owner: true, categoria: 'proprietario',
  descrizione: 'Elenco degli utenti bloccati',
  async run(ctx) {
    const ora = Date.now()
    const lista = Object.entries(ctx.stato.bloccati).filter(([, b]) => !b.scade || b.scade > ora)
    if (!lista.length) return ctx.reply('Nessun utente bloccato.')
    await ctx.reply(cornice('BLOCCATI (' + lista.length + ')', lista.map(([n, b]) =>
      '🚫 ' + n + (b.scade ? ' · ancora ' + durata(b.scade - ora) : '') + '\n    ' + tronca(b.motivo, 40))))
  },
}
