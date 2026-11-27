module.exports = {
  nome: 'reload',
  nascosto: true,
  owner: true,
  desc: 'Ricarica i plugin senza riavviare',
  cmd: ['reload', 'ricarica'],
  run: async ({ ricarica, plugins, reply }) => {
    ricarica()
    await reply(`✅ Plugin ricaricati: ${new Set(plugins.values()).size} comandi attivi.`)
  },
}
