const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['categorie'], nome: 'categorie', categoria: 'bot', sempre: true,
  descrizione: 'Elenco dei comandi diviso per categorie',
  async run(ctx) {
    const cat = categorie(ctx.plugins)
    const voci = [...cat].map(([nome, lista]) => ({
      testo: maiuscola(nome) + ' (' + lista.length + ')',
      esegui: (c) => c.reply(cornice(nome.toUpperCase(), lista.map(p => ctx.prefisso + p.nome + (p.descrizione ? ' — ' + tronca(p.descrizione, 45) : '')))),
    }))
    await ctx.menu('CATEGORIE', voci, { intro: 'Scegli una categoria:' })
  },
}
