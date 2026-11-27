const BOLD = { maiusc: 0x1D5D4, minusc: 0x1D5EE, cifre: 0x1D7EC }
const MONO = { maiusc: 0x1D670, minusc: 0x1D68A, cifre: 0x1D7F6 }
const SERIF = { maiusc: 0x1D400, minusc: 0x1D41A, cifre: 0x1D7CE }

function conv(testo, b) {
  return [...testo].map(ch => {
    const c = ch.codePointAt(0)
    if (c >= 65 && c <= 90) return String.fromCodePoint(b.maiusc + c - 65)
    if (c >= 97 && c <= 122) return String.fromCodePoint(b.minusc + c - 97)
    if (c >= 48 && c <= 57) return String.fromCodePoint(b.cifre + c - 48)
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

function intestazione(icona, titolo) {
  return [
    '╭━━━━━━━━━━━━━━━━━━╮',
    `   ${icona} *${serif(String(titolo).toUpperCase())}*`,
    '╰━━━━━━━━━━━━━━━━━━╯',
  ].join('\n')
}

module.exports = {
  grassetto: t => conv(String(t), BOLD),
  mono: t => conv(String(t), MONO),
  serif,
  maiuscoletto,
  intestazione,
}
