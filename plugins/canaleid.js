module.exports = {
  nome: 'canaleid',
  cmd: ['canaleid'],
  run: async ({ sock, args, reply }) => {
    const codice = (args[0] || '').split('?')[0].split('/').pop()
    if (!codice) return reply('Uso: .canaleid <link del canale>')
    const meta = await sock.newsletterMetadata('invite', codice)
    await reply('ID: ' + meta.id)
  },
}
