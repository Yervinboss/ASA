// Carte immagine in stile Chainsaw Man (nero, rosso sangue, tagli diagonali)
const { Jimp, loadFont } = require('jimp')
const { SANS_16_WHITE, SANS_32_WHITE, SANS_64_WHITE } = require('jimp/fonts')
const config = require('./config')
const { numeroDi } = require('./lib')

const L = 900
const A = 500
let font = null

async function caricaFont() {
  if (!font) font = { s: await loadFont(SANS_16_WHITE), m: await loadFont(SANS_32_WHITE), g: await loadFont(SANS_64_WHITE) }
  return font
}

// i font a bitmap non hanno emoji né accenti: tengo solo caratteri semplici
const pulisci = (t, max = 24) =>
  String(t ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, '').trim().slice(0, max)

function rett(img, x, y, w, h, [r, g, b, a = 255]) {
  img.scan(x, y, w, h, function (_x, _y, i) {
    this.bitmap.data[i] = r; this.bitmap.data[i + 1] = g; this.bitmap.data[i + 2] = b; this.bitmap.data[i + 3] = a
  })
}

// taglio diagonale: i pixel con (x + y*pendenza) tra da e a
function taglio(img, da, a, colore, pendenza = 0.55) {
  img.scan(0, 0, L, A, function (x, y, i) {
    const v = x + y * pendenza
    if (v >= da && v <= a) {
      this.bitmap.data[i] = colore[0]; this.bitmap.data[i + 1] = colore[1]; this.bitmap.data[i + 2] = colore[2]; this.bitmap.data[i + 3] = 255
    }
  })
}

async function avatar(sock, jid, iniziale) {
  const D = 170
  try {
    const url = await sock.profilePictureUrl(jid, 'image')
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) })
    const im = await Jimp.read(Buffer.from(await r.arrayBuffer()))
    im.cover({ w: D, h: D })
    return im
  } catch {
    const f = await caricaFont()
    const im = new Jimp({ width: D, height: D, color: 0x1d1d1fff })
    im.print({ font: f.g, x: 0, y: 50, text: { text: (iniziale || '?').toUpperCase().slice(0, 1), alignmentX: 2 }, maxWidth: D })
    return im
  }
}

async function disegna({ sock, jid, titolo, nome, righe = [], barra = null, piede }) {
  const f = await caricaFont()
  const img = new Jimp({ width: L, height: A, color: 0x0b0b0cff })

  taglio(img, 700, 780, [193, 18, 31])
  taglio(img, 805, 818, [235, 235, 235])
  taglio(img, 845, 910, [120, 10, 20])
  rett(img, 0, 0, L, 14, [193, 18, 31])
  rett(img, 0, A - 14, L, 14, [193, 18, 31])

  // avatar con anello bianco e rosso
  const D = 170
  const anello = new Jimp({ width: D + 24, height: D + 24, color: 0xc1121fff }).circle()
  const interno = new Jimp({ width: D + 12, height: D + 12, color: 0xffffffff }).circle()
  const foto = (await avatar(sock, jid, pulisci(nome, 1))).circle()
  img.composite(anello, 44, 104)
  img.composite(interno, 50, 110)
  img.composite(foto, 56, 116)

  img.print({ font: f.g, x: 270, y: 34, text: pulisci(titolo, 14).toUpperCase() })
  img.print({ font: f.s, x: 274, y: 112, text: pulisci(config.nome + ' - ' + config.menu.sottotitolo, 40).toUpperCase() })
  rett(img, 274, 138, 360, 4, [193, 18, 31])
  img.print({ font: f.m, x: 272, y: 152, text: pulisci(nome, 20) || 'Guerriero' })

  righe.slice(0, 4).forEach((r, i) => img.print({ font: f.m, x: 272, y: 212 + i * 44, text: pulisci(r, 28) }))

  if (barra) {
    rett(img, 272, 408, 230, 24, [42, 42, 44])
    rett(img, 272, 408, Math.round(230 * Math.max(0, Math.min(1, barra.perc))), 24, [193, 18, 31])
    img.print({ font: f.s, x: 272, y: 438, text: pulisci(barra.testo, 30) })
  }
  if (piede) img.print({ font: f.s, x: 50, y: 462, text: pulisci(piede, 50) })

  return img.getBuffer('image/png')
}

const profilo = (sock, jid, u, p, pos) => disegna({
  sock, jid, titolo: 'profilo', nome: u.nome || numeroDi(jid),
  righe: [`Livello ${p.livello}`, `Soldi ${u.soldi}`, `Vittorie ${u.vittorie}`, `Classifica #${pos}`],
  barra: { perc: p.perc, testo: `${p.attuale}/${p.serve} XP` },
  piede: 'Ogni guerra comincia con un contratto',
})

const livello = (sock, jid, u, lv, premio) => disegna({
  sock, jid, titolo: 'livello ' + lv, nome: u.nome || numeroDi(jid),
  righe: ['Sei salito di livello!', `Premio +${premio} monete`],
  piede: 'Continua a combattere',
})

const benvenuto = (sock, jid, gruppo, azione) => disegna({
  sock, jid, titolo: azione === 'add' ? 'benvenuto' : 'addio', nome: '+' + numeroDi(jid),
  righe: [azione === 'add' ? 'Nuovo contrattista in' : 'Ha lasciato', pulisci(gruppo, 26) || 'questo gruppo'],
  piede: 'Ogni guerra comincia con un contratto',
})

module.exports = { profilo, livello, benvenuto, pulisci }

// ASA-DIAVOLO: carta dell'evocazione (usata da .evoca)
module.exports.diavolo = (sock, jid, u, d, r, atk, copie) => disegna({
  sock, jid, titolo: 'evocazione', nome: u.nome || numeroDi(jid),
  righe: [d.corto, 'Rarita ' + r.nome, 'Attacco +' + atk, 'Copie ' + copie],
  piede: d.mossa,
})
