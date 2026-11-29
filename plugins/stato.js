const { cornice, elenco, categorie, tronca, bersagli, identita, numeroDi, coincide, leggiDurata, durata, barra, maiuscola, menzione, config, ON, OFF, senzaPrefisso, owners, persone } = require('./_gestione')

module.exports = {
  cmd: ['stato', 'status'], nome: 'stato', categoria: 'bot', sempre: true,
  descrizione: 'Statistiche e salute del bot',
  async run(ctx) {
    const righe = ctx.sock.asa ? ctx.sock.asa.riepilogo().split('\n') : ['Statistiche non disponibili']
    await ctx.reply(cornice('STATO', [...righe, '', '📡 Ritardo messaggio: ' + Math.max(0, ctx.inizio - ctx.ricevuto) + ' ms']))
  },
}
