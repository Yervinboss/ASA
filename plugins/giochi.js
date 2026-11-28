const { bersagli, menzione, numeroDi } = require('../lib')
const rpg = require('../rpg')

const tira = (n) => 1 + Math.floor(Math.random() * n)
const base = { categoria: 'giochi' }

module.exports = [
  {
    ...base,
    nome: 'dado',
    desc: 'Tira un dado (di base d20)',
    uso: '[facce]',
    cmd: ['dado', 'd20'],
    run: async ({ args, nativo, prefisso }) => {
      const facce = Math.min(1000, Math.max(2, parseInt(args[0], 10) || 20))
      const r = tira(facce)
      const esito = facce === 20 ? (r === 20 ? '\n🔥 *Colpo critico!*' : r === 1 ? '\n💀 *Fallimento critico...*' : '') : ''
      await nativo(`🎲 *d${facce}* → *${r}*${esito}`, [{ text: '🎲 Rilancia', id: `${prefisso}dado ${facce}` }])
    },
  },
  {
    ...base,
    nome: 'moneta',
    desc: 'Testa o croce',
    cmd: ['moneta', 'coin'],
    run: async ({ nativo, prefisso }) => {
      await nativo(`🪙 È uscito: *${tira(2) === 1 ? 'TESTA' : 'CROCE'}*`, [{ text: '🪙 Rilancia', id: prefisso + 'moneta' }])
    },
  },
  {
    ...base,
    nome: 'scelta',
    desc: 'Sceglie al posto tuo',
    uso: 'a | b | c',
    cmd: ['scelta', 'scegli'],
    run: async ({ testo, reply, prefisso }) => {
      const opzioni = testo.split('|').map(x => x.trim()).filter(Boolean)
      if (opzioni.length < 2) return reply(`Uso: ${prefisso}scelta pizza | sushi | kebab`)
      await reply(`🔮 Il destino ha scelto: *${opzioni[tira(opzioni.length) - 1]}*`)
    },
  },
  {
    ...base,
    nome: 'duello',
    desc: 'Sfida un altro utente',
    uso: '@utente',
    cmd: ['duello', 'sfida'],
    run: async ({ m, chi, args, invia, reply, prefisso }) => {
      const [avversario] = bersagli(m, args)
      if (!avversario) return reply(`Uso: ${prefisso}duello @utente (oppure rispondi a un suo messaggio)`)
      if (numeroDi(avversario) === numeroDi(chi)) return reply('Non puoi sfidare te stesso. ⚔️')
      const a = { id: chi, hp: 100 }
      const b = { id: avversario, hp: 100 }
      const log = []
      for (let t = 1; t <= 6; t++) {
        const [att, dif] = t % 2 ? [a, b] : [b, a]
        const critico = tira(10) === 1
        const danno = tira(30) * (critico ? 2 : 1)
        dif.hp = Math.max(0, dif.hp - danno)
        log.push(`${t}. ${menzione(att.id)} colpisce ${menzione(dif.id)}: -${danno}${critico ? ' 💥' : ''}`)
        if (dif.hp === 0) break
      }
      const esito = a.hp === b.hp ? '🤝 Pareggio, nessun vincitore.' : `🏆 Vince ${menzione(a.hp > b.hp ? a.id : b.id)}!`
      if (a.hp !== b.hp) rpg.vittoria(a.hp > b.hp ? a.id : b.id)
      await invia({
        text: ['⚔️ *DUELLO*', '', ...log, '', `❤️ ${menzione(a.id)}: ${a.hp} HP`, `❤️ ${menzione(b.id)}: ${b.hp} HP`, '', esito + (a.hp !== b.hp ? ' (+50 🪙)' : '')].join('\n'),
        mentions: [a.id, b.id],
      })
    },
  },
]
