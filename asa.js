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
  ignoraVecchi: 180,          // secondi: ignora i messaggi più vecchi di tanto (0 = no)
  leggi: false,             // segna i messaggi come letti
  rifiutaChiamate: false,   // rifiuta in automatico le chiamate
  logFile: true,            // salva i log in ./log/asa.log
  ricaricaAuto: true,       // ricarica i plugin quando salvi un file
  watchdogMinuti: 0,        // riconnette se non arriva nulla per X minuti (0 = no)
  concorrenza: 8,           // quanti comandi in parallelo al massimo
  timeoutComando: 0,       // secondi: un comando bloccato viene abbandonato (0 = no)
  wakeLock: true,           // su Termux tiene sveglio il telefono (termux-wake-lock)
  heartbeatMinuti: 0,       // stampa una riga di stato ogni X minuti (0 = no)
  backupMinuti: 30,         // backup automatico di creds.json (0 = no)
  avvisaOwner: true,        // manda un messaggio all'owner quando il bot si collega
  animazione: true,         // intro animata all'avvio (false = banner fisso)
  avvisaSeStesso: false,    // scrive anche nella chat del bot con se stesso quando si collega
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
let fermato = false          // true se WhatsApp ha chiuso la sessione: non devo riconnettermi
let domandaAperta = false    // true mentre il terminale fa una domanda
let avvisatoOwner = false
let timerBackup = null
let serviziAvviati = false
let ultimoEvento = Date.now()

const stats = {
  avvio: Date.now(), ricevuti: 0, gestiti: 0, scartati: 0, flood: 0,
  errori: 0, riconnessioni: 0, inviati: 0, ultimaLatenza: 0, latenzaMedia: 0,
}

// ───────────── LOG COLORATO + FILE ─────────────
const colori = process.stdout.isTTY && !process.env.NO_COLOR
const C = { r: '\x1b[0m', dim: '\x1b[2m', bold: '\x1b[1m', rosso: '\x1b[31m', verde: '\x1b[32m', giallo: '\x1b[33m', mag: '\x1b[35m', cia: '\x1b[36m', sangue: '\x1b[38;5;196m', grigio: '\x1b[90m' }
const paint = (c, t) => colori ? c + t + C.r : t
const TIPI = { info: ['INFO   ', C.cia], ok: ['FATTO  ', C.verde], avviso: ['ALLERTA', C.giallo], errore: ['ERRORE ', C.rosso], conn: ['LINK   ', C.mag] }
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
  console.log(paint(C.grigio, new Date().toLocaleTimeString('it-IT') + ' │') + ' ' + paint(col, '◆ ' + icona) + paint(C.grigio, ' │ ') + paint(tipo === 'errore' ? C.bold + col : col, testo))
  const dettaglio = parti.find(p => p instanceof Error)?.stack
  scriviFile('[' + new Date().toISOString() + '] ' + tipo.toUpperCase() + ' ' + testo + (dettaglio ? '\n' + dettaglio : ''))
}

process.on('unhandledRejection', (e) => { stats.errori++; log('errore', 'Promessa non gestita ->', e instanceof Error ? e : String(e?.message || e)) })
process.on('uncaughtException', (e) => { stats.errori++; log('errore', 'Errore non gestito ->', e instanceof Error ? e : String(e?.message || e)) })

// se gli errori non gestiti si ripetono troppo in fretta, mi riconnetto da solo
const erroriRecenti = []
for (const ev of ['unhandledRejection', 'uncaughtException']) {
  process.on(ev, () => {
    const ora = Date.now()
    erroriRecenti.push(ora)
    while (erroriRecenti.length && ora - erroriRecenti[0] > 60000) erroriRecenti.shift()
    if (erroriRecenti.length >= 20 && !chiusura) {
      erroriRecenti.length = 0
      log('avviso', 'Troppi errori in un minuto: mi riconnetto')
      riavvia('troppi errori').catch(() => {})
    }
  })
}

// ───────────── UTILITÀ ─────────────
function durata(ms) {
  const s = Math.floor(ms / 1000), g = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), mi = Math.floor(s % 3600 / 60)
  return [g && g + 'g', (g || h) && h + 'h', (g || h || mi) && mi + 'm', (s % 60) + 's'].filter(Boolean).join(' ')
}

