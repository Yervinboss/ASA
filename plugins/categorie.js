const config = require('../config')
const ui = require('../ui')

// .giochi .musica .strumenti .gruppo ... aprono la pagina della categoria
module.exports = {
  nome: 'categorie',
  cmd: config.categorie.map(c => c.id).filter(id => id !== 'canale'),
  run: async (ctx) => ui.inviaCategoria(ctx, ui.trovaCategoria(ctx.comando)),
}
