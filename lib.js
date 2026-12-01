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

const log = (...a) => {
  const testo = a.map(x => (x instanceof Error ? x.message : String(x))).join(' ')
  const tipo = /^errore/i.test(testo) ? ['ERRORE ', '\x1b[31m']
    : /duplicato/i.test(testo) ? ['ALLERTA', '\x1b[33m']
    : /caricati/i.test(testo) ? ['FATTO  ', '\x1b[32m']
    : ['INFO   ', '\x1b[36m']
  const ora = new Date().toLocaleTimeString('it-IT')
  if (process.stdout.isTTY && !process.env.NO_COLOR) console.log('\x1b[90m' + ora + ' │\x1b[0m ' + tipo[1] + '◆ ' + tipo[0] + '\x1b[90m │ \x1b[0m' + tipo[1] + testo + '\x1b[0m')
  else console.log(ora, tipo[0].trim(), testo)
}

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
  for (const k of Object.keys(require.cache)) if (k.startsWith(dir + path.sep)) delete require.cache[k]   // ricarico anche i file di supporto (_nome.js)
  // legge anche le sottocartelle; i file che iniziano con _ sono di supporto e non vengono caricati come comandi
  const elenca = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? elenca(path.join(d, e.name)) : (e.name.endsWith('.js') && !e.name.startsWith('_') ? [path.join(d, e.name)] : []))
  for (const file of elenca(dir)) {
    const f = path.relative(dir, file)
    try {
      delete require.cache[require.resolve(file)]
      for (const p of [].concat(require(file))) {
        if (!Array.isArray(p.cmd) || typeof p.run !== 'function') throw new Error('manca cmd[] oppure run()')
        p.nome = p.nome || p.cmd[0]
        for (const c of p.cmd) {
          if (plugins.has(c.toLowerCase())) log('Comando duplicato:', c, '(' + f + ' contro ' + (plugins.get(c.toLowerCase()).nome || '?') + ')')
          plugins.set(c.toLowerCase(), p)
        }
      }
    } catch (e) {
      log('Errore nel plugin', f, '->', e.message)
    }
  }
  log('Comandi caricati:', plugins.size, '· plugin:', new Set(plugins.values()).size)
}

module.exports = {
  leggiTesto, contextInfo, citato, numeroDi, menzione, tempoDi, eOwner, bersagli,
  dispositivo, durata, megabyte, pausa, tronca, log, creaCache, gruppiCache, messaggiCache, coincide,
  applicaCanale, caricaPlugin,
}

// ═══════════════ POTENZIAMENTO: archivio, estetica e utilità ═══════════════

// archivio su file (./dati/<nome>.json): modifichi `dati` e chiami salva(), ci pensa lui a scrivere
// (scrittura sicura con file temporaneo, e salvataggio finale quando il bot si spegne)
const CARTELLA_DATI = path.join(__dirname, 'dati')
function archivio(nome, predefinito = {}) {
  const file = path.join(CARTELLA_DATI, nome + '.json')
  let letto = {}
  try { letto = JSON.parse(fs.readFileSync(file, 'utf8')) } catch {}
  const dati = { ...JSON.parse(JSON.stringify(predefinito)), ...letto }
  let timer = null
  const scrivi = () => {
    timer = null
    try {
      fs.mkdirSync(CARTELLA_DATI, { recursive: true })
      fs.writeFileSync(file + '.tmp', JSON.stringify(dati, null, 2))
      fs.renameSync(file + '.tmp', file)
    } catch (e) { log('Errore nel salvataggio di', nome, '->', e.message) }
  }
  const salva = () => { if (!timer) timer = setTimeout(scrivi, 1500) }   // più modifiche ravvicinate = una sola scrittura
  const subito = () => { clearTimeout(timer); scrivi() }
  process.on('exit', () => { if (timer) subito() })
  return { dati, salva, subito }
}

// riquadro elegante per i messaggi WhatsApp
function cornice(titolo, righe = [], piede) {
  const corpo = [].concat(righe).flatMap(r => String(r).split('\n'))
  const out = ['╭━━━「 ' + titolo + ' 」━━━']
  for (const r of corpo) out.push(r === '' ? '┃' : '┃ ' + r)
  out.push('╰━━━━━━━━━━━━━━━━')
  const firma = piede || config.stile?.firma
  if (firma) out.push('_' + firma + '_')
  return out.join('\n')
}

const elenco = (voci, simbolo = '◦') => voci.map(v => simbolo + ' ' + v)
const numerato = (voci) => voci.map((v, i) => (i + 1) + '. ' + v)

// barra di avanzamento: barra(7, 10) → ███████░░░ 70%
function barra(valore, max, larghezza = 10) {
  const p = max > 0 ? Math.min(1, Math.max(0, valore / max)) : 0
  const n = Math.round(p * larghezza)
  return '█'.repeat(n) + '░'.repeat(larghezza - n) + ' ' + Math.round(p * 100) + '%'
}

const scegli = (lista) => lista[Math.floor(Math.random() * lista.length)]
const casuale = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min
const maiuscola = (t) => String(t ?? '').charAt(0).toUpperCase() + String(t ?? '').slice(1)
const migliaia = (n) => Number(n).toLocaleString('it-IT')

// "90s", "15m", "2h", "3g" → millisecondi (null se non valido). Senza unità = minuti
function leggiDurata(t) {
  const x = String(t ?? '').trim().toLowerCase().match(/^(\d+)\s*(s|m|h|g|d)?$/)
  if (!x) return null
  return Number(x[1]) * ({ s: 1e3, m: 6e4, h: 36e5, g: 864e5, d: 864e5 }[x[2] || 'm'])
}

// distanza tra due parole (serve per il "intendevi ...?" quando sbagli un comando)
function distanza(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
  }
  return d[a.length][b.length]
}

function simile(parola, lista, max = 2) {
  let migliore = null
  let minimo = max + 1
  for (const x of lista) {
    const dist = distanza(parola, x)
    if (dist < minimo) { minimo = dist; migliore = x }
  }
  return migliore
}

// raggruppa i plugin per categoria (campo `categoria` del plugin, "altro" se manca); i nascosti restano fuori
function categorie(plugins) {
  const mappa = new Map()
  for (const p of new Set(plugins.values())) {
    if (p.nascosto) continue
    const c = String(p.categoria || p.cat || 'altro').toLowerCase()
    if (!mappa.has(c)) mappa.set(c, [])
    mappa.get(c).push(p)
  }
  const ordine = (c) => c === 'altro' ? '~' : c
  return new Map([...mappa].sort((a, b) => ordine(a[0]).localeCompare(ordine(b[0]))))
}

// tutti i numeri/ID con cui una persona può comparire (numero normale e LID)
const identita = (p) => [...new Set([p.id, p.lid, p.phoneNumber, p.jid].filter(Boolean).map(numeroDi))]
const identitaMessaggio = (m) => [...new Set(
  [m.key.participant, m.key.participantAlt, m.key.remoteJidAlt, m.key.remoteJid]
    .filter(j => j && !j.endsWith('@g.us')).map(numeroDi).filter(Boolean)
)]

Object.assign(module.exports, {
  archivio, cornice, elenco, numerato, barra, scegli, casuale, maiuscola, migliaia,
  leggiDurata, distanza, simile, categorie, identita, identitaMessaggio,
})
