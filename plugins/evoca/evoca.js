const { box, avviso, pausa, db, rpg, D, COSTO, base, barra, elenco, carta } = require('./_comune')

module.exports = {
  ...base,
  nome: 'evoca',
  desc: `Firma un contratto con un diavolo (${COSTO} monete)`,
  cmd: ['evoca', 'contratto'],
  cooldown: 12000,
  run: async ({ chi, m, jid, sock, reply, invia, modifica, nativo, prefisso }) => {
    const u = rpg.utente(chi, m.pushName)
    if (u.soldi < COSTO) {
      return reply(avviso([`Per firmare un contratto servono ${COSTO} 🪙.`, `Ne hai ${u.soldi}. Prova ${prefisso}daily.`], '🩸', 'contratto'))
    }
    u.soldi -= COSTO
    db.salva()

    const d = D.estrai()
    const r = D.RARITA[d.rar]
    const nome = u.nome || m.pushName || 'Guerriero'
    const frames = [
      `🩸 *CONTRATTO* 🩸\n${barra(1)}\nIl contratto prende forma...`,
      `🪚 *CONTRATTO* 🪚\n${barra(2)}\nLa motosega ruggisce nel buio...`,
      `🕯️ *CONTRATTO* 🕯️\n${barra(3)}\nQualcosa risponde dall'inferno...`,
      `💀 *CONTRATTO* 💀\n${barra(4)}\nIl sangue di ${nome} è la firma.`,
      `${r.icona.repeat(5)}\n${barra(5)}\n${r.frase}`,
    ]
    // un solo messaggio che si modifica in diretta
    const msg = await reply(frames[0])
    for (const f of frames.slice(1)) {
      await pausa(1300)
      await modifica(msg, f).catch(() => {})
    }
    await pausa(1500)

    const copie = rpg.aggiungiDiavolo(chi, d.id)
    const atk = D.attacco(d, copie)
    await modifica(msg, `${r.icona} *${d.nome.toUpperCase()}* ${r.icona}\n${copie === 1 ? '✨ Nuovo diavolo!' : `🔁 Copia n°${copie}: +2 attacco`}`).catch(() => {})

    const dettagli = [
      `✧ *Rarità* : ${r.nome}`,
      `✧ *Attacco* : +${atk}`,
      `✧ *Copie* : ${copie}`,
      `✧ *Mossa* : ${d.mossa}`,
      `✧ *Saldo* : ${u.soldi} 🪙`,
    ]
    const img = await carta(sock, chi, u, d, atk, copie)
    if (img) return invia({ image: img, caption: dettagli.join('\n') })
    await nativo(box('🩸', 'contratto firmato', dettagli, 'giochi'), [
      { text: '🩸 Evoca ancora', id: prefisso + 'evoca' },
      { text: '📜 I miei diavoli', id: prefisso + 'diavoli' },
    ])
  },
}
