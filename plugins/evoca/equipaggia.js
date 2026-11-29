const { box, avviso, pausa, db, rpg, D, COSTO, base, barra, elenco, carta } = require('./_comune')

module.exports = {
  ...base,
  nome: 'equipaggia',
  desc: 'Scegli il diavolo che combatte per te',
  uso: '<numero>',
  cmd: ['equipaggia', 'equip'],
  run: async ({ chi, m, args, reply, prefisso }) => {
    const u = rpg.utente(chi, m.pushName)
    const lista = elenco(u)
    if (!lista.length) return reply(avviso(`Non hai ancora diavoli. Usa ${prefisso}evoca.`, '🩸', 'equipaggia'))
    const n = parseInt(args[0], 10)
    if (!n || n < 1 || n > lista.length) return reply(`Uso: ${prefisso}equipaggia <numero>\n(i numeri sono in ${prefisso}diavoli)`)
    const [d, copie] = lista[n - 1]
    u.attivo = d.id
    db.salva()
    await reply(box('⭐', 'equipaggiato', [`${D.RARITA[d.rar].icona} *${d.nome}*`, `✧ *Attacco nei duelli* : +${D.attacco(d, copie)}`], 'giochi'))
  },
}
