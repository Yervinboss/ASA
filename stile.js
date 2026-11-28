const config = require('./config')

const BOLD = { maiusc: 0x1D5D4, minusc: 0x1D5EE, cifre: 0x1D7EC }
const MONO = { maiusc: 0x1D670, minusc: 0x1D68A, cifre: 0x1D7F6 }
const FRAK = { maiusc: 0x1D56C, minusc: 0x1D586, cifre: null }
const SERIF = { maiusc: 0x1D400, minusc: 0x1D41A, cifre: 0x1D7CE }

function conv(testo, b) {
  return [...testo].map(ch => {
    const c = ch.codePointAt(0)
    if (c >= 65 && c <= 90) return String.fromCodePoint(b.maiusc + c - 65)
    if (c >= 97 && c <= 122) return String.fromCodePoint(b.minusc + c - 97)
    if (b.cifre !== null && c >= 48 && c <= 57) return String.fromCodePoint(b.cifre + c - 48)
    return ch
  }).join('')
}

const SC = 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ'

function maiuscoletto(testo) {
  return [...String(testo).toLowerCase()].map(ch => {
    const i = ch.charCodeAt(0) - 97
    return i >= 0 && i < 26 ? SC[i] : ch
  }).join('')
}

const sangue = t => conv(String(t), FRAK)
const perCat = (id, t) => sangue(t)
const LINEA = '━━━━━━━━━━━━━━━━'

const FRASI = [
  '« Ogni guerra comincia con un contratto. »',
  '« Chi ha paura della guerra la combatte già. »',
  '« Il sangue versato non si dimentica. »',
  '« Un contratto si firma una volta sola. »',
  '« La motosega non chiede permesso. »',
  '« Dopo ogni battaglia, il silenzio. »',
]
const frase = () => FRASI[Math.floor(Math.random() * FRASI.length)]

function intestazione(icona, titolo, id) {
  return [
    `🪚${LINEA}🩸`,
    `  ${icona} ${perCat(id, String(titolo).toUpperCase())}`,
    `🩸${LINEA}🪚`,
  ].join('\n')
}

function riquadro(icona, titolo, righe, id) {
  return [`╭─⟦ ${icona} ${perCat(id, String(titolo).toUpperCase())} ⟧`, ...righe.map(r => `│ ${r}`), '╰──────────────'].join('\n')
}

const box = (icona, titolo, righe = [], id) =>
  [intestazione(icona, titolo, id), '', ...righe, '', config.stile.firma].join('\n')

const avviso = (righe, icona = '🩸', titolo = 'attenzione') =>
  riquadro(icona, titolo, [].concat(righe).flatMap(r => String(r).split('\n')))

const usoStile = (t) => (/^Uso:/.test(String(t)) ? avviso(String(t).replace(/^Uso:\s*/, ''), '📜', 'uso') : t)

module.exports = {
  sangue, perCat, riquadro, box, avviso, usoStile, frase,
  grassetto: t => conv(String(t), BOLD),
  mono: t => conv(String(t), MONO),
  serif: t => conv(String(t), SERIF),
  maiuscoletto,
  intestazione,
}
