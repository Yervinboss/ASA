const { numeroDi } = require('../lib')

const MAX_AVVISI = 3

// ───────── stile gotico grassetto ─────────
function gotico(t) {
  return [...String(t)].map(c => {
    if (c >= 'a' && c <= 'z') return String.fromCodePoint(0x1D586 + c.charCodeAt(0) - 97)
    if (c >= 'A' && c <= 'Z') return String.fromCodePoint(0x1D56C + c.charCodeAt(0) - 65)
    return c
  }).join('')
}
const titolo = (t) => `༺ ${gotico(t)} ༻`
const riga = (k, v) => `† ${gotico(k)} » ${v}`

// chi è il bersaglio: il messaggio a cui rispondi, oppure il primo membro taggato
function destinatario(ctx) {
  const citato = ctx.citato?.partecipante
  if (citato) return citato
  const x = ctx.m.message || {}
  const i = x.ephemeralMessage?.message || x
  return i.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || null
}

module.exports = {
  nome: 'unwarn',
  categoria: 'gruppo',
  desc: 'Toglie un avviso a un membro (rispondi o tagga), "tutti" li azzera',
  uso: '@utente [tutti]',
  admin: true,
  cmd: ['unwarn', 'togliavviso'],

  run: async (ctx) => {
    const { sock, jid, impostazioni: imp, prefisso, args } = ctx
    const chi = destinatario(ctx)
    if (!chi) {
      return ctx.reply([
        titolo('unwarn'),
        '',
        '† rispondi a un messaggio oppure tagga il membro',
        `† esempio: ${prefisso}unwarn @utente`,
        `† per azzerarli: ${prefisso}unwarn @utente tutti`,
      ].join('\n'))
    }

    const n = numeroDi(chi)
    const tag = '@' + n
    const attuali = (imp.avvisi && imp.avvisi[n]) || 0
    if (!attuali) {
      return sock.sendMessage(jid, {
        text: [titolo('unwarn'), '', tag, riga('avvisi', 'nessuno, e gia pulito')].join('\n'),
        mentions: [chi],
      }, { quoted: ctx.m })
    }

    const tutti = args.some(a => a.toLowerCase() === 'tutti')
    const restano = tutti ? 0 : attuali - 1
    if (restano > 0) imp.avvisi[n] = restano
    else delete imp.avvisi[n]
    ctx.salva()

    await sock.sendMessage(jid, {
      text: [titolo('unwarn'), '', tag, riga('avvisi', `${restano}/${MAX_AVVISI}`), '', `† ${tutti ? 'ripulito del tutto' : 'un avviso in meno'}`].join('\n'),
      mentions: [chi],
    }, { quoted: ctx.m })
  },
}
