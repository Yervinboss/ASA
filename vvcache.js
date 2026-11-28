const pino = require('pino')
const { downloadMediaMessage, normalizeMessageContent } = require('@itsliaaa/baileys')

// WhatsApp, quando rispondi a un messaggio a visualizzazione singola, non allega più il link del media:
// per questo .vv non riesce a scaricarlo. Qui il bot lo scarica appena il messaggio ARRIVA e lo tiene
// solo in memoria (mai su disco): al riavvio sparisce tutto, e dopo 30 minuti si cancella da solo.

const DURATA = 30 * 60 * 1000
const MAX = 15
const MAX_BYTE = 25 * 1048576
const TIPI = ['imageMessage', 'videoMessage', 'audioMessage']
const cache = new Map()   // id messaggio -> { x, buffer, quando }
const logger = pino({ level: 'silent' })

function viewOnce(m) {
  const w = m.message || {}
  const involucro = !!(w.viewOnceMessage || w.viewOnceMessageV2 || w.viewOnceMessageV2Extension)
  const x = normalizeMessageContent(m.message) || {}
  const tipo = TIPI.find(t => x[t])
  if (!tipo || (!involucro && !x[tipo].viewOnce)) return null
  return x
}

function pulisci() {
  const ora = Date.now()
  for (const [id, c] of cache) if (ora - c.quando > DURATA) cache.delete(id)
  while (cache.size >= MAX) cache.delete(cache.keys().next().value)
}

async function osserva(sock, m) {
  try {
    const x = viewOnce(m)
    if (!x) return
    const buffer = await downloadMediaMessage(m, 'buffer', {}, { logger, reuploadRequest: sock.updateMediaMessage })
    if (!buffer?.length || buffer.length > MAX_BYTE) return
    pulisci()
    cache.set(m.key.id, { x, buffer, quando: Date.now() })
  } catch (e) { console.log('vv: non sono riuscito a conservare il media ->', e.message) }
}

function prendi(id) {
  const c = id && cache.get(id)
  if (!c) return null
  if (Date.now() - c.quando > DURATA) { cache.delete(id); return null }
  return c
}

module.exports = { osserva, prendi }

// Se arriva un messaggio VUOTO (è così che WhatsApp consegna le visualizzazioni singole ai dispositivi collegati),
// il bot chiede al telefono di rimandarglielo. Funziona solo se il telefono è acceso e WhatsApp lo permette.
const richiesti = new Set()

function vuoti(sock, lista) {
  for (const z of lista) {
    const id = z.key?.id
    const pieno = z.message && Object.keys(z.message).length > 0
    if (pieno && richiesti.has(id)) {
      richiesti.delete(id)
      console.log('vv: il telefono ha risposto con ->', Object.keys(z.message).join(','))
      continue
    }
    if (pieno || z.key?.fromMe || richiesti.has(id)) continue
    if (typeof sock.requestPlaceholderResend !== 'function') { console.log('vv: questa versione di Baileys non può chiedere il messaggio al telefono'); return }
    richiesti.add(id)
    console.log('vv: messaggio vuoto ricevuto, lo chiedo al telefono...')
    const chiave = { remoteJid: z.key.remoteJid, id, participant: z.key.participant, fromMe: false }
    sock.requestPlaceholderResend(chiave)
      .then(r => console.log('vv: richiesta inviata ->', String(r)))
      .catch(e => { richiesti.delete(id); console.log('vv: richiesta fallita ->', e.message) })
    setTimeout(() => {
      if (richiesti.delete(id)) console.log('vv: il telefono non ha risposto (spento, oppure WhatsApp non lo permette)')
    }, 15000).unref()
  }
}

module.exports.vuoti = vuoti
