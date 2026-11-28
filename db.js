const fs = require('fs')
const path = require('path')

const file = path.join(__dirname, 'dati.json')
const dati = {}
try { Object.assign(dati, JSON.parse(fs.readFileSync(file, 'utf8'))) } catch {}

function scrivi() {
  try {
    fs.writeFileSync(file + '.tmp', JSON.stringify(dati, null, 1))
    fs.renameSync(file + '.tmp', file)
  } catch (e) { console.log('Errore nel salvataggio di dati.json ->', e.message) }
}

// salva dopo mezzo secondo dall'ultima modifica (così tante modifiche = una sola scrittura)
let timer = null
function salva() {
  clearTimeout(timer)
  timer = setTimeout(() => { timer = null; scrivi() }, 500)
}

// salva subito (usato all'uscita, per non perdere gli ultimi dati)
function salvaOra() {
  if (!timer) return
  clearTimeout(timer)
  timer = null
  scrivi()
}

for (const segnale of ['SIGINT', 'SIGTERM']) process.on(segnale, () => { salvaOra(); process.exit(0) })
process.on('exit', salvaOra)

function gruppo(jid) {
  dati.gruppi = dati.gruppi || {}
  dati.gruppi[jid] = dati.gruppi[jid] || {}
  return dati.gruppi[jid]
}

module.exports = { dati, salva, salvaOra, gruppo }
