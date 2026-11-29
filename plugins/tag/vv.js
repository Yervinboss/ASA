const { downloadMediaMessage, normalizeMessageContent, prendi, pino, MEDIA, idDi, normalizza, haMedia, testoDi, scarica, fonti, contenuto } = require('./_comune')

module.exports = {
  nome: 'vv',
  categoria: 'strumenti',
  desc: 'Mostra foto, video o vocali a visualizzazione singola',
  uso: 'rispondi a un messaggio a visualizzazione singola con .vv',
  cmd: ['vv', 'rvo', 'viewonce'],
  run: async ({ sock, m, jid, citato, reply, invia, prefisso }) => {
    const { mio, cit } = fonti({ m, jid, citato })
    const TIPI = ['imageMessage', 'videoMessage', 'audioMessage']
    const f = cit && haMedia(cit.x, TIPI) ? cit : haMedia(mio.x, TIPI) ? mio : null
    if (!f) return reply(`Rispondi a una foto, un video o un vocale a visualizzazione singola con ${prefisso}vv`)
    let buffer
    try { buffer = await scarica(sock, f) } catch (e) {
      console.log('vv: media non scaricabile ->', e.message)
      return reply('WhatsApp non consegna ai bot le foto a visualizzazione singola, quindi non posso mostrarla.')
    }
    await invia(contenuto(f.x, buffer, testoDi(f.x)))
  },
}
