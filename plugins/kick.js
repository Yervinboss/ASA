const { db, config, sangue, numeroDi, menzione, bersagli, gruppiCache, coincide, base, idDi, moderazione } = require('./_gruppo')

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
