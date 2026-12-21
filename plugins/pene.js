let firma = ''
try { firma = require('../config').stile.firma || '' } catch {}

// ───────── stile gotico grassetto ─────────
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const testata = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`
const pulito = (t) => String(t || '').replace(/[*_~`]/g, '').trim()

function estraiTarget(ctx, m) {
  const menzionati =
    m?.mentionedJid ||
    m?.message?.extendedTextMessage?.contextInfo?.mentionedJid ||
    []

  const citato =
    m?.quoted?.sender ||
    m?.message?.extendedTextMessage?.contextInfo?.participant ||
    null

  const mittente =
    m?.sender ||
    m?.participant ||
    m?.key?.participant ||
    ctx?.sender ||
    (m?.key?.fromMe ? ctx?.sock?.user?.id : null) ||
    m?.key?.remoteJid ||
    null

  return menzionati[0] || citato || mittente
}

module.exports = [
  {
    nome: 'pene',
    categoria: 'fun',
    desc: 'Calcola i centimetri stimati di un utente',
    uso: '[@tag o rispondi]',
    cmd: ['pene'],
    argomenti: 0,
    cooldown: 2000,
    timeout: 30000,
    run: async (ctx) => {
      const { sock, m, jid } = ctx
      ctx.reagisci('📏')

      const target = estraiTarget(ctx, m)
      if (!target) {
        return ctx.reply('Non sono riuscito a rilevare l’utente.')
      }

      const targetStr = String(target)
      const number = pulito(targetStr.split('@')[0].split(':')[0])
      const cm = Math.floor(Math.random() * 101)

      const testo = [
        testata('misurazione'), '',
        riga('utente', `@${number}`),
        riga('lunghezza', `*${cm} cm*`),
        ...(firma ? ['', `> ${firma}`] : []),
      ].join('\n')

      await sock.sendMessage(
        jid,
        { senzaCanale: true, text: testo, mentions: [targetStr] },
        { quoted: m }
      )
    },
  },
]
