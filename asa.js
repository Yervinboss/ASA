const { makeWASocket, Browsers, DisconnectReason, useMultiFileAuthState, delay } = require('@itsliaaa/baileys')
const { Boom } = require('@hapi/boom')
const pino = require('pino')
const readline = require('readline')
const qrcode = require('qrcode-terminal')
const fs = require('fs')
const path = require('path')
const util = require('util')
const config = require('./config')
const { applicaCanale, caricaPlugin, creaCache, gruppiCache, tempoDi } = require('./lib')
const { gestisci } = require('./handler')

const VERSIONE = '2.0.0'
const plugins = new Map()
const messaggi = require('./lib').messaggiCache   // serve a WhatsApp per rinviare/decifrare i messaggi
const EVENTI = ['group-participants.update', 'groups.update', 'call']

// ───────────── IMPOSTAZIONI (tutte opzionali, si cambiano in config.bot) ─────────────
const bot = config.bot || {}
const cfg = {
  online: false,            // appari online quando il bot si collega
  ignoraVecchi: 0,          // secondi: ignora i messaggi più vecchi di tanto (0 = no)
  leggi: false,             // segna i messaggi come letti
  rifiutaChiamate: false,   // rifiuta in automatico le chiamate
  logFile: true,            // salva i log in ./log/asa.log
  ricaricaAuto: true,       // ricarica i plugin quando salvi un file
  backupMinuti: 30,         // backup automatico di creds.json (0 = no)
  watchdogMinuti: 0,        // riconnette se non arriva nulla per X minuti (0 = no)
  concorrenza: 8,           // quanti comandi in parallelo al massimo
  codaMax: 200,             // oltre questa coda i messaggi vengono scartati
  ...bot,
  antiFlood: bot.antiFlood === false
    ? { attivo: false }
    : { attivo: true, messaggi: 6, secondi: 8, blocco: 30, ...(bot.antiFlood || {}) },
}
const PREFISSI = [].concat(config.prefisso || config.prefix || config.prefissi || ['.', '!', '/', '#']).map(String)
const OWNER = new Set([].concat(config.owner || config.owners || config.proprietari || []).map(x => String(x).replace(/\D/g, '')))

// ───────────── STATO INTERNO ─────────────
let generazione = 0   // ogni connessione ha un numero: gli eventi di quelle vecchie vengono ignorati
let metodo = ['1', '2'].includes(process.env.ASA_METODO) ? process.env.ASA_METODO : null
let numero = process.env.ASA_NUMERO ? process.env.ASA_NUMERO.replace(/\D/g, '') : null
if (numero && !metodo) metodo = '2'
let tentativi = 0
let corrente = null          // socket attuale
let chiusura = false
let serviziAvviati = false
let ultimoEvento = Date.now()

const stats = {
  avvio: Date.now(), ricevuti: 0, gestiti: 0, scartati: 0, flood: 0,
  errori: 0, riconnessioni: 0, inviati: 0, ultimaLatenza: 0, latenzaMedia: 0,
}

