const fs = require('fs')
function patch(file, coppie) {
  let t = fs.readFileSync(file, 'utf8')
  for (const [a, b] of coppie) {
    if (!t.includes(a)) throw new Error(file + ' - non trovato: ' + a.slice(0, 60))
    t = t.replace(a, b)
  }
  fs.writeFileSync(file, t)
}

patch('stile.js', [
  ["const SERIF = {", "const SCRIPT = { maiusc: 0x1D4D0, minusc: 0x1D4EA, cifre: null }\nconst SBI = { maiusc: 0x1D63C, minusc: 0x1D656, cifre: null }\nconst SERIF = {"],
  ["const LINEA = '━━━━━━━━━━━━━━━━'",
   "const LINEA = '━━━━━━━━━━━━━━━━'\n\n// ogni categoria ha il suo carattere; il resto usa il grassetto pulito (più leggibile)\nconst FONT_CAT = { giochi: FRAK, musica: SCRIPT, strumenti: MONO, gruppo: SBI, canale: SERIF }\nconst perCat = (id, t) => conv(String(t), FONT_CAT[id] || BOLD)"],
  ["function intestazione(icona, titolo) {", "function intestazione(icona, titolo, id) {"],
  ["`  ${icona} ${sangue(String(titolo).toUpperCase())}`,", "`  ${icona} ${perCat(id, String(titolo).toUpperCase())}`,"],
  ["function riquadro(icona, titolo, righe) {", "function riquadro(icona, titolo, righe, id) {"],
  ["`╭─⟦ ${icona} ${sangue(String(titolo).toUpperCase())} ⟧`", "`╭─⟦ ${icona} ${perCat(id, String(titolo).toUpperCase())} ⟧`"],
  ["  sangue,\n", "  sangue,\n  perCat,\n"],
])

patch('ui.js', [
  ["const { serif, maiuscoletto, sangue, intestazione, riquadro } = require('./stile')", "const { serif, maiuscoletto, grassetto, intestazione, riquadro } = require('./stile')"],
  ["return riquadro(c.icona, c.titolo, righe)\n", "return riquadro(c.icona, c.titolo, righe, c.id)\n"],
  ["*${sangue('CONTRATTISTA')}*", "*${grassetto('CONTRATTISTA')}*"],
  ["return riquadro(cat.icona, cat.titolo, righe).split('\\n')", "return riquadro(cat.icona, cat.titolo, righe, cat.id).split('\\n')"],
  ["intestazione(cat.icona, cat.titolo), ''", "intestazione(cat.icona, cat.titolo, cat.id), ''"],
  ["config.menu.immagineSeparata !== false && modo !== 'testo'", "config.menu.immagineSeparata !== false"],
  ["    testo: () => sock.sendMessage(jid, { ...media(conNumero), mentions: [chi] }, citata),",
   "    // iPhone: prima la foto, poi il menu in testo (così il testo porta il \"Visualizza canale\" in fondo)\n    testo: async () => { await prima(); return sock.sendMessage(jid, { ...media(conNumero), mentions: [chi] }, citata) },"],
])

patch('plugins/canale.js', [
  ["intestazione('📢', 'canale ufficiale')", "intestazione('📢', 'canale ufficiale', 'canale')"],
])
console.log('patch2 ok')
