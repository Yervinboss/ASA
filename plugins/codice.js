const config = require('../config')

const LINGUE = ['css', 'html', 'javascript', 'typescript', 'python', 'golang', 'rust', 'c', 'c#', 'c++', 'bash', 'bat', 'powershell']
const ALIAS = { js: 'javascript', ts: 'typescript', py: 'python', go: 'golang', sh: 'bash', cpp: 'c++', cs: 'c#', ps: 'powershell', ps1: 'powershell' }

module.exports = {
  nome: 'codice',
  categoria: 'strumenti',
  desc: 'Mostra il codice colorato',
  uso: '<linguaggio> <codice>',
  cmd: ['codice', 'code'],
  run: async ({ args, testo, citato, speciale, reply, prefisso }) => {
    const primo = (args[0] || '').toLowerCase()
    const lingua = ALIAS[primo] || (LINGUE.includes(primo) ? primo : null)
    let codice = lingua ? testo.slice(args[0].length).trim() : testo
    if (!codice && citato?.testo) codice = citato.testo
    if (!codice) {
      return reply(`Uso: ${prefisso}codice <linguaggio> <codice>\nOppure rispondi a un messaggio con ${prefisso}codice js\nLinguaggi: ${LINGUE.join(', ')}`)
    }
    const l = lingua || 'javascript'
    await speciale({
      disclaimerText: config.stile.firma,
      headerText: '## Codice ' + l,
      contentText: '---',
      code: codice,
      language: l,
      footerText: config.nome,
    }, '```' + codice + '```')
  },
}
