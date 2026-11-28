const pino = require('pino')
const { downloadMediaMessage, normalizeMessageContent } = require('@itsliaaa/baileys')
const { prendi } = require('../vvcache')

// .tag  -> rimanda un messaggio (testo, foto, video, vocale, sticker, documento) menzionando TUTTI, senza che si veda nessun @
// .vv   -> rimanda come messaggio normale una foto / video / vocale a visualizzazione singola

const MEDIA = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage', 'documentMessage']
const idDi = (p) => (typeof p === 'string' ? p : p.id)
const normalizza = (msg) => normalizeMessageContent(msg) || {}
const haMedia = (x, tipi = MEDIA) => tipi.some(t => x[t])

const testoDi = (x) => x.conversation || x.extendedTextMessage?.text || x.imageMessage?.caption || x.videoMessage?.caption || x.documentMessage?.caption || ''

// il messaggio proprio (se ha un media) oppure quello a cui si risponde
function fonti({ m, jid, citato }) {
  const mio = { x: normalizza(m.message), key: m.key, message: m.message }
  const cit = citato?.message
    ? { x: normalizza(citato.message), key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message, citato: true }
    : null
  // un media a visualizzazione singola già conservato dal bot (vedi vvcache.js)
  const salvato = cit && prendi(citato.id)
  if (salvato) { cit.x = salvato.x; cit.salvato = salvato }
  return { mio, cit }
}

const scarica = (sock, f) => f.salvato ? f.salvato.buffer : downloadMediaMessage(
  { key: f.key, message: f.message }, 'buffer', {},
  { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage },
)

// da media scaricato a contenuto da inviare (senza visualizzazione singola: esce come messaggio normale)
function contenuto(x, buffer, testo) {
  if (x.imageMessage) return { image: buffer, caption: testo }
  if (x.videoMessage) return { video: buffer, caption: testo, mimetype: x.videoMessage.mimetype, gifPlayback: !!x.videoMessage.gifPlayback }
  if (x.audioMessage) return { audio: buffer, mimetype: x.audioMessage.mimetype || 'audio/ogg; codecs=opus', ptt: !!x.audioMessage.ptt, seconds: x.audioMessage.seconds }
  if (x.stickerMessage) return { sticker: buffer }
  if (x.documentMessage) return { document: buffer, mimetype: x.documentMessage.mimetype, fileName: x.documentMessage.fileName, caption: testo }
  return null
}

module.exports = [
  {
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
  },
  {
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
  },
]
