const { box, avviso, pausa, db, rpg, D, COSTO, base, barra, elenco, carta } = require('./_comune')

module.exports = {
  ...base,
  nome: 'diavoli',
  desc: 'La tua collezione di diavoli',
  cmd: ['diavoli', 'collezione'],
  run: async ({ chi, m, nativo, prefisso }) => {
    const u = rpg.utente(chi, m.pushName)
    const lista = elenco(u)
    if (!lista.length) {
      return nativo(box('📜', 'i tuoi diavoli', ['Non hai ancora nessun diavolo.', `Firma un contratto con ${prefisso}evoca (${COSTO} 🪙).`], 'giochi'), [
        { text: '🩸 Evoca', id: prefisso + 'evoca' },
      ])
    }
    const righe = lista.map(([d, copie], i) => `${i + 1}. ${D.RARITA[d.rar].icona} ${d.nome} ×${copie} · +${D.attacco(d, copie)}${u.attivo === d.id ? ' ⭐' : ''}`)
    righe.push('', `✧ *Collezione* : ${lista.length}/${D.DIAVOLI.length}`, `_${prefisso}equipaggia <numero> per usarlo nei duelli_`)
    await nativo(box('📜', 'i tuoi diavoli', righe, 'giochi'), [{ text: '🩸 Evoca ancora', id: prefisso + 'evoca' }])
  },
}
