const { base } = require('./_comune')

module.exports = {
  ...base,
  nome: 'apri',
  desc: 'Tutti possono scrivere',
  admin: true,
  botAdmin: true,
  cmd: ['apri', 'open'],
  run: async (ctx) => {
    await ctx.sock.groupSettingUpdate(ctx.jid, 'not_announcement')
    await ctx.reply('🔓 Gruppo aperto: possono scrivere tutti.')
  },
}
