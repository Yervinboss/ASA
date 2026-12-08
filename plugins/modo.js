const ui = require('../ui')
const { numeroDi } = require('../lib')

module.exports = {
  nome: 'modo',
  categoria: 'strumenti',
  desc: 'Scegli come vedere menu e bottoni (vale solo per te)',
  uso: 'nativeflow|lista|bottoni|carousel|testo|auto',
  cmd: ['modo'],

  run: async (ctx) => {
    const a = (ctx.args[0] || '').toLowerCase()
    const io = numeroDi(ctx.chi)
    ctx.stato.modi = ctx.stato.modi || {}

    if (a === 'auto') {
      delete ctx.stato.modi[io]
      ctx.salva()
      return ctx.ok('Formato automatico: scelgo io in base al tuo dispositivo.')
    }
    if (!ui.MODI.includes(a)) {
      const attuale = ctx.stato.modi[io] || 'auto'
      return ctx.reply([
        `Il tuo formato adesso: *${attuale}*`,
        `Scegli: ${ui.MODI.join(', ')}, auto`,
        `Esempio: ${ctx.prefisso}modo testo`,
      ].join('\n'))
    }
    ctx.stato.modi[io] = a
    ctx.salva()
    await ctx.ok(`Formato impostato: ${a}`)
    await ctx.esegui('menu')
  },
}
