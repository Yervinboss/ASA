const { contextInfo } = require('../lib')
const { numeroDi } = require('../lib')
const { titolo, riga, canonico, MAX_AVVISI } = require('./_comune')

// chi è il bersaglio: il messaggio a cui rispondi, oppure il primo membro taggato
const destinatario = (ctx) => ctx.citato?.partecipante || contextInfo(ctx.m).mentionedJid?.[0] || null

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
        titolo('unwarn'), '',
        '† rispondi a un messaggio oppure tagga il membro',
        `† esempio: ${prefisso}unwarn @utente`,
        `† per azzerarli: ${prefisso}unwarn @utente tutti`,
      ].join('\n'))
    }

    const tag = '@' + numeroDi(chi)
    const chiave = await canonico(ctx, chi)
    const attuali = (imp.avvisi && (imp.avvisi[chiave] || imp.avvisi[numeroDi(chi)])) || 0
    if (!attuali) {
      return sock.sendMessage(jid, {
        text: [titolo('unwarn'), '', tag, riga('avvisi', 'nessuno, e gia pulito')].join('\n'),
        mentions: [chi],
      }, { quoted: ctx.m })
    }

    const tutti = args.some(a => a.toLowerCase() === 'tutti')
    const restano = tutti ? 0 : attuali - 1
    // gli avvisi vecchi potevano essere salvati col numero al posto del LID: tolgo da entrambe le voci
    for (const k of new Set([chiave, numeroDi(chi)])) {
      if (restano > 0) imp.avvisi[k] = restano
      else delete imp.avvisi[k]
    }
    ctx.salva()

    await sock.sendMessage(jid, {
      text: [titolo('unwarn'), '', tag, riga('avvisi', `${restano}/${MAX_AVVISI}`), '', `† ${tutti ? 'ripulito del tutto' : 'un avviso in meno'}`].join('\n'),
      mentions: [chi],
    }, { quoted: ctx.m })
  },
}
