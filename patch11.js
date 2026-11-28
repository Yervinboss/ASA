const fs = require('fs')
let s = fs.readFileSync('ui.js', 'utf8')
if (s.includes('PATCH11')) { console.log('Già applicata'); process.exit() }
const i = s.indexOf('async function inviaCategoria(ctx, cat) {')
const f = s.indexOf('// tabella con tutti i comandi')
if (i < 0 || f < 0 || f < i) { console.log('Punti non trovati'); process.exit() }
const nuova = [
  'async function inviaCategoria(ctx, cat) { // PATCH11',
  '  const { sock, jid, m, plugins } = ctx',
  '  const testo = testoCategoria(cat, plugins)',
  '  const citata = { quoted: m }',
  '  const imgCat = immagineCategoria(cat.id)',
  '  const tentativi = []',
  '  // foto e elenco in un solo messaggio; se la didascalia è troppo lunga, due messaggi',
  '  if (imgCat && testo.length <= 1000) {',
  "    tentativi.push(['foto con elenco', () => sock.sendMessage(jid, { senzaCanale: true, image: { url: imgCat }, caption: testo }, citata)])",
  '  } else if (imgCat) {',
  "    tentativi.push(['foto e poi elenco', async () => {",
  "      await sock.sendMessage(jid, { senzaCanale: true, image: { url: imgCat }, caption: cat.icona + ' ' + cat.titolo }, citata)",
  '      return sock.sendMessage(jid, { senzaCanale: true, text: testo }, citata)',
  '    }])',
  '  }',
  "  tentativi.push(['testo', () => sock.sendMessage(jid, { senzaCanale: true, text: testo }, citata)])",
  '  return provaInvio(tentativi)',
  '}',
  '',
  '',
].join('\n')
fs.writeFileSync('ui.js.bak11', s)
fs.writeFileSync('ui.js', s.slice(0, i) + nuova + s.slice(f))
console.log('ui.js aggiornato')
