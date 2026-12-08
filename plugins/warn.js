const config = require('../config')
const { numeroDi, coincide, contextInfo } = require('../lib')
const { titolo, riga, gotico, sorteggia, canonico, espelli, MAX_AVVISI, FRASI_ESPULSIONE, FRASI_AVVISO } = require('./_comune')

// chi è il bersaglio: il messaggio a cui rispondi, oppure il primo membro taggato
const destinatario = (ctx) => ctx.citato?.partecipante || contextInfo(ctx.m).mentionedJid?.[0] || null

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
        titolo('warn'), '',
        '† rispondi a un messaggio oppure tagga il membro',
        `† esempio: ${prefisso}warn @utente spam`,
      ].join('\n'))
    }

    const gr = await ctx.infoGruppo().catch(() => null)
    if (!gr) return ctx.errore('Non riesco a leggere i dati del gruppo, riprova tra poco.')

    const n = numeroDi(chi)
    const bot = [sock.user?.id, sock.user?.lid].filter(Boolean).map(numeroDi)
    const owners = [].concat(config.owner || []).map(numeroDi).filter(Boolean)
    if (bot.includes(n)) return ctx.errore('Non posso avvisare me stesso.')
    if (owners.includes(n)) return ctx.errore('Non puoi avvisare un proprietario del bot.')
    if (gr.admins.some(p => coincide(p, n))) return ctx.errore('Non puoi avvisare un admin.')

    const motivo = args.filter(a => !a.startsWith('@')).join(' ').trim() || 'nessun motivo'
    const tag = '@' + n
    const chiave = await canonico(ctx, chi)

    imp.avvisi = imp.avvisi || {}
    imp.avvisi[chiave] = (imp.avvisi[chiave] || 0) + 1
    const quanti = imp.avvisi[chiave]

    if (quanti >= MAX_AVVISI) {
      if (!gr.botAdmin) {
        ctx.salva()
        return ctx.errore(`${tag} ha raggiunto ${MAX_AVVISI} avvisi, ma non sono admin e non posso espellerlo.`, { mentions: [chi] })
      }
      delete imp.avvisi[chiave]
      ctx.salva()
      const ok = await espelli(sock, jid, chi)
      const righe = ok
        ? [titolo('espulso'), '', tag, riga('motivo', motivo), riga('nota', 'avvisi esauriti'), '', `† ${sorteggia(FRASI_ESPULSIONE)}`]
        : [titolo('non espulso'), '', tag, riga('motivo', motivo), riga('nota', 'avvisi esauriti ma non riesco a espellerlo')]
      return sock.sendMessage(jid, { text: righe.join('\n'), mentions: [chi] })
    }

    ctx.salva()
    await sock.sendMessage(jid, {
      text: [`༺ ${gotico('avviso')} ${quanti}/${MAX_AVVISI} ༻`, '', tag, riga('motivo', motivo), riga('restano', String(MAX_AVVISI - quanti)), '', `† ${sorteggia(FRASI_AVVISO)}`].join('\n'),
      mentions: [chi],
    })
  },
}
