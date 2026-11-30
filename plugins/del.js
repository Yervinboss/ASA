const { numeroDi } = require('../lib')

module.exports = {
  nome: 'del',
  categoria: 'gruppo',
  desc: 'Elimina il messaggio a cui rispondi e anche il comando',
  uso: '.del (rispondendo a un messaggio)',
  gruppo: true,
  admin: true,
  botAdmin: true,
  cooldown: 1500,
  cmd: ['del', 'elimina', 'cancella'],

  run: async (ctx) => {
    const { sock, m, jid, citato } = ctx
    if (!citato || !citato.id) return ctx.errore(`Rispondi al messaggio da eliminare con ${ctx.prefisso}del`)

    // se il messaggio citato l'ha scritto il bot stesso, la chiave va segnata come "mia"
    const bot = [sock.user?.id, sock.user?.lid].filter(Boolean).map(numeroDi)
    const eMio = bot.includes(numeroDi(citato.partecipante || ''))
    const chiave = { remoteJid: jid, id: citato.id, fromMe: eMio, participant: citato.partecipante }

    try {
      await ctx.elimina(chiave)
    } catch (e) {
      console.log('del: messaggio non eliminato ->', e.message)
      return ctx.errore('Non sono riuscito a eliminare quel messaggio.')
    }
    await ctx.elimina(m.key).catch((e) => console.log('del: comando non eliminato ->', e.message))
  },
}
