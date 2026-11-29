const { riquadro, frase, numeroDi, durata, rpg, db, D, config, HP, DURATA, PAUSA_GRUPPO, PAUSA_CATTURA, cacce, ultime, tira, barra, base, testo, aggiorna, chiudi } = require('./_caccia')

module.exports = {
  ...base,
  nome: 'colpisci',
  desc: 'Attacca il diavolo della caccia',
  cmd: ['colpisci', 'attacca', 'hit'],
  cooldown: 6000,
  run: async ({ jid, chi, m, reply, reagisci, prefisso }) => {
    const c = cacce.get(jid)
    if (!c || c.chiusa) return reply(`Nessun diavolo da cacciare. Richiamane uno con ${prefisso}caccia`)
    const u = rpg.utente(chi, m.pushName)
    const dev = D.attivoDi(u)
    const critico = tira(1, 100) <= (c.furia ? 25 : 12)
    const danno = Math.min(c.hp, (tira(18, 38) + (dev ? dev.atk : 0)) * (critico ? 2 : 1))
    c.hp -= danno

    const num = numeroDi(chi)
    const x = c.colpi.get(num) || { jid: chi, nome: u.nome || m.pushName || 'Guerriero', danno: 0 }
    x.danno += danno
    c.colpi.set(num, x)
    c.ultimo = x
    reagisci(critico ? '💥' : '⚔️')

    if (c.hp <= 0) return chiudi(c, true)
    if (!c.furia && c.hp <= c.hpMax / 2) {
      c.furia = true
      await c.sock.sendMessage(jid, { text: `🔥 *${c.d.nome}* si infuria!\n_${c.d.mossa}_\nI colpi critici sono molto più frequenti!` }).catch(() => {})
    }
    aggiorna(c)
  },
}
