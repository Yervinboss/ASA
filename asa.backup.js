const { makeWASocket, DisconnectReason, useMultiFileAuthState, delay } = require('@itsliaaa/baileys')
const { Boom } = require('@hapi/boom')
const pino = require('pino')
const readline = require('readline')
const qrcode = require('qrcode-terminal')
const config = require('./config')
const { applicaCanale, caricaPlugin, creaCache, gruppiCache, tempoDi } = require('./lib')
const { gestisci } = require('./handler')

const plugins = new Map()
const messaggi = require('./lib').messaggiCache   // serve a WhatsApp per rinviare/decifrare i messaggi
const EVENTI = ['group-participants.update', 'groups.update', 'call']

let generazione = 0   // ogni connessione ha un numero: gli eventi di quelle vecchie vengono ignorati
let metodo = null
let numero = null
let tentativi = 0

process.on('unhandledRejection', (e) => console.log('Promessa non gestita ->', e?.message || e))
process.on('uncaughtException', (e) => console.log('Errore non gestito ->', e?.message || e))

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
      if (nome === 'group-participants.update' && dati?.id) gruppiCache.del(dati.id)
      if (nome === 'groups.update') for (const g of [].concat(dati || [])) if (g?.id) gruppiCache.del(g.id)
      for (const p of new Set(plugins.values())) {
        const fn = p.eventi?.[nome]
        if (!fn) continue
        try { await fn({ sock, dati, plugins }) } catch (e) { console.log('Errore nell\'evento', nome, 'del plugin', p.nome, '->', e.message) }
      }
    })
  }
}

async function avvia() {
  caricaPlugin(plugins)
  const gen = ++generazione
  const { state, saveCreds } = await useMultiFileAuthState(config.sessione)
  const nuova = !state.creds.registered
  if (nuova && !metodo) metodo = await scegliMetodo()

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['Asa', 'Chrome', '1.0.0'],
    markOnlineOnConnect: !!config.bot.online,
    syncFullHistory: false,
    getMessage: async (key) => messaggi.get(key.id),
    cachedGroupMetadata: async (jid) => gruppiCache.get(jid),
  })

  applicaCanale(sock)

  // ricordo ogni messaggio inviato (serve per i rinvii e per i sondaggi)
  const invia = sock.sendMessage.bind(sock)
  sock.sendMessage = async (...a) => {
    const r = await invia(...a)
    if (r?.key?.id && r.message) messaggi.set(r.key.id, r.message)
    return r
  }

  if (nuova && metodo === '2') {
    if (!numero) numero = (await chiedi('Numero con prefisso, senza + (es. 39333...): ')).replace(/\D/g, '')
    await delay(3000)
    try {
      const codice = await sock.requestPairingCode(numero)
      console.log('\nCodice di collegamento:', codice, '\n')
    } catch (e) { console.log('Impossibile ottenere il codice ->', e.message) }
  }

  sock.ev.on('creds.update', saveCreds)
  collegaEventi(sock, gen)

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (gen !== generazione) return
    if (qr && metodo === '1') {
      console.log('\nScansiona il QR da WhatsApp → Dispositivi collegati:\n')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') {
      tentativi = 0
      console.log('⚔️ ' + config.nome + ' è online.')
    }
    if (connection === 'close') {
      const codice = new Boom(lastDisconnect?.error)?.output?.statusCode
      if (codice === DisconnectReason.loggedOut) {
        console.log('Sessione chiusa. Cancella la cartella', config.sessione, 'e riavvia.')
      } else if (codice === DisconnectReason.connectionReplaced) {
        console.log('Sessione aperta altrove: non mi riconnetto. Chiudi l\'altra istanza e riavvia.')
      } else {
        const attesa = codice === DisconnectReason.restartRequired ? 0 : Math.min(30000, 2000 * ++tentativi)
        console.log('Connessione persa (codice ' + codice + '), riprovo tra ' + attesa / 1000 + 's...')
        await delay(attesa)
        avvia().catch(e => console.log('Errore nel riavvio ->', e.message))
      }
    }
  })

  sock.ev.on('messages.upsert', ({ messages: lista, type }) => {
    if (gen !== generazione || type !== 'notify') return
    for (const m of lista) {
      if (m.message) messaggi.set(m.key.id, m.message)
      if (!m.message || m.key.fromMe) continue
      const chat = m.key.remoteJid || ''
      if (chat === 'status@broadcast' || chat.endsWith('@newsletter')) continue
      if (config.bot.ignoraVecchi && Date.now() / 1000 - tempoDi(m) > config.bot.ignoraVecchi) continue
      gestisci(sock, m, plugins).catch(e => console.log('Errore nel gestore ->', e))
    }
  })
}

avvia().catch(e => console.log('Errore all\'avvio ->', e))
