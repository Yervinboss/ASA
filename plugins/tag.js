const config = require('../config')

// ───────── stile gotico grassetto ─────────
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const titolo = (t) => `༺ ${gotico(t)} ༻`

// toglie gli involucri (messaggi effimeri, documento con didascalia)
const sbusta = (msg) => {
  let c = msg
  for (let i = 0; i < 3; i++) c = c?.ephemeralMessage?.message || c?.documentWithCaptionMessage?.message || c
  return c
}
const tipoDi = (c) => Object.keys(c || {}).find(k => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage')
const SOLO_TESTO = ['conversation', 'extendedTextMessage']
const CON_DIDASCALIA = ['imageMessage', 'videoMessage', 'documentMessage']

module.exports = {
  nome: 'tag',
  categoria: 'gruppo',
  desc: 'Tagga tutti in modo invisibile (testo, foto, video, audio, sticker...)',
  uso: 'testo  |  rispondi a un messaggio  |  foto con didascalia',
  gruppo: true,
  admin: true,
  cmd: ['tag', 'hidetag', 'notifica'],

  run: async (ctx) => {
    const { sock, jid, m, args, prefisso } = ctx

    const gr = await ctx.infoGruppo(true).catch(() => null)
    if (!gr) return ctx.errore('Non riesco a leggere i dati del gruppo, riprova tra poco.')
    const tutti = gr.meta.participants.map(p => p.id).filter(Boolean)

    // il messaggio del comando: testo o didascalia, senza il comando davanti
    const mio = sbusta(m.message)
    const tMio = tipoDi(mio)
    const grezzo = mio?.conversation || mio?.extendedTextMessage?.text || mio?.[tMio]?.caption || ''
    const scritto = (grezzo.replace(/^\S+\s*/, '') || args.join(' ')).trim()

    // eventuale messaggio a cui sto rispondendo
    const ci = mio?.[tMio]?.contextInfo
    const citato = sbusta(ci?.quotedMessage)

    // cosa rimandare: prima il media allegato al comando, poi il messaggio citato
    let base = null
    let key = null
    if (tMio && !SOLO_TESTO.includes(tMio)) { base = mio; key = m.key }
    else if (citato && tipoDi(citato)) {
      base = citato
      key = { remoteJid: jid, fromMe: false, id: ci.stanzaId, participant: ci.participant }
    }

    const tBase = base && tipoDi(base)

    // solo testo: scritto da te oppure copiato dal messaggio citato
    if (!base || SOLO_TESTO.includes(tBase)) {
      const testo = scritto || base?.conversation || base?.extendedTextMessage?.text || ''
      if (!testo) {
        return ctx.reply([
          titolo('tag'),
          '',
          `† ${gotico('tagga tutti senza farsi vedere')}`,
          `† esempio: ${prefisso}tag ciao a tutti`,
          '† oppure rispondi a una foto, un video, un audio o uno sticker con il comando',
          `† oppure manda una foto con didascalia ${prefisso}tag testo`,
        ].join('\n'))
      }
      return sock.sendMessage(jid, { text: testo, mentions: tutti })
    }

    // foto, video, audio, sticker, documenti, contatti...: lo rimando con il tag nascosto
    const nodo = { ...base[tBase] }
    delete nodo.contextInfo
    if (CON_DIDASCALIA.includes(tBase)) {
      nodo.caption = base === mio ? scritto : (scritto || nodo.caption || '')
    }

    try {
      await sock.sendMessage(jid, {
        forward: { key, message: { [tBase]: nodo } },
        mentions: tutti,
      })
    } catch (e) {
      console.log('tag: errore invio ->', e.message)
      return ctx.errore('Non riesco a rimandare questo tipo di messaggio. Prova con testo, foto, video, audio o sticker.')
    }
  },
}
