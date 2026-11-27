const config = require('../config')
const { intestazione } = require('../stile')
const { durata, megabyte, numeroDi } = require('../lib')

module.exports = {
  nome: 'info',
  categoria: 'strumenti',
  desc: 'Informazioni sul bot',
  cmd: ['info', 'stato', 'bot'],
  run: async ({ speciale, sock, plugins, prefisso }) => {
    const righe = [
      ['Nome', config.nome],
      ['Numero', numeroDi(sock.user?.id) || '-'],
      ['Prefisso', prefisso],
      ['Comandi', String(new Set(plugins.values()).size)],
      ['Attiva da', durata(process.uptime() * 1000)],
      ['RAM', megabyte(process.memoryUsage().rss)],
      ['Node', process.version],
    ]
    const riserva = [intestazione('🤖', 'info'), '', ...righe.map(([k, v]) => `✧ *${k}* : ${v}`), '', config.stile.firma].join('\n')
    await speciale({
      disclaimerText: config.stile.firma,
      richResponse: [
        { text: `Informazioni su ${config.nome}` },
        { title: 'Stato del bot', table: [{ isHeading: true, items: ['Voce', 'Valore'] }, ...righe.map(items => ({ isHeading: false, items }))] },
      ],
    }, riserva)
  },
}
