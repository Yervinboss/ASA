const { riquadro, frase, numeroDi, durata, rpg, db, D, config, HP, DURATA, PAUSA_GRUPPO, PAUSA_CATTURA, cacce, ultime, tira, barra, base, testo, aggiorna, chiudi } = require('./_comune')

module.exports = {
  ...base,
  nome: 'caccia',
  desc: 'Un diavolo selvaggio compare: combattetelo tutti insieme',
  cmd: ['caccia', 'boss'],
  cooldown: 5000,
  run: async ({ jid, sock, reply }) => {
    const att = cacce.get(jid)
    if (att) return reply(testo(att))
    const resta = PAUSA_GRUPPO - (Date.now() - (ultime.get(jid) || 0))
    if (resta > 0) return reply(riquadro('🕯️', 'silenzio', [`Il prossimo diavolo sentirà il richiamo tra ${durata(resta)}.`], 'giochi'))

    const d = D.estrai()
    const r = D.RARITA[d.rar]
    const c = {
      sock, jid, d, r, hpMax: HP[d.rar], hp: HP[d.rar], fine: Date.now() + DURATA,
      colpi: new Map(), furia: false, ultimo: null, chiusa: false, msg: null, ultimoEdit: 0, editTimer: null,
    }
    cacce.set(jid, c)
    c.timer = setTimeout(() => chiudi(c, false), DURATA)
    c.timer.unref?.()
    c.msg = await reply(`${r.icona} ${r.frase}\n\n${testo(c)}`)
  },
}
