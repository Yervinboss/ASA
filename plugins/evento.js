const config = require('../config')
const { intestazione } = require('../stile')

module.exports = {
  nome: 'evento',
  categoria: 'gruppo',
  desc: 'Crea un evento con data e ora',
  uso: 'nome | minuti | descrizione',
  cmd: ['evento', 'event'],
  run: async ({ testo, invia, reply, prefisso }) => {
    const [nome, minuti, ...desc] = testo.split('|').map(x => x.trim())
    if (!nome) return reply(`Uso: ${prefisso}evento Serata giochi | 60 | Ci vediamo qui!\n(i minuti sono tra quanto inizia, di base 60)`)
    const tra = Math.min(Math.max(parseInt(minuti, 10) || 60, 1), 60 * 24 * 30)
    const inizio = new Date(Date.now() + tra * 60000)
    const fine = new Date(inizio.getTime() + 2 * 3600000)
    try {
      await invia({ event: { name: '⚔️ ' + nome, description: desc.join(' | ') || config.menu.citazione, startDate: inizio, endDate: fine } })
    } catch (e) {
      console.log('Evento non inviabile, uso il testo ->', e.message)
      await reply([intestazione('🗓️', 'evento', 'gruppo'), '', `✧ *${nome}*`, `✧ *Inizio* : ${inizio.toLocaleString('it-IT')}`, '', config.stile.firma].join('\n'))
    }
  },
}
