const fs = require('fs')
const path = require('path')
const file = path.join(__dirname, '..', 'dati', 'esiliati.json')
const cifre = (j) => String(j || '').split('@')[0].split(':')[0]

let lista = []
try {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'))
  lista = (Array.isArray(d) ? d : Object.values(d)).map(j => j.includes('@') ? j : j + '@lid')
} catch {}
const salva = () => fs.writeFileSync(file, JSON.stringify(lista))
const ha = (j) => lista.some(x => cifre(x) === cifre(j))
const chiSono = (m) => [m.key.participant, m.key.participantAlt, m.key.remoteJid, m.key.remoteJidAlt]
  .filter(j => j && !j.endsWith('@g.us'))

module.exports = {
  cifre, chiSono,
  esiliato: (m) => chiSono(m).some(ha),
  esilia: (j) => { if (!ha(j)) { lista.push(j); salva() } },
  grazia: (j) => { const c = ha(j); lista = lista.filter(x => cifre(x) !== cifre(j)); salva(); return c },
  tutti: () => lista,
}
