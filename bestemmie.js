const fs = require('fs')
const path = require('path')

const FILE = path.join(__dirname, 'dati', 'bestemmie.json')
let dati = {}
try { dati = JSON.parse(fs.readFileSync(FILE, 'utf8')) } catch (e) {
  if (e.code !== 'ENOENT') fs.copyFileSync(FILE, FILE + '.rotto')
}

// le lettere doppie vengono ridotte a una: porcooo -> porco
const REGEX = /\b(?:porc[oa]\s*(?:dio|idio|madona|gesu|cristo)|dio\s*(?:porco|cane|merda|bestia|maiale|boia|ladro|schifoso|infame)|madona\s*(?:putana|troia|porca|maiala)|cristo\s*(?:porco|cane))\b/g

async function conta(sock, m) {
  const jid = m.key.remoteJid
  if (!jid.endsWith('@g.us')) return
  const msg = m.message?.ephemeralMessage?.message || m.message
  const testo = msg?.conversation || msg?.extendedTextMessage?.text ||
    msg?.imageMessage?.caption || msg?.videoMessage?.caption
  if (!testo) return

  const pulito = testo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(.)\1+/g, '$1')
  const senza = pulito.replace(/\b(?:oh? (?:mio )?dio|mio dio|grazie (?:a )?dio|se dio vuole|amor di dio)\b/g, ' ')
  const SOLI = /\b(?:porc[oa]|managia|maledet[oa]|can[e]?|merda)\s*sant?[oa]?[\s'’]*[a-z]+|\b(?:dio|idio|madona|gesu|cristo)\b/g
  let n = 0
  const resto = senza.replace(REGEX, () => { n++; return ' ' })
  n += (resto.match(SOLI) || []).length
  if (!n) return

  const chi = m.key.participant
  dati[jid] ||= {}
  const prima = dati[jid][chi] || 0
  const ora = prima + n
  dati[jid][chi] = ora
  fs.mkdirSync(path.dirname(FILE), { recursive: true })
  fs.writeFileSync(FILE, JSON.stringify(dati))

  const soglia = [10, 25, 50].some(s => prima < s && ora >= s) ||
    Math.floor(ora / 100) > Math.floor(prima / 100)
  if (soglia) {
    await sock.sendMessage(jid, { text: `🤬 @${chi.split('@')[0]} è arrivato a *${ora}* bestemmie!`, mentions: [chi] })
  }
}

module.exports = { conta, dati: () => dati }
