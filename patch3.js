const fs = require('fs')
function patch(file, coppie) {
  let t = fs.readFileSync(file, 'utf8')
  for (const [a, b] of coppie) {
    if (!t.includes(a)) throw new Error(file + ' - non trovato: ' + a.slice(0, 60))
    t = t.replace(a, b)
  }
  fs.writeFileSync(file, t)
}

patch('handler.js', [
  ["    await plugin.run(ctx)\n    if (config.bot.reazioni) ctx.reagisci('✅')",
   "    await plugin.run(ctx)\n    if (config.bot.reazioni) ctx.reagisci('✅')\n    if (!plugin.nascosto) require('./rpg').guadagna(ctx).catch(() => {})"],
])

patch('plugins/giochi.js', [
  ["const { bersagli, menzione, numeroDi } = require('../lib')", "const { bersagli, menzione, numeroDi } = require('../lib')\nconst rpg = require('../rpg')"],
  ["      await invia({\n        text: ['⚔️ *DUELLO*'", "      if (a.hp !== b.hp) rpg.vittoria(a.hp > b.hp ? a.id : b.id)\n      await invia({\n        text: ['⚔️ *DUELLO*'"],
  ["'', esito].join", "'', esito + (a.hp !== b.hp ? ' (+50 🪙)' : '')].join"],
])
console.log('patch3 ok')
