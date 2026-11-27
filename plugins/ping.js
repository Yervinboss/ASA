module.exports = {
  nome: 'ping',
  cmd: ['ping'],
  run: async ({ reply, inizio }) => {
    const ms = Date.now() - inizio
    await reply(`Sono sveglia.\nRisposta in ${ms} ms.`)
  },
}
