const { base, moderazione } = require('./_comune')

module.exports = {
  ...base,
  nome: 'kick',
  desc: 'Rimuove un membro',
  uso: '@utente',
  admin: true,
  botAdmin: true,
  cmd: ['kick', 'rimuovi'],
  run: moderazione('remove', '👢 Rimosso:'),
}
