const { box } = require('../stile')

module.exports = {
  nome: 'calc',
  categoria: 'strumenti',
  desc: 'Calcolatrice',
  uso: '<operazione>',
  cmd: ['calc', 'calcola'],
  run: async ({ testo, reply, prefisso }) => {
    if (!testo) return reply(`Uso: ${prefisso}calc 12*(3+4)\nOperatori: + - * / % ^ ( )`)
    const espr = testo
      .replace(/,/g, '.')
      .replace(/(?<=[\d)])\s*[x×]\s*(?=[\d(])/gi, '*')
      .replace(/÷/g, '/')
      .replace(/\^/g, '**')
    if (espr.length > 100 || !/^[\d\s+\-*/%().]+$/.test(espr)) return reply('Posso calcolare solo numeri e + - * / % ^ ( )')
    let r
    try { r = Function('"use strict"; return (' + espr + ')')() } catch { return reply('Operazione non valida.') }
    if (typeof r !== 'number' || !Number.isFinite(r)) return reply('Il risultato non è un numero valido.')
    await reply(box('🧮', 'calcolatrice', [`✧ *Operazione* : ${testo}`, `✧ *Risultato* : ${Math.round(r * 1e10) / 1e10}`], 'strumenti'))
  },
}
