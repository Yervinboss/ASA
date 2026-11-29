const pino = require('pino')
const { downloadMediaMessage, normalizeMessageContent } = require('@itsliaaa/baileys')
const { prendi } = require('../../vvcache')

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

module.exports = { downloadMediaMessage, normalizeMessageContent, prendi, pino, MEDIA, idDi, normalizza, haMedia, testoDi, scarica, fonti, contenuto }
