const ui = require('../ui')

module.exports = {
  nome: 'menu',
  categoria: 'strumenti',
  desc: 'Mostra il menu',
  uso: '[categoria]',
  cmd: ['menu', 'help', 'aiuto'],
  run: async (ctx) => {
    require('../categorie').sincronizza(ctx.plugins)
    const arg = (ctx.args[0] || '').toLowerCase()
    if (!arg) return ui.inviaMenu(ctx)
    if (arg === 'tutti' || arg === 'all') return ui.inviaTutti(ctx)
    if (ui.MODI.includes(arg)) return ui.inviaMenu(ctx, arg)
    const cat = ui.trovaCategoria(arg)
    if (!cat) return ctx.reply(`Categoria non trovata. Scrivi ${ctx.prefisso}menu per vederle.`)
    return ui.inviaCategoria(ctx, cat)
  },
}
