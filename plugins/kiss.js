const fs = require('fs')
const path = require('path')
const { bersagli, numeroDi } = require('../lib')
const { sangue, maiuscoletto } = require('../stile')

const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]

const FRASI = [
  'il diavolo suggella il contratto con un bacio',
  'un bacio di sangue ti marchia per sempre',
  'le labbra del contratto non perdonano',
  'la guerra si ferma un attimo per questo bacio',
  'baciato nel sangue, ora sei dei nostri',
  'il bacio del diavolo brucia piu del fuoco',
  'un bacio dall inferno ha segnato il tuo destino',
  'il patto e firmato, il bacio e la prova',
]

// immagine della card: la scegli tu con .set bacio (immagini/bacio.jpg)
const percorsoCard = path.resolve(__dirname, '..', 'immagini', 'bacio.jpg')
const immagineCard = () => (fs.existsSync(percorsoCard) ? fs.readFileSync(percorsoCard) : null)

module.exports = {
  nome: 'kiss',
  categoria: 'fun',
  desc: 'Bacia qualcuno (card personalizzabile con .set bacio)',
  uso: '@utente  |  rispondi a un messaggio',
  cmd: ['kiss', 'bacio', 'bacia', 'smooch', 'mwah'],

  run: async (ctx) => {
    const { sock, jid, m, args, chi, gruppo, stato, reply } = ctx
    const bers = bersagli(m, args)
    const destinatario = bers[0] || (gruppo ? null : jid)
    if (!destinatario) return reply(`༺ ${sangue('kiss')} ༻\n\n† menziona la persona da baciare\n† oppure rispondi a un suo messaggio`)

    const testo = [
      `༺ ${sangue('kiss')} ༻`,
      '',
      `† @${numeroDi(destinatario)} » ${sangue(sorteggia(FRASI))}`,
      `† ${sangue('da')} » @${numeroDi(chi)}`,
      '',
      `_${maiuscoletto('un bacio, poi si torna in guerra')}_`,
    ].join('\n')

    // la "card" sopra il messaggio: una finta citazione con immagine e scritta
    const scritta = (stato && stato.bacioTesto) || sangue('bacio')
    const miniatura = immagineCard()
    const card = {
      key: { remoteJid: jid, fromMe: false, id: 'ASA' + Date.now(), participant: '0@s.whatsapp.net' },
      message: { locationMessage: { name: scritta, ...(miniatura ? { jpegThumbnail: miniatura } : {}) } },
      participant: '0@s.whatsapp.net',
    }

    const mentions = [...new Set([destinatario, chi])]
    try {
      return await sock.sendMessage(jid, { text: testo, mentions }, { quoted: card })
    } catch (e) {
      console.log('kiss: card fallita ->', e.message)
      return reply(testo, { mentions })
    }
  },
}
