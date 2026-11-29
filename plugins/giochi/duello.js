const { bersagli, menzione, numeroDi, box, attivoDi, rpg, tira, base } = require('./_comune')

module.exports = {
  ...base,
  nome: 'duello',
  desc: 'Sfida un altro utente (conta il diavolo equipaggiato)',
  uso: '@utente',
  cmd: ['duello', 'sfida'],
  run: async ({ m, chi, args, invia, reply, prefisso }) => {
    const [avversario] = bersagli(m, args)
    if (!avversario) return reply(`Uso: ${prefisso}duello @utente (oppure rispondi a un suo messaggio)`)
    if (numeroDi(avversario) === numeroDi(chi)) return reply('Non puoi sfidare te stesso. ⚔️')
    const a = { id: chi, hp: 100, dev: attivoDi(rpg.utente(chi)) }
    const b = { id: avversario, hp: 100, dev: attivoDi(rpg.utente(avversario)) }
    const log = []
    for (const x of [a, b]) {
      if (x.dev) log.push(`${x.dev.rar.icona} ${menzione(x.id)} evoca *${x.dev.diavolo.corto}* (+${x.dev.atk})`)
    }
    if (log.length) log.push('')
    for (let t = 1; t <= 6; t++) {
      const [att, dif] = t % 2 ? [a, b] : [b, a]
      const critico = tira(10) === 1
      const danno = (tira(30) + (att.dev ? att.dev.atk : 0)) * (critico ? 2 : 1)
      dif.hp = Math.max(0, dif.hp - danno)
      log.push(`${t}. ${menzione(att.id)} colpisce ${menzione(dif.id)}: -${danno}${critico ? ' 💥' : ''}`)
      if (dif.hp === 0) break
    }
    let esito = '🤝 Pareggio, nessun vincitore.'
    if (a.hp !== b.hp) {
      const vince = a.hp > b.hp ? a : b
      esito = `🏆 Vince ${menzione(vince.id)}!` + (rpg.vittoria(vince.id) ? ' (+50 🪙)' : " (premio esaurito: 5 all'ora)")
    }
    await invia({
      text: box('⚔️', 'duello', [...log, '', `❤️ ${menzione(a.id)}: ${a.hp} HP`, `❤️ ${menzione(b.id)}: ${b.hp} HP`, '', esito], 'giochi'),
      mentions: [a.id, b.id],
    })
  },
}
