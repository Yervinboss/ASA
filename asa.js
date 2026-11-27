const { makeWASocket, DisconnectReason, useMultiFileAuthState, delay } = require('@itsliaaa/baileys')
const { Boom } = require('@hapi/boom')
const pino = require('pino')
const fs = require('fs')
const path = require('path')
const readline = require('readline')
const config = require('./config')
const { leggiTesto, applicaCanale } = require('./lib')

const plugins = new Map()

function caricaPlugin() {
  plugins.clear()
  const dir = path.join(__dirname, 'plugins')
  for (const f of fs.readdirSync(dir).filter(x => x.endsWith('.js'))) {
    try {
      const p = require(path.join(dir, f))
      for (const c of p.cmd) plugins.set(c, p)
    } catch (e) {
      console.log('Errore nel plugin', f, '->', e.message)
    }
  }
  console.log('Plugin caricati:', plugins.size)
}

function chiedi(domanda) {
  return new Promise(res => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
    rl.question(domanda, r => { rl.close(); res(r.trim()) })
  })
}


const qrcode = require('qrcode-terminal')
let metodo = null

async function scegliMetodo() {
  console.log('\n⚔️ Come vuoi collegare Asa?\n  1) QR code\n  2) Pairing code\n')
  let s = ''
  while (s !== '1' && s !== '2') s = await chiedi('Scegli 1 o 2: ')
  return s
}

async function avvia() {
  caricaPlugin()
  const { state, saveCreds } = await useMultiFileAuthState(config.sessione)
  const nuova = !state.creds.registered
  if (nuova && !metodo) metodo = await scegliMetodo()

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    browser: ['Asa', 'Chrome', '1.0.0'],
  })

  applicaCanale(sock)

  if (nuova && metodo === '2') {
    const numero = await chiedi('Numero con prefisso, senza + (es. 39333...): ')
    await delay(3000)
    const codice = await sock.requestPairingCode(numero)
    console.log('\nCodice di collegamento:', codice, '\n')
  }

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', ({ connection, lastDisconnect, qr }) => {
    if (qr && metodo === '1') {
      console.log('\nScansiona il QR da WhatsApp → Dispositivi collegati:\n')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') console.log('⚔️ Asa è online.')
    if (connection === 'close') {
      const codice = new Boom(lastDisconnect?.error)?.output?.statusCode
      if (codice === DisconnectReason.loggedOut) {
        console.log('Sessione chiusa. Cancella la cartella', config.sessione, 'e riavvia.')
      } else {
        console.log('Connessione persa, riprovo...')
        avvia()
      }
    }
  })

  const attese = new Map()

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const m = messages[0]
    if (!m?.message || m.key.fromMe) return
    const testo = leggiTesto(m)
    const jid = m.key.remoteJid

    const base = {
      sock, m, jid, plugins,
      inizio: Date.now(),
      reply: (t) => sock.sendMessage(jid, { text: t }, { quoted: m }),
      attendi: (id, fn) => {
        attese.set(id, fn)
        setTimeout(() => attese.delete(id), 10 * 60 * 1000)
      },
    }

    const citato = m.message.extendedTextMessage?.contextInfo?.stanzaId
    if (citato && attese.has(citato)) {
      const gestito = await attese.get(citato)(testo.trim(), base)
      if (gestito) return
    }

    if (!testo.startsWith(config.prefisso)) return
    const [comando, ...args] = testo.slice(config.prefisso.length).trim().split(/\s+/)
    const plugin = plugins.get(comando.toLowerCase())
    if (!plugin) return

    const ctx = { ...base, args, comando: comando.toLowerCase(), testo: args.join(' ') }
    try {
      await plugin.run(ctx)
    } catch (e) {
      console.log('Errore nel comando', comando, '->', e)
      await ctx.reply(config.stile.errore)
    }
  })
}

avvia()
