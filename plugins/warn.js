const { numeroDi, coincide } = require('../lib')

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
const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]

const FRASI_ESPULSIONE = [
  'chi ignora la regola lascia il tempio',
  'la porta e aperta solo in uscita',
  'nessun perdono per chi non ascolta',
]
const FRASI_AVVISO = [
  'ti ho visto, non ripeterlo',
  'il prossimo passo e l ultimo',
  'ricorda cosa e permesso',
]

// chi è il bersaglio: il messaggio a cui rispondi, oppure il primo membro taggato
function destinatario(ctx) {
  const citato = ctx.citato?.partecipante
  if (citato) return citato
  const x = ctx.m.message || {}
  const i = x.ephemeralMessage?.message || x
  return i.extendedTextMessage?.contextInfo?.mentionedJid?.[0] || null
}

module.exports = {
  nome: 'warn',
  categoria: 'gruppo',
  desc: 'Avvisa un membro (rispondi o tagga), al 3° avviso viene espulso',
  uso: '@utente [motivo]',
  admin: true,
  cmd: ['warn', 'avvisa'],

  run: async (ctx) => {
    const { sock, jid, impostazioni: imp, prefisso, args } = ctx
    const chi = destinatario(ctx)
    if (!chi) {
      return ctx.reply([
        titolo('warn'),
        '',
        '† rispondi a un messaggio oppure tagga il membro',
        `† esempio: ${prefisso}warn @utente spam`,
      ].join('\n'))
    }

    const gr = await ctx.infoGruppo().catch(() => null)
    if (!gr) return ctx.errore('Non riesco a leggere i dati del gruppo, riprova tra poco.')

    const n = numeroDi(chi)
    if (gr.admins.some(p => coincide(p, n))) return ctx.errore('Non puoi avvisare un admin.')

    const motivo = args.filter(a => !a.startsWith('@')).join(' ').trim() || 'nessun motivo'
    const tag = '@' + n

    imp.avvisi = imp.avvisi || {}
    imp.avvisi[n] = (imp.avvisi[n] || 0) + 1
    const quanti = imp.avvisi[n]

    if (quanti >= MAX_AVVISI) {
      if (!gr.botAdmin) {
        ctx.salva()
        return ctx.errore(`${tag} ha raggiunto ${MAX_AVVISI} avvisi, ma non sono admin e non posso espellerlo.`, { mentions: [chi] })
      }
      delete imp.avvisi[n]
      ctx.salva()
      await sock.sendMessage(jid, {
        text: [titolo('espulso'), '', tag, riga('motivo', motivo), riga('nota', 'avvisi esauriti'), '', `† ${sorteggia(FRASI_ESPULSIONE)}`].join('\n'),
        mentions: [chi],
      })
      return sock.groupParticipantsUpdate(jid, [chi], 'remove').catch(() => {})
    }

    ctx.salva()
    await sock.sendMessage(jid, {
      text: [`༺ ${gotico('avviso')} ${quanti}/${MAX_AVVISI} ༻`, '', tag, riga('motivo', motivo), riga('restano', String(MAX_AVVISI - quanti)), '', `† ${sorteggia(FRASI_AVVISO)}`].join('\n'),
      mentions: [chi],
    })
  },
}
