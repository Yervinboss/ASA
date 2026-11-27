const os = require('os')
const config = require('../config')
const { intestazione } = require('../stile')
const { durata, megabyte } = require('../lib')

module.exports = {
  nome: 'ping',
  categoria: 'strumenti',
  desc: 'Velocità e stato del bot',
  cmd: ['ping'],
  run: async ({ nativo, ricevuto, prefisso }) => {
    const ms = Math.max(0, Date.now() - ricevuto)
    const testo = [
      intestazione('🏓', 'ping'),
      '',
      `✧ *Risposta* : ${ms} ms`,
      `✧ *Attiva da* : ${durata(process.uptime() * 1000)}`,
      `✧ *RAM bot* : ${megabyte(process.memoryUsage().rss)}`,
      `✧ *RAM server* : ${megabyte(os.totalmem() - os.freemem())} / ${megabyte(os.totalmem())}`,
      `✧ *Node* : ${process.version}`,
      '',
      config.stile.firma,
    ].join('\n')
    await nativo(testo, [
      { text: '🔄 Riprova', id: prefisso + 'ping' },
      { text: '📜 Menu', id: prefisso + 'menu' },
    ])
  },
}
