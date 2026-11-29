const { bersagli, menzione, numeroDi } = require('../../lib')
const { box } = require('../../stile')
const rpg = require('../../rpg')
const { attivoDi } = require('../../diavoli')

const tira = (n) => 1 + Math.floor(Math.random() * n)
const base = { categoria: 'giochi' }

module.exports = { bersagli, menzione, numeroDi, box, attivoDi, rpg, tira, base }
