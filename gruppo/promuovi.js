const { base, moderazione } = require('./_comune')

module.exports = {
  ...base,
  nome: 'promuovi',
  desc: 'Rende admin un membro',
  uso: '@utente',
  admin: true,
  botAdmin: true,
  cmd: ['promuovi', 'promote', 'p'],
  run: moderazione('promote', '⬆️ Ora è admin:'),
}
