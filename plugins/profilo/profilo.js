const { intestazione, maiuscoletto, bersagli, numeroDi, durata, db, rpg, config, base, SIMBOLI, pick } = require('./_comune')

module.exports = {
  ...base,
  nome: 'profilo',
  desc: 'Livello, soldi e statistiche',
  uso: '[@utente]',
  cmd: ['profilo', 'me', 'stats'],
  run: async ({ sock, invia, m, chi, args, nativo, prefisso }) => {
    const [altro] = bersagli(m, args)
    const target = altro || chi
    const u = rpg.utente(target, altro ? undefined : m.pushName)
    const p = rpg.progresso(u.xp)
    const pos = rpg.classifica().findIndex(([n]) => n === numeroDi(target)) + 1
    const testo = [
      intestazione('👤', 'profilo', 'giochi'),
      '',
      `✧ *Nome* : ${u.nome || numeroDi(target)}`,
      `✧ *Livello* : ${p.livello}`,
      `${rpg.barra(p.perc)} ${p.attuale}/${p.serve} xp`,
      `✧ *Soldi* : ${u.soldi} 🪙`,
      `✧ *Vittorie* : ${u.vittorie}`,
      `✧ *Classifica* : #${pos}`,
      '',
      config.stile.firma,
    ].join('\n')
    const carta = await require('../../carte').profilo(sock, target, u, p, pos).catch(e => { console.log('Carta non creata ->', e.message); return null })
    if (carta) return invia({ image: carta, caption: `👤 ${u.nome || numeroDi(target)} · liv. ${p.livello} · ${u.soldi} 🪙` })
    await nativo(testo, [
      { text: '🎁 Daily', id: prefisso + 'daily' },
      { text: '🏆 Classifica', id: prefisso + 'classifica' },
    ])
  },
}
