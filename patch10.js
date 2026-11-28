const fs = require('fs')
let s = fs.readFileSync('ui.js', 'utf8')
if (s.includes('PATCH10')) { console.log('Già applicata'); process.exit() }

const a = "const immagine = () => (fs.existsSync(percorsoImmagine()) ? percorsoImmagine() : null)"
const b = "const tentativi = []\n"
const c = "MODI, percorsoImmagine,"
if (![a, b, c].every((x) => s.includes(x))) { console.log('Righe non trovate'); process.exit() }
fs.writeFileSync('ui.js.bak10', s)

s = s.replace(a, () => a +
  "\nconst percorsoCategoria = (id) => path.resolve(__dirname, 'immagini', 'categorie', id + '.jpg') // PATCH10" +
  "\nconst immagineCategoria = (id) => (fs.existsSync(percorsoCategoria(id)) ? percorsoCategoria(id) : null)")

s = s.replace(b, () => b +
  "  const imgCat = immagineCategoria(cat.id)\n" +
  "  if (imgCat) {\n" +
  "    try { await sock.sendMessage(jid, { senzaCanale: true, image: { url: imgCat }, caption: `${cat.icona} ${cat.titolo}` }, citata) }\n" +
  "    catch (e) { console.log('Foto categoria non inviata:', e.message) }\n" +
  "  }\n")

s = s.replace(c, () => "MODI, percorsoImmagine, percorsoCategoria,")
fs.writeFileSync('ui.js', s)
console.log('ui.js aggiornato')
