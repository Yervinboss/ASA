const { CHIAVI, imposta } = require('./_protezioni')

module.exports = [
  ...Object.keys(CHIAVI).map(imposta),
]
