module.exports = {
  nome: 'miaid',
  nascosto: true,
  cmd: ['miaid'],
  run: async ({ m, reply }) => {
    const k = m.key
    await reply([
      'ID: ' + (k.participant || k.remoteJid),
      ...(k.participantAlt || k.remoteJidAlt ? ['ID alternativo: ' + (k.participantAlt || k.remoteJidAlt)] : []),
      'Chat: ' + k.remoteJid,
    ].join('\n'))
  },
}
