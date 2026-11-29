const { intestazione, maiuscoletto, bersagli, numeroDi, durata, db, rpg, config, base, SIMBOLI, pick } = require('./_profilo')

module.exports = {
  ...base,
  nome: 'classifica',
  desc: 'I 10 guerrieri più forti',
  cmd: ['classifica', 'top'],
  run: async ({ nativo, prefisso }) => {
    const lista = rpg.classifica().slice(0, 10)
    const medaglie = ['🥇', '🥈', '🥉']
    const righe = lista.length
      ? lista.map(([n, u], i) => `${medaglie[i] || (i + 1) + '.'} ${u.nome || n} · liv. ${rpg.livello(u.xp)} · ${u.xp} xp`)
      : ['Nessuno ha ancora combattuto. Scrivi un comando per iniziare!']
    const testo = [intestazione('🏆', 'classifica', 'giochi'), '', ...righe, '', config.stile.firma].join('\n')
    await nativo(testo, [{ text: '👤 Il mio profilo', id: prefisso + 'profilo' }])
  },
}
