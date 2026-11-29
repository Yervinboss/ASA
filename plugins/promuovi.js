const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_gruppo')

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
