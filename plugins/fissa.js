const num = (j) => String(j || '').split('@')[0].split(':')[0]

async function esegui(ctx, fissa) {
  const { sock, m, jid } = ctx
  if (!jid.endsWith('@g.us')) return ctx.reply('Funziona solo nei gruppi.')

  const info = m.message?.extendedTextMessage?.contextInfo
  if (!info?.stanzaId) return ctx.reply('Rispondi al messaggio da fissare.')

  try {
    if (!m.key.fromMe) {
      const { participants } = await sock.groupMetadata(jid)
      const chi = [m.key.participant, m.key.participantAlt].filter(Boolean).map(num)
      const p = participants.find(x => [x.id, x.lid, x.phoneNumber].filter(Boolean).some(j => chi.includes(num(j))))
      if (!p?.admin) return ctx.reply('Solo gli admin possono usarlo.')
    }

    const miei = [sock.user.id, sock.user.lid].filter(Boolean).map(num)
    const key = {
      remoteJid: jid,
      id: info.stanzaId,
      participant: info.participant,
      fromMe: miei.includes(num(info.participant)),
    }
    const durata = { '24h': 86400, '7g': 604800, '30g': 2592000 }[ctx.args[0]] || 604800

    await sock.sendMessage(jid, fissa
      ? { pin: key, type: 1, time: durata, senzaCanale: true }
      : { pin: key, type: 2, senzaCanale: true })
    ctx.reagisci(fissa ? '📌' : '✅')
  } catch (e) {
    console.log('fissa ->', e.message)
    await ctx.reply('Non ci sono riuscito. Controlla che il bot sia admin.')
  }
}

module.exports = [
  { nome: 'fissa', categoria: 'gruppo', desc: 'Fissa un messaggio', uso: '[24h|7g|30g]', cmd: ['fissa'], run: (ctx) => esegui(ctx, true) },
  { nome: 'sfissa', categoria: 'gruppo', desc: 'Toglie un messaggio fissato', cmd: ['sfissa'], run: (ctx) => esegui(ctx, false) },
]
