module.exports = {
  nome: 'canaleid',
  categoria: 'canale',
  nascosto: true,
  owner: true,
  desc: "Trova l'ID di un canale dal link",
  uso: '<link>',
  cmd: ['canaleid'],
  run: async ({ sock, args, reply, prefisso }) => {
    const codice = (args[0] || '').split('?')[0].split('/').filter(Boolean).pop()
    if (!codice) return reply(`Uso: ${prefisso}canaleid <link del canale>`)
    const meta = await sock.newsletterMetadata('invite', codice)
    await reply('ID: ' + meta.id)
  },
}
