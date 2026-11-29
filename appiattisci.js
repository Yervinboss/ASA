// Uso: node appiattisci.js
// Porta i file delle sottocartelle di plugins/ direttamente dentro plugins/ (niente cartelle).
// Il file di supporto di ogni cartella diventa plugins/_<cartella>.js (il _ lo fa saltare come comando).
const fs = require('fs')
const path = require('path')

const dir = path.join(process.cwd(), 'plugins')
if (!fs.existsSync(dir)) { console.log('Non trovo la cartella plugins/ qui: entra in ~/asa-bot.'); process.exit(1) }

let spostati = 0
for (const cartella of fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => e.name)) {
  const sorgente = path.join(dir, cartella)
  for (const f of fs.readdirSync(sorgente).filter(x => x.endsWith('.js'))) {
    let nome = f === '_comune.js' ? '_' + cartella + '.js' : f
    if (fs.existsSync(path.join(dir, nome))) nome = cartella + '-' + nome
    let testo = fs.readFileSync(path.join(sorgente, f), 'utf8')
    testo = testo
      .replace(/require\((['"])\.\.\/\.\.\//g, 'require($1../')
      .replace(/require\((['"])\.\/_comune\1\)/g, "require('./_" + cartella + "')")
    fs.writeFileSync(path.join(dir, nome), testo)
    fs.unlinkSync(path.join(sorgente, f))
    spostati++
    if (nome !== f) console.log(cartella + '/' + f + '  ->  ' + nome)
  }
  if (!fs.readdirSync(sorgente).length) fs.rmdirSync(sorgente)
  else console.log('Attenzione: in ' + cartella + '/ sono rimasti dei file non .js, non la tolgo.')
}
console.log('Fatto: ' + spostati + ' file portati in plugins/')
