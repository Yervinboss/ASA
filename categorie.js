const fs = require('fs')
const path = require('path')
const config = require('./config')

const dir = path.resolve(__dirname, 'dati')
const fileCat = path.join(dir, 'categorie.json')
const fileMenu = path.join(dir, 'menu.json')
let caricato = false

const leggi = (f, def) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')) } catch { return def } }
const scrivi = (f, o) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, 2)) }

const leggiMenu = () => ({ nascosti: [], spostati: {}, rimosse: [], ordine: [], ...leggi(fileMenu, {}) })
const salvaMenu = (o) => scrivi(fileMenu, o)

function aggiungi(c) {
  const e = config.categorie.find(x => x.id === c.id)
  if (e) Object.assign(e, c)
  else config.categorie.push({ ...c })
}
function carica() {
  if (caricato) return
  caricato = true
  for (const c of leggi(fileCat, [])) aggiungi(c)
}
function salva(c) {
  carica()
  const l = leggi(fileCat, []).filter(x => x.id !== c.id)
  l.push(c)
  scrivi(fileCat, l)
  const o = leggiMenu()
  if (o.rimosse.includes(c.id)) { o.rimosse = o.rimosse.filter(x => x !== c.id); salvaMenu(o) }
  aggiungi(c)
}

// applica personalizzazioni e categorie nuove trovate nei plugin
function sincronizza(plugins) {
  carica()
  const o = leggiMenu()
  if (o.sottotitolo) config.menu.sottotitolo = o.sottotitolo
  if (o.firma) config.stile.firma = o.firma
  for (const p of new Set(plugins.values())) {
    if (p._cat === undefined) p._cat = p.categoria
    const id = p.cmd && p.cmd[0]
    p.categoria = o.spostati[id] || p._cat
    p._nascostoMenu = o.nascosti.includes(id)
    if (!p.categoria || p.nascosto || p.categoria === 'owner') continue
    if (o.rimosse.includes(p.categoria)) continue
    if (config.categorie.some(c => c.id === p.categoria)) continue
    config.categorie.push({ id: p.categoria, icona: '📁', titolo: p.categoria[0].toUpperCase() + p.categoria.slice(1) })
  }
  for (let i = config.categorie.length - 1; i >= 0; i--) {
    if (o.rimosse.includes(config.categorie[i].id) || config.categorie[i].id === 'owner') config.categorie.splice(i, 1)
  }
  if (o.ordine.length) {
    const pos = (c) => { const i = o.ordine.indexOf(c.id); return i < 0 ? 99 : i }
    config.categorie.sort((a, b) => pos(a) - pos(b))
  }
}

module.exports = { carica, salva, sincronizza, leggiMenu, salvaMenu }
