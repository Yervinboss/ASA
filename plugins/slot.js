const { intestazione, maiuscoletto, bersagli, numeroDi, durata, db, rpg, config, base, SIMBOLI, pick } = require('./_profilo')

module.exports = {
  ...base,
  nome: 'slot',
  desc: 'Gioca i tuoi soldi alla slot',
  uso: '[puntata]',
  cooldown: 4000,
  cmd: ['slot', 'scommessa'],
  run: async ({ m, chi, args, nativo, reply, prefisso }) => {
    const u = rpg.utente(chi, m.pushName)
    const puntata = Math.floor(Number(args[0])) || 10
    if (puntata < 10) return reply('La puntata minima è 10 🪙.')
    if (puntata > 5000) return reply('La puntata massima è 5000 🪙.')
    if (puntata > u.soldi) return reply(`Non hai abbastanza soldi (hai ${u.soldi} 🪙). Prova ${prefisso}daily.`)
    const r = [pick(), pick(), pick()]
    const uguali = new Set(r).size
    let vinto = -puntata
    let esito = '💀 Hai perso.'
    if (uguali === 1) {
      vinto = puntata * (r[0] === '👑' ? 11 : 5)
      esito = '🔥 *JACKPOT!*'
    } else if (uguali === 2) {
      vinto = Math.floor(puntata * 0.5)
      esito = '⚔️ Coppia! Vinci un po\'.'
    }
    u.soldi += vinto
    db.salva()
    const testo = [
      intestazione('🎰', 'slot', 'giochi'),
      '',
      `┃ ${r.join(' ┃ ')} ┃`,
      '',
      esito,
      `✧ *Esito* : ${vinto >= 0 ? '+' : ''}${vinto} 🪙`,
      `✧ *Saldo* : ${u.soldi} 🪙`,
    ].join('\n')
    await nativo(testo, [{ text: '🎰 Rigioca', id: `${prefisso}slot ${puntata}` }, { text: '👤 Profilo', id: prefisso + 'profilo' }])
  },
}
