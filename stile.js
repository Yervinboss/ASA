const BOLD = { maiusc: 0x1D5D4, minusc: 0x1D5EE, cifre: 0x1D7EC }
const MONO = { maiusc: 0x1D670, minusc: 0x1D68A, cifre: 0x1D7F6 }
const FRAK = { maiusc: 0x1D56C, minusc: 0x1D586, cifre: null }
const SCRIPT = { maiusc: 0x1D4D0, minusc: 0x1D4EA, cifre: null }
const SBI = { maiusc: 0x1D63C, minusc: 0x1D656, cifre: null }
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

const serif = t => conv(String(t), SERIF)

// stile "Chainsaw Man": gotico spezzato + sangue + motosega
const sangue = t => conv(String(t), FRAK)
const LINEA = '━━━━━━━━━━━━━━━━'

// ogni categoria ha il suo carattere; il resto usa il grassetto pulito (più leggibile)
const FONT_CAT = { giochi: FRAK, musica: SCRIPT, strumenti: MONO, gruppo: SBI, canale: SERIF }
const perCat = (id, t) => conv(String(t), FONT_CAT[id] || BOLD)

function intestazione(icona, titolo, id) {
  return [
    `🪚${LINEA}🩸`,
    `  ${icona} ${perCat(id, String(titolo).toUpperCase())}`,
    `🩸${LINEA}🪚`,
  ].join('\n')
}

// riquadro di una categoria: titolo gotico + righe
function riquadro(icona, titolo, righe, id) {
  return [`╭─⟦ ${icona} ${perCat(id, String(titolo).toUpperCase())} ⟧`, ...righe.map(r => `│ ${r}`), '╰──────────────'].join('\n')
}

module.exports = {
  sangue,
  perCat,
  riquadro,
  grassetto: t => conv(String(t), BOLD),
  mono: t => conv(String(t), MONO),
  serif,
  maiuscoletto,
  intestazione,
}
