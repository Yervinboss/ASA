const testi = {
  giochi: '⚔️ Giochi e RPG: in arrivo.',
  musica: '🎵 Musica: in arrivo.',
  strumenti: '🛠️ Strumenti: in arrivo.',
  gruppo: '👥 Gruppo: in arrivo.',
}

module.exports = {
  nome: 'categorie',
  cmd: Object.keys(testi),
  run: async ({ comando, reply }) => reply(testi[comando]),
}
