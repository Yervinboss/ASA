const fs = require('fs')
const path = require('path')

const file = path.join(__dirname, 'dati.json')
const dati = {}
try { Object.assign(dati, JSON.parse(fs.readFileSync(file, 'utf8'))) } catch {}

let timer = null
function salva() {
  clearTimeout(timer)
  timer = setTimeout(() => {
    try {
      fs.writeFileSync(file + '.tmp', JSON.stringify(dati, null, 1))
      fs.renameSync(file + '.tmp', file)
    } catch (e) { console.log('Errore nel salvataggio di dati.json ->', e.message) }
  }, 500)
}

function gruppo(jid) {
  dati.gruppi = dati.gruppi || {}
  dati.gruppi[jid] = dati.gruppi[jid] || {}
  return dati.gruppi[jid]
}

module.exports = { dati, salva, gruppo }
