const { downloadMediaMessage, normalizeMessageContent, prendi, pino, MEDIA, idDi, normalizza, haMedia, testoDi, scarica, fonti, contenuto } = require('./_comune')

module.exports = {
  nome: 'tag',
  categoria: 'gruppo',
  desc: 'Rimanda il messaggio taggando tutti (tag invisibili)',
  uso: '.tag <messaggio>  (o rispondi a un messaggio / foto / video / vocale / sticker)',
  gruppo: true,
  admin: true,
  cmd: ['tag', 'hidetag', 'ht'],
  run: async ({ sock, m, jid, citato, testo, reply, infoGruppo, prefisso }) => {
    const { meta } = await infoGruppo()
    const mentions = meta.participants.map(idDi)
    const { mio, cit } = fonti({ m, jid, citato })

    // media: il proprio (foto/video con didascalia .tag) oppure quello citato
    const f = haMedia(mio.x) ? mio : cit && haMedia(cit.x) ? cit : null
    if (f) {
      const didascalia = testo || (f.citato ? testoDi(f.x) : '')
      let buffer
      try { buffer = await scarica(sock, f) } catch (e) {
        console.log('tag: media non scaricabile ->', e.message)
        return reply('Non riesco a recuperare questo media (forse è scaduto o è stato eliminato).')
      }
      return sock.sendMessage(jid, { ...contenuto(f.x, buffer, didascalia), mentions })
    }

    // testo: quello scritto dopo .tag, oppure il testo del messaggio a cui si risponde
    const t = testo || (cit ? testoDi(cit.x) : '')
    if (!t) {
      const tipo = cit ? 'Questo tipo di messaggio non si può rimandare con ' + prefisso + 'tag.' : `Uso: ${prefisso}tag <messaggio>\n(oppure rispondi a un messaggio, foto, video, vocale o sticker con ${prefisso}tag)`
      return reply(tipo)
    }
    await sock.sendMessage(jid, { text: t, mentions })
  },
}
