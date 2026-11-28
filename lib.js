const fs = require('fs')
const path = require('path')
const { normalizeMessageContent } = require('@itsliaaa/baileys')
const config = require('./config')

// ───────── lettura dei messaggi ─────────

const contenuto = (m) => normalizeMessageContent(m.message) || {}

// il testo di un messaggio; se è la pressione di un bottone o di una riga di lista, restituisce l'id (es. ".menu giochi")
function leggiTesto(m) {
  const x = contenuto(m)
  const flow = x.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson
  if (flow) {
    try {
      const j = JSON.parse(flow)
      return String(j.id || j.selectedRowId || j.selected_id || j.selectedId || '')
    } catch { return '' }
  }
  return x.conversation
    || x.extendedTextMessage?.text
    || x.imageMessage?.caption
    || x.videoMessage?.caption
    || x.documentMessage?.caption
    || x.buttonsResponseMessage?.selectedButtonId
    || x.listResponseMessage?.singleSelectReply?.selectedRowId
    || x.templateButtonReplyMessage?.selectedId
    || ''
}

function contextInfo(m) {
  const x = contenuto(m)
  for (const k of Object.keys(x)) {
    const c = x[k]?.contextInfo
    if (c) return c
  }
  return {}
}

function citato(m) {
  const c = contextInfo(m)
  if (!c.stanzaId) return null
  const q = normalizeMessageContent(c.quotedMessage) || {}
  return {
    id: c.stanzaId,
    partecipante: c.participant,
    message: c.quotedMessage,
    testo: q.conversation || q.extendedTextMessage?.text || q.imageMessage?.caption || q.videoMessage?.caption || '',
  }
}

const numeroDi = (jid = '') => String(jid).split('@')[0].split(':')[0].replace(/\D/g, '')
const menzione = (jid) => '@' + numeroDi(jid)

function tempoDi(m) {
  const t = m.messageTimestamp
  return (typeof t === 'object' && t?.toNumber ? t.toNumber() : Number(t)) || Math.floor(Date.now() / 1000)
}

// vero se chi scrive è un proprietario (confronta numero e LID, anche con gli ID alternativi)
function eOwner(m) {
  const owner = [].concat(config.owner).map(numeroDi).filter(Boolean)
  const k = m.key
  return [k.participant, k.participantAlt, k.remoteJidAlt, k.remoteJid]
    .filter(j => j && !j.endsWith('@g.us'))
    .some(j => owner.includes(numeroDi(j)))
}

// utenti "bersaglio": menzioni, altrimenti il messaggio citato, altrimenti numeri scritti
function bersagli(m, args = []) {
  const set = new Set(contextInfo(m).mentionedJid || [])
  const c = citato(m)
  if (!set.size && c?.partecipante) set.add(c.partecipante)
  if (!set.size) {
    for (const a of args) {
      const n = a.replace(/\D/g, '')
      if (n.length >= 7) set.add(n + '@s.whatsapp.net')
    }
  }
  return [...set]
}

// ───────── utilità ─────────

// da che dispositivo arriva il messaggio? Lo si capisce dalla forma dell'id (è un'ipotesi, non una certezza:
// se sbaglia, chi scrive può scegliere il formato a mano con .modo)
function dispositivo(id = '') {
  if (/^(3A|2A).{18}$/.test(id)) return 'ios'
  if (/^3E.{20}$/.test(id)) return 'web'
  if (/^(.{21}|.{32})$/.test(id)) return 'android'
  if (/^(3F|.{18}$)/.test(id)) return 'desktop'
  return 'altro'
}

function durata(ms) {
  const s = Math.floor(ms / 1000)
  const g = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const mi = Math.floor((s % 3600) / 60)
  if (g) return `${g}g ${h}h`
  if (h) return `${h}h ${mi}m`
  return `${mi}m ${s % 60}s`
}

const megabyte = (n) => (n / 1048576).toFixed(1) + ' MB'
const pausa = (ms) => new Promise(r => setTimeout(r, ms))

// accorcia un testo (WhatsApp rifiuta titoli di bottoni e righe troppo lunghi)
const tronca = (t, max) => {
  const s = String(t ?? '')
  return s.length > max ? s.slice(0, max - 1).trimEnd() + '…' : s
}

const log = (...a) => console.log(new Date().toLocaleTimeString('it-IT'), ...a)

function creaCache(ttl) {
  const mappa = new Map()
  return {
    get(k) {
      const v = mappa.get(k)
      if (!v) return undefined
      if (v.scade < Date.now()) { mappa.delete(k); return undefined }
      return v.valore
    },
    set(k, valore) {
      if (mappa.size > 3000) mappa.delete(mappa.keys().next().value)
      mappa.set(k, { valore, scade: Date.now() + ttl })
    },
    del(k) { mappa.delete(k) },
  }
}

const gruppiCache = creaCache(60 * 1000)
const messaggiCache = creaCache(30 * 60 * 1000)

// un partecipante del gruppo corrisponde a questo numero? (controlla id, lid e numero)
const coincide = (p, numero) => [p.id, p.lid, p.phoneNumber, p.jid].some(x => x && numeroDi(x) === numero)

// ───────── canale: ogni messaggio risulta inoltrato dal canale ─────────

const SENZA_CANALE = ['image', 'react', 'delete', 'edit', 'pin', 'forward', 'pollUpdate', 'groupStatus']

function applicaCanale(sock) {
  const c = config.canale
  if (!c || !c.jid) return
  const originale = sock.sendMessage.bind(sock)
  sock.sendMessage = (jid, content, opts) => {
    if (content && typeof content === 'object' && content.senzaCanale) {
      const { senzaCanale, ...pulito } = content
      return originale(jid, pulito, opts)
    }
    if (content && typeof content === 'object' && !jid.endsWith('@newsletter') && !SENZA_CANALE.some(k => k in content)) {
      content = {
        ...content,
        contextInfo: {
          ...(content.contextInfo || {}),
          forwardingScore: 1,
          isForwarded: true,
          forwardedNewsletterMessageInfo: { newsletterJid: c.jid, newsletterName: c.nome, serverMessageId: c.msgId || 100 },
        },
      }
    }
    return originale(jid, content, opts)
  }
}

// ───────── caricamento plugin (un file può esportare un oggetto o un array) ─────────

function caricaPlugin(plugins) {
  plugins.clear()
  const dir = path.join(__dirname, 'plugins')
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js'))) {
    const file = path.join(dir, f)
    try {
      delete require.cache[require.resolve(file)]
      for (const p of [].concat(require(file))) {
        if (!Array.isArray(p.cmd) || typeof p.run !== 'function') throw new Error('manca cmd[] oppure run()')
        p.nome = p.nome || p.cmd[0]
        for (const c of p.cmd) {
          if (plugins.has(c.toLowerCase())) log('Comando duplicato:', c, '(' + f + ')')
          plugins.set(c.toLowerCase(), p)
        }
      }
    } catch (e) {
      log('Errore nel plugin', f, '->', e.message)
    }
  }
  log('Comandi caricati:', plugins.size)
}

module.exports = {
  leggiTesto, contextInfo, citato, numeroDi, menzione, tempoDi, eOwner, bersagli,
  dispositivo, durata, megabyte, pausa, tronca, log, creaCache, gruppiCache, messaggiCache, coincide,
  applicaCanale, caricaPlugin,
}
