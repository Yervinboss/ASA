const db = require('../../db')
const rpg = require('../../rpg')
const { intestazione, maiuscoletto } = require('../../stile')
const { bersagli, numeroDi, durata } = require('../../lib')
const config = require('../../config')

const base = { categoria: 'giochi' }
const SIMBOLI = ['🩸', '⚔️', '🪚', '💀', '🔥', '👑']
const pick = () => SIMBOLI[Math.floor(Math.random() * SIMBOLI.length)]

module.exports = { intestazione, maiuscoletto, bersagli, numeroDi, durata, db, rpg, config, base, SIMBOLI, pick }
