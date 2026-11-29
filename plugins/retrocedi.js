const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_gruppo')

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
