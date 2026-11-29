const { CHIAVI, imposta } = require('./_comune')

module.exports = [
  ...Object.keys(CHIAVI).map(imposta),
]
