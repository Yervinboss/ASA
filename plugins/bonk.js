const { bersagli, numeroDi } = require('../lib')
const { sangue, maiuscoletto } = require('../stile')

const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]

const FRASI = [
  '{t} finisce nella prigione dei dannati',
  '{t} viene colpito dal martello del contratto',
  '{t} si becca una bonk da guerriero',
  '{t} ha ignorato il contratto, il martello no',
  'il diavolo manda un saluto a {t}',
  '{t} torna nel sangue a testa bassa',
]

module.exports = {
  nome: 'bonk',
  categoria: 'fun',
  desc: 'Dai una martellata a qualcuno',
  uso: '@utente  |  rispondi a un messaggio',
  cmd: ['bonk'],

  run: async (ctx) => {
    const { m, args, chi, reply } = ctx
    const bers = bersagli(m, args)
    const vittima = bers[0] || chi
    const tag = '@' + numeroDi(vittima)
    const stesso = !bers[0]

    const riga = stesso
      ? `${tag} si martella da solo, che dolore`
      : sorteggia(FRASI).replace('{t}', tag)

    return reply([
      `༺ ${sangue('bonk')} ༻`,
      '',
      `🔨 ${riga}`,
      '',
      `_${maiuscoletto('bonk! vai in prigione')}_`,
    ].join('\n'), { mentions: [vittima] })
  },
}
