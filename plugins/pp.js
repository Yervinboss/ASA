const { bersagli, numeroDi } = require('../lib')
const { sangue, maiuscoletto } = require('../stile')

module.exports = {
  nome: 'pp',
  categoria: 'strumenti',
  desc: 'Mostra la foto profilo di una persona',
  uso: '@utente  |  rispondi a un messaggio  |  numero',
  cmd: ['pp', 'fotoprofilo', 'propic'],
  cooldown: 3000,

  run: async ({ sock, jid, m, args, chi, reply, invia }) => {
    const bers = bersagli(m, args)
    const persona = bers[0] || chi
    const tag = '@' + numeroDi(persona)

    let url
    try {
      url = await sock.profilePictureUrl(persona, 'image')
    } catch (e) {
      console.log('pp: foto non disponibile ->', e.message)
    }
    if (!url) {
      return reply(`༺ ${sangue('pp')} ༻\n\n† ${tag} non ha una foto profilo, oppure la tiene nascosta`, { mentions: [persona] })
    }

    return invia({
      image: { url },
      caption: `༺ ${sangue('pp')} ༻\n\n† ${tag}\n\n_${maiuscoletto('il volto del contratto')}_`,
      mentions: [persona],
    })
  },
}
