const fs = require('fs')
let u = fs.readFileSync('ui.js', 'utf8')
const rep = (a, b) => { if (!u.includes(a)) throw new Error('non trovato: ' + a.slice(0, 50)); u = u.replace(a, b) }

rep("  const media = (t) => (img ? { image: { url: img }, caption: t } : { text: t })\n",
`  // immagine separata: prima la foto da sola, poi il menu con i bottoni
  const separata = !!img && config.menu.immagineSeparata !== false && modo !== 'testo'
  let fotoInviata = false
  const prima = async () => {
    if (!separata || fotoInviata) return
    await sock.sendMessage(jid, { image: { url: img }, caption: config.stile.firma }, citata)
    fotoInviata = true
  }
  const media = (t) => (img && !separata && !fotoInviata ? { image: { url: img }, caption: t } : { text: t })
`)
rep("  const citata = { quoted: m }\n\n  const metodi = {", "\n  const metodi = {")
rep("  const rapidi = [", "  const citata = { quoted: m }\n  const rapidi = [")
rep("    nativeflow: () => sock.sendMessage(jid, {\n      ...media(conBottone)",
    "    nativeflow: async () => { await prima(); return sock.sendMessage(jid, {\n      ...media(conBottone)")
rep("      nativeFlow: [{ text: '📜 Categorie', sections: sezioni }, ...rapidi],\n    }, citata),",
    "      nativeFlow: [{ text: '📜 Categorie', sections: sezioni }, ...rapidi],\n    }, citata) },")
rep("    bottoni: () => sock.sendMessage(jid, {\n      ...media(conBottone)",
    "    bottoni: async () => { await prima(); return sock.sendMessage(jid, {\n      ...media(conBottone)")
rep("...(plugins.has('ping') ? [{ text: '🏓 Ping', id: pre() + 'ping' }] : [])],\n    }, citata),",
    "...(plugins.has('ping') ? [{ text: '🏓 Ping', id: pre() + 'ping' }] : [])],\n    }, citata) },")
fs.writeFileSync('ui.js', u)

let c = fs.readFileSync('config.js', 'utf8')
if (!c.includes('immagineSeparata')) c = c.replace("    immagine: 'immagini/menu.jpg',", "    immagine: 'immagini/menu.jpg',\n    immagineSeparata: true,   // true = prima manda la foto, poi il menu con i bottoni")
fs.writeFileSync('config.js', c)
console.log('patch ok')