// ───────────── LOG COLORATO + FILE ─────────────
const colori = process.stdout.isTTY && !process.env.NO_COLOR
const C = { r: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m', rosso: '\x1b[31m', verde: '\x1b[32m', giallo: '\x1b[33m', mag: '\x1b[35m', cia: '\x1b[36m' }
const paint = (c, t) => colori ? c + t + C.r : t
const TIPI = { info: ['ℹ️ ', C.cia], ok: ['✅', C.verde], avviso: ['⚠️ ', C.giallo], errore: ['❌', C.rosso], conn: ['🔌', C.mag] }
const CARTELLA_LOG = path.join(__dirname, 'log')

function scriviFile(riga) {
  if (!cfg.logFile) return
  try {
    fs.mkdirSync(CARTELLA_LOG, { recursive: true })
    const f = path.join(CARTELLA_LOG, 'asa.log')
    if (fs.existsSync(f) && fs.statSync(f).size > 1048576) fs.renameSync(f, path.join(CARTELLA_LOG, 'asa.vecchio.log'))
    fs.appendFileSync(f, riga + '\n')
  } catch {}
}

function log(tipo, ...parti) {
  const [icona, col] = TIPI[tipo] || TIPI.info
  const testo = parti.map(p => typeof p === 'string' ? p : (p instanceof Error ? p.message : util.inspect(p, { depth: 2 }))).join(' ')
  console.log(paint(C.dim, new Date().toLocaleTimeString('it-IT')) + ' ' + icona + ' ' + paint(col, testo))
  const dettaglio = parti.find(p => p instanceof Error)?.stack
  scriviFile('[' + new Date().toISOString() + '] ' + tipo.toUpperCase() + ' ' + testo + (dettaglio ? '\n' + dettaglio : ''))
}

process.on('unhandledRejection', (e) => { stats.errori++; log('errore', 'Promessa non gestita ->', e instanceof Error ? e : String(e?.message || e)) })
process.on('uncaughtException', (e) => { stats.errori++; log('errore', 'Errore non gestito ->', e instanceof Error ? e : String(e?.message || e)) })

// ───────────── UTILITÀ ─────────────
function durata(ms) {
  const s = Math.floor(ms / 1000), g = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60)
  return [g && g + 'g', (g || h) && h + 'h', (g || h || mi) && mi + 'm', (s % 60) + 's'].filter(Boolean).join(' ')
}

const soloCifre = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '')

function testoDi(m) {
  const x = m.message || {}
  const i = x.ephemeralMessage?.message || x.viewOnceMessage?.message || x
  return i.conversation || i.extendedTextMessage?.text || i.imageMessage?.caption || i.videoMessage?.caption ||
    i.buttonsResponseMessage?.selectedButtonId || i.listResponseMessage?.singleSelectReply?.selectedRowId ||
    i.templateButtonReplyMessage?.selectedId || ''
}

function riepilogo() {
  const mb = (process.memoryUsage().rss / 1048576).toFixed(0)
  return [
    '⚔️ ' + (config.nome || 'Asa') + ' v' + VERSIONE,
    '⏱️ Attivo da: ' + durata(Date.now() - stats.avvio),
    '📥 Messaggi ricevuti: ' + stats.ricevuti,
    '✅ Gestiti: ' + stats.gestiti + '  |  📤 Inviati: ' + stats.inviati,
    '🛡️ Flood bloccati: ' + stats.flood + '  |  🗑️ Scartati: ' + stats.scartati,
    '❌ Errori: ' + stats.errori + '  |  🔁 Riconnessioni: ' + stats.riconnessioni,
    '⚡ Latenza comandi: ' + stats.latenzaMedia + ' ms',
    '🧩 Plugin: ' + new Set(plugins.values()).size,
    '💾 RAM: ' + mb + ' MB  |  Node ' + process.version,
  ].join('\n')
}

function riquadro(righe) {
  const l = Math.max(...righe.map(r => [...r].length))
  const out = ['╔' + '═'.repeat(l + 2) + '╗']
  for (const r of righe) out.push('║ ' + r + ' '.repeat(l - [...r].length) + ' ║')
  out.push('╚' + '═'.repeat(l + 2) + '╝')
  return out.map(r => paint(C.cia, r)).join('\n')
}

function banner() {
  console.log('\n' + riquadro([
    (config.nome || 'Asa').toUpperCase() + '  ·  WhatsApp Bot  ·  v' + VERSIONE,
    'Node ' + process.version + '  ·  Baileys by @itsliaaa',
    'Scrivi "aiuto" qui nel terminale per i comandi',
  ]) + '\n')
}

// ───────────── SESSIONE: CONTROLLO E BACKUP ─────────────
const fileCreds = () => path.join(config.sessione, 'creds.json')
const fileBackup = () => path.join(config.sessione, 'creds.backup.json')

function controllaSessione() {
  try {
    if (!fs.existsSync(fileCreds())) return
    JSON.parse(fs.readFileSync(fileCreds(), 'utf8'))
  } catch {
    if (fs.existsSync(fileBackup())) {
      fs.copyFileSync(fileBackup(), fileCreds())
      log('avviso', 'creds.json danneggiato: ripristinato dal backup')
    } else log('avviso', 'creds.json danneggiato e nessun backup disponibile')
  }
}

function backupSessione() {
  try {
    if (!fs.existsSync(fileCreds())) return
    const t = fs.readFileSync(fileCreds(), 'utf8')
    JSON.parse(t)   // salvo il backup solo se il file è valido
    fs.writeFileSync(fileBackup(), t)
  } catch {}
}

// ───────────── ANTI-DOPPIONI, ANTI-FLOOD E CODA ─────────────
const visti = new Map()
function doppione(id) {
  if (!id) return false
  const ora = Date.now()
  if (visti.has(id)) return true
  visti.set(id, ora)
  if (visti.size > 2000) for (const [k, v] of visti) { if (ora - v > 120000 || visti.size > 5000) visti.delete(k); else break }
  return false
}

const floodMappa = new Map()
function flood(m) {
  const f = cfg.antiFlood
  if (!f.attivo) return false
  const t = testoDi(m).trim()
  if (!t || !PREFISSI.some(p => t.startsWith(p))) return false   // controllo solo i comandi, non le chiacchiere
  const chi = m.key.participant || m.key.remoteJid
  if (OWNER.has(soloCifre(chi))) return false
  const ora = Date.now()
  const s = floodMappa.get(chi) || { v: [], fino: 0 }
  if (s.fino > ora) { stats.flood++; return true }
  s.v = s.v.filter(x => ora - x < f.secondi * 1000)
  s.v.push(ora)
  floodMappa.set(chi, s)
  if (s.v.length > f.messaggi) {
    s.fino = ora + f.blocco * 1000
    s.v = []
    stats.flood++
    log('avviso', 'Flood da ' + soloCifre(chi) + ': ignorato per ' + f.blocco + 's')
    return true
  }
  return false
}

let attivi = 0
const coda = []
function esegui(fn) {
  const lancia = async () => {
    attivi++
    try { await fn() } finally { attivi--; const prossimo = coda.shift(); if (prossimo) prossimo() }
  }
  if (attivi < cfg.concorrenza) return lancia()
  if (coda.length >= cfg.codaMax) { stats.scartati++; return }
  coda.push(lancia)
}

function elabora(sock, m) {
  stats.ricevuti++
  if (doppione(m.key.id)) { stats.scartati++; return }
  if (cfg.leggi) sock.readMessages([m.key]).catch(() => {})
  if (flood(m)) return
  esegui(async () => {
    const t = Date.now()
    try {
      await gestisci(sock, m, plugins)
      stats.gestiti++
    } catch (e) {
      stats.errori++
      log('errore', 'Errore nel gestore ->', e instanceof Error ? e : String(e))
    }
    stats.ultimaLatenza = Date.now() - t
    stats.latenzaMedia = Math.round(stats.latenzaMedia ? stats.latenzaMedia * 0.9 + stats.ultimaLatenza * 0.1 : stats.ultimaLatenza)
  })
}

// ───────────── PLUGIN: RICARICA MANUALE E AUTOMATICA ─────────────
function ricaricaPlugin() {
  const copia = new Map(plugins)
  try {
    plugins.clear()
    caricaPlugin(plugins)
    if (!plugins.size && copia.size) throw new Error('nessun plugin caricato')
    const n = new Set(plugins.values()).size
    log('ok', 'Plugin ricaricati: ' + n)
    return n
  } catch (e) {
    plugins.clear()
    for (const [k, v] of copia) plugins.set(k, v)   // se qualcosa va storto tengo i vecchi
    log('errore', 'Ricarica plugin fallita, tengo quelli di prima ->', e)
    return -1
  }
}

function guardaPlugin() {
  if (!cfg.ricaricaAuto) return
  const cartella = [config.cartellaPlugin, path.join(__dirname, 'plugins')].find(c => typeof c === 'string' && fs.existsSync(c))
  if (!cartella) return
  let timer
  const quando = (ev, file) => {
    if (!file || !String(file).endsWith('.js')) return
    clearTimeout(timer)
    timer = setTimeout(() => { log('info', 'Modificato ' + file + ': ricarico i plugin'); ricaricaPlugin() }, 800)
  }
  try {
    try { fs.watch(cartella, { recursive: true }, quando) } catch { fs.watch(cartella, quando) }
    log('info', 'Ricarica automatica attiva su /' + path.basename(cartella))
  } catch (e) { log('avviso', 'Ricarica automatica non disponibile ->', e) }
}

// ───────────── CONSOLE NEL TERMINALE ─────────────
function consoleComandi() {
  if (!process.stdin.isTTY) return
  const rl = readline.createInterface({ input: process.stdin })
  rl.on('line', async (riga) => {
    const [cmd, ...resto] = riga.trim().toLowerCase().split(/\s+/)
    switch (cmd) {
      case 'aiuto': case 'help': case '?':
        console.log('\n' + riquadro([
          'stato      → statistiche del bot',
          'plugin     → elenco plugin caricati',
          'reload     → ricarica i plugin',
          'riavvia    → riconnette il bot',
          'pulisci    → pulisce il terminale',
          'esci       → spegne il bot',
        ]) + '\n')
        break
      case 'stato': console.log('\n' + riepilogo() + '\n'); break
      case 'plugin': {
        const nomi = [...new Set(plugins.values())].map(p => p.nome || '?')
        console.log('\n🧩 ' + nomi.length + ' plugin: ' + nomi.join(', ') + '\n')
        break
      }
      case 'reload': ricaricaPlugin(); break
      case 'riavvia': await riavvia('console'); break
      case 'pulisci': console.clear(); banner(); break
      case 'esci': case 'exit': await spegni('console'); break
      case '': break
      default: console.log('Comando sconosciuto: ' + cmd + ' (scrivi "aiuto")')
    }
  })
}

// ───────────── SERVIZI IN BACKGROUND (partono una volta sola) ─────────────
function avviaServizi() {
  if (serviziAvviati) return
  serviziAvviati = true
  guardaPlugin()
  consoleComandi()
  if (cfg.backupMinuti > 0) setInterval(backupSessione, cfg.backupMinuti * 60000).unref()
  setInterval(() => {   // pulizia memoria
    const ora = Date.now()
    for (const [k, s] of floodMappa) if (s.fino < ora && !s.v.length) floodMappa.delete(k)
    for (const [k, t] of visti) if (ora - t > 120000) visti.delete(k)
  }, 300000).unref()
  if (cfg.watchdogMinuti > 0) {
    setInterval(() => {
      if (chiusura || !corrente) return
      if (Date.now() - ultimoEvento > cfg.watchdogMinuti * 60000) {
        log('avviso', 'Nessuna attività da ' + cfg.watchdogMinuti + ' minuti: riconnetto')
        ultimoEvento = Date.now()
        riavvia('watchdog').catch(e => log('errore', 'Errore nel riavvio ->', e))
      }
    }, 60000).unref()
  }
}

// ───────────── COLLEGAMENTO ─────────────
function chiedi(domanda) {
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    rl.question(domanda, r => { rl.close(); res(r.trim()) })
  })
}

async function scegliMetodo() {
  console.log('\n⚔️ Come vuoi collegare Asa?\n  1) QR code\n  2) Pairing code\n')
  let s = ''
  while (s !== '1' && s !== '2') s = await chiedi('Scegli 1 o 2: ')
  return s
}

// gli eventi dei plugin (es. il benvenuto) passano da qui, così il .reload li aggiorna
function collegaEventi(sock, gen) {
  for (const nome of EVENTI) {
    sock.ev.on(nome, async (dati) => {
      if (gen !== generazione) return
      ultimoEvento = Date.now()
      if (nome === 'group-participants.update' && dati?.id) gruppiCache.del(dati.id)
      if (nome === 'groups.update') for (const g of [].concat(dati || [])) if (g?.id) gruppiCache.del(g.id)
      if (nome === 'call' && cfg.rifiutaChiamate) {
        for (const c of [].concat(dati || [])) {
          if (c?.status === 'offer') {
            try { await sock.rejectCall(c.id, c.from); log('info', 'Chiamata rifiutata da ' + soloCifre(c.from)) } catch {}
          }
        }
      }
      for (const p of new Set(plugins.values())) {
        const fn = p.eventi?.[nome]
        if (!fn) continue
        try { await fn({ sock, dati, plugins }) } catch (e) { stats.errori++; log('errore', 'Errore nell\'evento ' + nome + ' del plugin ' + p.nome + ' ->', e) }
      }
    })
  }
}


async function avvia() {
  caricaPlugin(plugins)
  controllaSessione()
  const gen = ++generazione
  const { state, saveCreds } = await useMultiFileAuthState(config.sessione)
  const nuova = !state.creds.registered
  if (nuova && !metodo) metodo = await scegliMetodo()

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: Browsers.windows('Chrome'),
    markOnlineOnConnect: !!cfg.online,
    syncFullHistory: false,
    getMessage: async (key) => messaggi.get(key.id),
    cachedGroupMetadata: async (jid) => gruppiCache.get(jid),
  })
  corrente = sock

  applicaCanale(sock)

  // ricordo ogni messaggio inviato (serve per i rinvii e per i sondaggi)
  const invia = sock.sendMessage.bind(sock)
  sock.sendMessage = async (...a) => {
    const r = await invia(...a)
    stats.inviati++
    if (r?.key?.id && r.message) messaggi.set(r.key.id, r.message)
    return r
  }

  // strumenti a disposizione di plugin e comandi futuri: sock.asa.stats, sock.asa.riepilogo(), ecc.
  sock.asa = { versione: VERSIONE, stats, plugins, cfg, log, durata, riepilogo, riavvia, ricaricaPlugin, spegni, testoDi, soloCifre }

  if (nuova && metodo === '2') {
    if (!numero) numero = (await chiedi('Numero con prefisso, senza + (es. 39333...): ')).replace(/\D/g, '')
    await delay(3000)
    try {
      const codice = await sock.requestPairingCode(numero)
      console.log('\n' + riquadro(['Codice di collegamento:  ' + (codice.match(/.{1,4}/g) || [codice]).join('-')]) + '\n')
    } catch (e) { log('errore', 'Impossibile ottenere il codice ->', e) }
  }

  sock.ev.on('creds.update', saveCreds)
  collegaEventi(sock, gen)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (gen !== generazione) return
    ultimoEvento = Date.now()
    if (qr && metodo === '1') {
      log('conn', 'Scansiona il QR da WhatsApp → Dispositivi collegati:')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'connecting') log('conn', 'Mi collego a WhatsApp...')
    if (connection === 'open') {
      tentativi = 0
      backupSessione()
      console.log('\n' + riquadro([
        config.nome + ' è online',
        'Numero: ' + (soloCifre(sock.user?.id) || '?'),
        'Plugin: ' + new Set(plugins.values()).size,
        'Anti-flood: ' + (cfg.antiFlood.attivo ? 'attivo' : 'spento') + '  ·  Ricarica auto: ' + (cfg.ricaricaAuto ? 'sì' : 'no'),
      ]) + '\n')
      scriviFile('[' + new Date().toISOString() + '] OK ' + config.nome + ' online')
      avviaServizi()
    }
    if (connection === 'close') {
      const codice = new Boom(lastDisconnect?.error)?.output?.statusCode
      if (codice === DisconnectReason.loggedOut) {
        try { fs.rmSync(fileBackup(), { force: true }) } catch {}
        log('errore', 'Sessione chiusa. Cancella la cartella ' + config.sessione + ' e riavvia.')
      } else if (codice === DisconnectReason.connectionReplaced) {
        log('avviso', 'Sessione aperta altrove: non mi riconnetto. Chiudi l\'altra istanza e riavvia.')
      } else {
        stats.riconnessioni++
        const attesa = codice === DisconnectReason.restartRequired ? 0 : Math.min(30000, 2000 * ++tentativi) + Math.floor(Math.random() * 500)
        log('conn', 'Connessione persa (codice ' + codice + '), riprovo tra ' + (attesa / 1000).toFixed(1) + 's...')
        await delay(attesa)
        if (gen === generazione && !chiusura) avvia().catch(e => log('errore', 'Errore nel riavvio ->', e))
      }
    }
  })

  sock.ev.on('messages.upsert', ({ messages: lista, type }) => {
    if (gen !== generazione) return
    ultimoEvento = Date.now()
    require('./vvcache').vuoti(sock, lista)
    if (type !== 'notify') return
    for (const m of lista) {
      if (m.message) messaggi.set(m.key.id, m.message)
      if (!m.message || m.key.fromMe) continue
      require('./vvcache').osserva(sock, m)
      const chat = m.key.remoteJid || ''
      if (chat === 'status@broadcast' || chat.endsWith('@newsletter')) continue
      if (cfg.ignoraVecchi && Date.now() / 1000 - tempoDi(m) > cfg.ignoraVecchi) continue
      elabora(sock, m)
    }
  })
}

// ───────────── RIAVVIO E SPEGNIMENTO ─────────────
async function riavvia(motivo = 'manuale') {
  if (chiusura) return
  log('conn', 'Riavvio la connessione (' + motivo + ')...')
  const vecchia = corrente
  generazione++   // gli eventi del vecchio socket vengono ignorati
  try { vecchia?.end?.(undefined) } catch {}
  await delay(1000)
  await avvia()
}

async function spegni(motivo = 'manuale') {
  if (chiusura) return
  chiusura = true
  generazione++
  log('avviso', 'Spegnimento in corso (' + motivo + ')...')
  backupSessione()
  try { corrente?.end?.(undefined) } catch {}
  await delay(500)
  process.exit(0)
}

process.on('SIGINT', () => spegni('Ctrl+C'))
process.on('SIGTERM', () => spegni('SIGTERM'))

banner()
avvia().catch(e => log('errore', 'Errore all\'avvio ->', e))