const soloCifre = (jid) => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '')

function nativoDi(i) {
  const p = i.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson
  if (!p) return ''
  try { return String(JSON.parse(p).id || '') } catch { return '' }
}

function testoDi(m) {
  const x = m.message || {}
  const i = x.ephemeralMessage?.message || x.viewOnceMessage?.message || x
  return i.conversation || i.extendedTextMessage?.text || i.imageMessage?.caption || i.videoMessage?.caption ||
    i.buttonsResponseMessage?.selectedButtonId || i.listResponseMessage?.singleSelectReply?.selectedRowId ||
    i.templateButtonReplyMessage?.selectedId || nativoDi(i) || ''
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

const senzaColori = (s) => String(s).replace(/\x1b\[[0-9;]*m/g, '')

function riquadro(righe, titolo) {
  const larg = (s) => [...senzaColori(s)].length
  const l = Math.max(...righe.map(larg), titolo ? larg(titolo) + 4 : 0)
  const b = (s) => paint(C.sangue, s)
  const su = titolo
    ? b('┏━') + paint('\x1b[41;97;1m', ' ' + titolo + ' ') + b('━'.repeat(l - larg(titolo) - 1) + '┓')
    : b('┏' + '━'.repeat(l + 2) + '┓')
  const out = [su]
  for (const r of righe) out.push(b('┃') + ' ' + r + ' '.repeat(l - larg(r)) + ' ' + b('┃'))
  out.push(b('┗' + '━'.repeat(l + 2) + '┛'))
  return out.join('\n')
}

const LOGO = [
  ' █████╗ ███████╗ █████╗ ',
  '██╔══██╗██╔════╝██╔══██╗',
  '███████║███████╗███████║',
  '██╔══██║╚════██║██╔══██║',
  '██║  ██║███████║██║  ██║',
  '╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝',
]
const GRAD = [196, 196, 160, 160, 124, 88]
const grad = (i, t) => colori ? '\x1b[38;5;' + GRAD[i % GRAD.length] + 'm' + C.bold + t + C.r : t
const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]

const FRASI_AVVIO = [
  'Ogni link è un nemico. Ogni nemico verrà tagliato.',
  'Non serve un esercito. Basta un contratto.',
  'Sangue chiama sangue.',
  'La guerra non finisce: cambia solo bersaglio.',
  'Chi disturba il campo ne esce a pezzi.',
  'Qui non si chiede il permesso.',
]
const FRASI_ADDIO = [
  'Il campo resta vuoto. Per ora.',
  'La lama si raffredda. Non si spezza.',
  'Torno nel sangue. Tornerò.',
]

const dente = (i) => paint('\x1b[38;5;' + (i % 2 ? 196 : 88) + 'm', i % 2 ? '╲' : '╱')
const denti = (n = 48) => Array.from({ length: n }, (_, i) => dente(i)).join('')

function infoBanner() {
  const nome = (config.nome || 'Asa').toUpperCase()
  return [
    paint(C.bold, nome + '  ·  WhatsApp Bot  ·  v' + VERSIONE),
    '» Runtime ........ Node ' + process.version,
    '» Libreria ....... Baileys by @itsliaaa',
    paint(C.grigio, 'Scrivi "aiuto" qui nel terminale per i comandi'),
  ]
}

function banner() {
  if (process.stdout.isTTY) process.stdout.write('\x1b]0;' + (config.nome || 'Asa') + ' Bot\x07')
  console.log('\n' + denti())
  console.log(LOGO.map((r, i) => grad(i, r)).join('\n'))
  console.log(denti())
  console.log(paint(C.sangue + C.bold, '  ◆ IL DIAVOLO DELLA GUERRA ◆'))
  console.log(paint(C.grigio, '  ' + sorteggia(FRASI_AVVIO)) + '\n')
  console.log(riquadro(infoBanner(), (config.nome || 'Asa').toUpperCase()) + '\n')
}

async function intro() {
  if (!process.stdout.isTTY || cfg.animazione === false || !colori) return banner()
  const pausa = (ms) => new Promise(r => setTimeout(r, ms))
  process.stdout.write('\x1b]0;' + (config.nome || 'Asa') + ' Bot\x07\n')
  for (let i = 0; i < 48; i++) { process.stdout.write(dente(i)); await pausa(8) }
  console.log('')
  for (let i = 0; i < LOGO.length; i++) { console.log(grad(i, LOGO[i])); await pausa(70) }
  console.log(denti())
  console.log(paint(C.sangue + C.bold, '  ◆ IL DIAVOLO DELLA GUERRA ◆'))
  console.log(paint(C.grigio, '  ' + sorteggia(FRASI_AVVIO)) + '\n')
  const fasi = ['sveglio il diavolo', 'affilo la lama', 'firmo il contratto']
  for (let p = 0; p <= 24; p++) {
    process.stdout.write('\r  ' + paint(C.sangue, '█'.repeat(p) + '░'.repeat(24 - p)) + ' ' + paint(C.grigio, fasi[Math.min(2, Math.floor(p / 8))].padEnd(20)))
    await pausa(35)
  }
  process.stdout.write('\r' + ' '.repeat(60) + '\r')
  console.log(riquadro(infoBanner(), (config.nome || 'Asa').toUpperCase()) + '\n')
}

function outro() {
  if (!process.stdout.isTTY) return
  console.log('\n' + riquadro([
    paint(C.sangue + C.bold, 'IL CONTRATTO SI CHIUDE'),
    '» Attiva per ..... ' + durata(Date.now() - stats.avvio),
    '» Comandi gestiti  ' + stats.gestiti,
    '» Errori ......... ' + stats.errori,
  ], 'SPENTA') + '\n' + paint(C.grigio, '  ' + sorteggia(FRASI_ADDIO)) + '\n')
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
  if (PREFISSI.some(p => testoDi(m).trim().startsWith(p)) && require('./lib/esilio').esiliato(m)) return
  esegui(async () => {
    const t = Date.now()
    try {
      await conTimeout(gestisci(sock, m, plugins), m)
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
    if (domandaAperta) return
    const [cmd, ...resto] = riga.trim().toLowerCase().split(/\s+/)
    switch (cmd) {
      case 'aiuto': case 'help': case '?':
        console.log('\n' + riquadro([
          'stato      → statistiche del bot',
          'plugin     → elenco plugin caricati',
          'reload     → ricarica i plugin',
          'riavvia    → riconnette il bot',
          'pulisci    → pulisce il terminale',
          'log [n]    → ultime righe del log',
          'gruppi     → gruppi in cui sono',
          'invia N T  → manda un messaggio a un numero',
          'backup     → salva subito la sessione',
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
      case 'log': {
        try {
          const n = Math.min(50, parseInt(resto[0]) || 15)
          const righe = fs.readFileSync(path.join(CARTELLA_LOG, 'asa.log'), 'utf8').trim().split('\n').slice(-n)
          console.log('\n' + righe.join('\n') + '\n')
        } catch { console.log('Nessun log disponibile.') }
        break
      }
      case 'gruppi': {
        try {
          const g = Object.values(await corrente.groupFetchAllParticipating())
          console.log('\n👥 ' + g.length + ' gruppi:\n' + g.map(x => ' • ' + (x.subject || '?') + ' (' + x.participants.length + ')').join('\n') + '\n')
        } catch (e) { log('errore', 'Non riesco a leggere i gruppi ->', e) }
        break
      }
      case 'invia': {
        const [dest, ...parole] = riga.trim().split(/\s+/).slice(1)
        const num = soloCifre(dest)
        if (!num || !parole.length) { console.log('Uso: invia 39333... testo del messaggio'); break }
        try { await corrente.sendMessage(num + '@s.whatsapp.net', { text: parole.join(' ') }); log('ok', 'Messaggio inviato a ' + num) } catch (e) { log('errore', 'Invio fallito ->', e) }
        break
      }
      case 'backup':
        if (typeof backupSessione === 'function') { backupSessione(); log('ok', 'Backup della sessione salvato') } else console.log('Backup non disponibile.')
        break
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
  if (cfg.backupMinuti > 0) setInterval(backupSessione, cfg.backupMinuti * 60000).unref()
  if (cfg.wakeLock && String(process.env.PREFIX || '').includes('com.termux')) require('child_process').exec('termux-wake-lock', () => {})
  if (cfg.heartbeatMinuti > 0) {
    setInterval(() => log('info', 'Stato · attivo da ' + durata(Date.now() - stats.avvio) + ' · ' + stats.gestiti + ' comandi · ' + stats.errori + ' errori · RAM ' + (process.memoryUsage().rss / 1048576).toFixed(0) + ' MB'), cfg.heartbeatMinuti * 60000).unref()
  }
  setInterval(() => {   // controllo di salute: se il socket è chiuso e nessuno se n'è accorto, mi riconnetto
    if (chiusura || fermato || !corrente) return
    const ws = corrente.ws
    if (ws && (ws.isClosed === true || ws.isClosing === true)) {
      log('avviso', 'Il socket risulta chiuso: mi riconnetto')
      riavvia('socket chiuso').catch(e => log('errore', 'Errore nel riavvio ->', e))
    }
  }, 60000).unref()
  guardaPlugin()
  consoleComandi()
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
    domandaAperta = true
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    rl.question(domanda, r => { rl.close(); domandaAperta = false; res(r.trim()) })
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
  fermato = false
  if (!plugins.size) caricaPlugin(plugins)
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
    for (let prova = 1; prova <= 3; prova++) {
      try {
        const codice = await sock.requestPairingCode(numero)
        console.log('\n' + riquadro(['Codice di collegamento:  ' + (codice.match(/.{1,4}/g) || [codice]).join('-')], 'PAIRING') + '\n')
        break
      } catch (e) {
        log('errore', 'Codice non ottenuto (tentativo ' + prova + '/3) ->', e)
        if (prova < 3) await delay(3000)
      }
    }
  }

  sock.ev.on('creds.update', async () => {
    await saveCreds()
    clearTimeout(timerBackup)
    timerBackup = setTimeout(() => { if (typeof backupSessione === 'function') backupSessione() }, 5000)
  })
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
      const nome = config.nome || 'Asa'
      const voce = (k, v) => '» ' + k.padEnd(15, '.') + ' ' + v
      console.log('\n' + riquadro([
        paint(C.sangue + C.bold, 'LA GUERRA HA INIZIO') + '  ·  ' + nome.toUpperCase() + ' È ONLINE',
        voce('Numero', soloCifre(sock.user?.id) || '?'),
        voce('Comandi', plugins.size + '  (plugin: ' + new Set(plugins.values()).size + ')'),
        voce('Anti-flood', cfg.antiFlood.attivo ? 'attivo' : 'spento'),
        voce('Ricarica auto', cfg.ricaricaAuto ? 'sì' : 'no'),
        voce('Timeout', cfg.timeoutComando ? cfg.timeoutComando + 's per comando' : 'nessuno'),
        voce('Messaggi vecchi', cfg.ignoraVecchi ? 'ignorati oltre ' + cfg.ignoraVecchi + 's' : 'accettati'),
      ], 'ONLINE') + '\n')
      scriviFile('[' + new Date().toISOString() + '] OK ' + nome + ' online')
      if (typeof backupSessione === 'function') backupSessione()
      avviaServizi()
      annunciaOwner(sock)
    }
    if (connection === 'close') {
      const codice = new Boom(lastDisconnect?.error)?.output?.statusCode
      if (codice === DisconnectReason.loggedOut) {
        fermato = true
        await sessioneChiusa(gen)
      } else if (codice === DisconnectReason.connectionReplaced) {
        fermato = true
        log('avviso', 'Sessione aperta altrove: non mi riconnetto. Chiudi l\'altra istanza e riavvia.')
        spegni('sessione aperta altrove').catch(() => {})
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
    if (type !== 'notify') return
    for (const m of lista) {
      if (m.message) messaggi.set(m.key.id, m.message)
      if (!m.message || m.key.fromMe) continue
      const chat = m.key.remoteJid || ''
      if (chat === 'status@broadcast' || chat.endsWith('@newsletter')) continue
      if (cfg.ignoraVecchi && Date.now() / 1000 - tempoDi(m) > cfg.ignoraVecchi) continue
      require('./bestemmie').conta(sock, m).catch(e => console.log('bestemmie ->', e.message))
      elabora(sock, m)
    }
  })
}

// ───────────── AIUTI: TIMEOUT, SESSIONE CHIUSA, SALVATAGGIO ─────────────
function conTimeout(promessa, m) {
  const s = cfg.timeoutComando
  if (!s) return promessa
  let timer
  const scadenza = new Promise((_, no) => {
    timer = setTimeout(() => no(new Error('comando bloccato da oltre ' + s + 's: ' + testoDi(m).split(' ')[0])), s * 1000)
  })
  return Promise.race([promessa, scadenza]).finally(() => clearTimeout(timer))
}

async function sessioneChiusa(gen) {
  log('errore', 'WhatsApp ha chiuso la sessione (dispositivo scollegato).')
  if (!process.stdin.isTTY) return log('errore', 'Cancella la cartella ' + config.sessione + ' e riavvia.')
  const r = (await chiedi('Vuoi ricollegare il bot adesso? (s/n): ')).toLowerCase()
  if (!r.startsWith('s')) return log('avviso', 'Ok. Per ripartire cancella la cartella ' + config.sessione + ' e riavvia.')
  try { fs.renameSync(config.sessione, config.sessione + '.vecchia-' + Date.now()) } catch (e) { return log('errore', 'Non riesco a spostare la sessione ->', e) }
  metodo = null
  if (gen === generazione && !chiusura) avvia().catch(e => log('errore', 'Errore nel riavvio ->', e))
}

function salvaDati() {
  try { require('./db').salva() } catch {}
  if (typeof backupSessione === 'function') backupSessione()
}

// ───────────── AVVISO ALL'OWNER ─────────────
function gotico(s) {
  return [...String(s)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    return c
  }).join('')
}

async function annunciaOwner(sock) {
  if (!cfg.avvisaOwner || avvisatoOwner) return
  avvisatoOwner = true
  const testo = [
    '༺ ' + gotico((config.nome || 'Asa').toLowerCase() + ' online') + ' ༻',
    '',
    '† ' + gotico('ora') + ' » ' + new Date().toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' }),
    '† ' + gotico('versione') + ' » ' + VERSIONE,
    '† ' + gotico('comandi') + ' » ' + plugins.size,
    '† ' + gotico('ram') + ' » ' + (process.memoryUsage().rss / 1048576).toFixed(0) + ' MB',
    '† ' + gotico('riconnessioni') + ' » ' + stats.riconnessioni,
  ].join('\n')

  // destinatari: uso gli indirizzi come sono scritti in config.owner (un LID resta xxxx@lid)
  const dest = new Set()
  for (const o of [].concat(config.owner || config.owners || config.proprietari || [])) {
    const s = String(o).trim()
    if (!s) continue
    if (s.includes('@')) dest.add(s.replace(/:\d+@/, '@'))
    else if (s.replace(/\D/g, '')) dest.add(s.replace(/\D/g, '') + '@s.whatsapp.net')
  }
  if (cfg.avvisaSeStesso && sock.user?.id) dest.add(soloCifre(sock.user.id) + '@s.whatsapp.net')
  if (!dest.size) return log('avviso', 'Nessun owner in config: non so a chi dire che sono online')

  for (const jid of dest) {
    try {
      let a = jid
      if (jid.endsWith('@s.whatsapp.net')) {   // per i numeri normali controllo che esistano
        try {
          const [r] = (await sock.onWhatsApp(jid)) || []
          if (!r?.exists) {
            log('errore', 'Il numero ' + soloCifre(jid) + ' non risulta su WhatsApp: controlla config.owner')
            continue
          }
          a = r.jid || jid
        } catch (e) { log('avviso', 'Non riesco a verificare ' + soloCifre(jid) + ', provo a scrivere lo stesso') }
      }
      const inviato = await sock.sendMessage(a, { text: testo })
      log('ok', 'Avviso di accensione inviato a ' + a + ' · id ' + String(inviato?.key?.id || '?').slice(0, 8))
    } catch (e) { log('avviso', 'Avviso a ' + jid + ' non riuscito ->', e) }
  }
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
  salvaDati()
  outro()
  try { corrente?.end?.(undefined) } catch {}
  await delay(500)
  process.exit(0)
}

process.on('SIGINT', () => spegni('Ctrl+C'))
process.on('SIGTERM', () => spegni('SIGTERM'))

intro().catch(() => {}).then(() => avvia()).catch(e => log('errore', 'Errore all\'avvio ->', e))
