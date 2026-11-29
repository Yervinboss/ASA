// Uso: node dividi.js plugins/gruppo.js
// Divide un plugin con più comandi (module.exports = [ ... ]) in una cartella, un file per comando.
const fs = require('fs')
const path = require('path')

const file = process.argv[2]
if (!file || !fs.existsSync(file)) { console.log('Uso: node dividi.js plugins/<file>.js'); process.exit(1) }

const src = fs.readFileSync(file, 'utf8')
const m = src.match(/^module\.exports\s*=\s*\[/m)
if (!m) { console.log('Questo file non esporta un elenco di comandi: niente da dividere.'); process.exit(1) }

const testa = src.slice(0, m.index)
const corpo = src.slice(m.index + m[0].length, src.lastIndexOf(']'))
const sali = (t) => t.replace(/require\((['"])\.\.\//g, 'require($1../../')

const nomi = []
// destructuring anche su più righe
for (const x of testa.matchAll(/^(?:const|let|var)\s+\{([^}]+)\}\s*=/gm)) {
  x[1].split(',').forEach(n => nomi.push(n.replace(/\/\/.*$/gm, '').split(':').pop().trim()))
}
for (const x of testa.matchAll(/^(?:const|let|var)\s+(\w+)\s*=/gm)) nomi.push(x[1])
for (const x of testa.matchAll(/^(?:async\s+)?function\s+(\w+)/gm)) nomi.push(x[1])
const unici = [...new Set(nomi.filter(Boolean))]

const righe = corpo.split('\n')
const blocchi = []
let corrente = null
for (const r of righe) {
  if (!corrente && /^  \{\s*$/.test(r)) corrente = [r]
  else if (corrente) {
    corrente.push(r)
    if (/^  \},?\s*$/.test(r)) { blocchi.push(corrente); corrente = null }
  }
}
if (!blocchi.length) { console.log('Non ho trovato comandi da dividere.'); process.exit(1) }

const cartella = path.join(path.dirname(file), path.basename(file, '.js'))
if (fs.existsSync(cartella)) { console.log('La cartella ' + cartella + ' esiste già: la tolgo o la rinomino e riprova.'); process.exit(1) }
fs.mkdirSync(cartella, { recursive: true })

fs.writeFileSync(path.join(cartella, '_comune.js'),
  sali(testa).trimEnd() + '\n\nmodule.exports = { ' + unici.join(', ') + ' }\n')

const usati = new Set()
for (const b of blocchi) {
  const testo = b.map(r => r.replace(/^  /, '')).join('\n').replace(/,\s*$/, '')
  let nome = (testo.match(/nome:\s*['"]([^'"]+)['"]/) || [])[1] || 'comando'
  nome = nome.replace(/[^\w-]/g, '')
  while (usati.has(nome)) nome += '_2'
  usati.add(nome)
  const intest = unici.length ? 'const { ' + unici.join(', ') + " } = require('./_comune')\n\n" : ''
  fs.writeFileSync(path.join(cartella, nome + '.js'), intest + 'module.exports = ' + sali(testo) + '\n')
}

fs.mkdirSync('backup', { recursive: true })
fs.renameSync(file, path.join('backup', path.basename(file)))
console.log('Fatto: ' + blocchi.length + ' comandi in ' + cartella + '/ (originale in backup/' + path.basename(file) + ')')
