const { intestazione, maiuscoletto, bersagli, numeroDi, durata, db, rpg, config, base, SIMBOLI, pick } = require('./_profilo')

module.exports = {
  ...base,
  nome: 'daily',
  desc: 'Premio giornaliero (più giorni di fila = più soldi)',
  cmd: ['daily', 'giornaliero'],
  run: async ({ m, chi, nativo, reply, prefisso }) => {
    const u = rpg.utente(chi, m.pushName)
    const ora = Date.now()
    const ATTESA = 22 * 3600 * 1000
    if (ora - u.daily < ATTESA) {
      return reply(`🕯️ Hai già ritirato il premio. Torna tra *${durata(ATTESA - (ora - u.daily))}*.`)
    }
    u.serie = ora - u.daily < 48 * 3600 * 1000 ? u.serie + 1 : 1
    const premio = 100 + Math.min(u.serie, 10) * 20
    u.soldi += premio
    u.xp += 15
    u.daily = ora
    db.salva()
    const testo = [
      intestazione('🎁', 'premio giornaliero', 'giochi'),
      '',
      `✧ *Premio* : +${premio} 🪙  +15 xp`,
      `✧ *Giorni di fila* : ${u.serie} 🔥`,
      `✧ *Saldo* : ${u.soldi} 🪙`,
      '',
      `_${maiuscoletto('torna domani per un premio più grande')}_`,
      config.stile.firma,
    ].join('\n')
    await nativo(testo, [{ text: '🎰 Gioca alla slot', id: prefisso + 'slot 50' }, { text: '👤 Profilo', id: prefisso + 'profilo' }])
  },
}
