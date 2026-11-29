const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['guida'], nome: 'guida', categoria: 'bot', sempre: true, argomenti: 1,
  descrizione: 'Dettagli su un comando', uso: '.guida nomecomando',
  async run(ctx) {
    const p = ctx.plugins.get(senzaPrefisso(ctx.args[0], ctx.prefisso))
    if (!p) return ctx.errore('Comando non trovato.')
    const permessi = [p.owner && 'solo proprietario', p.admin && 'solo admin', p.botAdmin && 'il bot deve essere admin', p.gruppo && 'solo gruppi', p.privato && 'solo privato'].filter(Boolean)
    await ctx.reply(cornice(ctx.prefisso + p.nome, [
      ...(p.descrizione ? [p.descrizione, ''] : []),
      'Alias: ' + p.cmd.map(c => ctx.prefisso + c).join('  '),
      ...(p.uso ? ['Uso: ' + p.uso] : []),
      'Categoria: ' + maiuscola(p.categoria || p.cat || 'altro'),
      'Permessi: ' + (permessi.join(', ') || 'tutti'),
      ...(p.cooldown ? ['Attesa: ' + p.cooldown / 1000 + 's'] : []),
    ]))
  },
}
