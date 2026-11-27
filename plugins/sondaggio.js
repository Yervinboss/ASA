module.exports = {
  nome: 'sondaggio',
  categoria: 'strumenti',
  desc: 'Crea un sondaggio',
  uso: 'domanda | opz1 | opz2',
  cmd: ['sondaggio', 'poll'],
  run: async ({ testo, invia, reply, prefisso }) => {
    const multi = /\s--multi\b/i.test(' ' + testo)
    const parti = testo.replace(/\s*--multi\b/i, '').split('|').map(x => x.trim()).filter(Boolean)
    const [domanda, ...opzioni] = parti
    if (!domanda || opzioni.length < 2) {
      return reply(`Uso: ${prefisso}sondaggio Domanda | Opzione 1 | Opzione 2\nAggiungi --multi per scegliere più risposte.`)
    }
    if (opzioni.length > 12) return reply('Massimo 12 opzioni.')
    await invia({
      poll: { name: domanda.slice(0, 200), values: opzioni.map(o => o.slice(0, 100)), selectableCount: multi ? opzioni.length : 1 },
    })
  },
}
