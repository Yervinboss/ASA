const { base, moderazione } = require('./_comune')

module.exports = {
  ...base,
  nome: 'retrocedi',
  desc: 'Toglie il ruolo di admin',
  uso: '@utente',
  admin: true,
  botAdmin: true,
  cmd: ['retrocedi', 'demote', 'r'],
  run: moderazione('demote', '⬇️ Non è più admin:'),
}
