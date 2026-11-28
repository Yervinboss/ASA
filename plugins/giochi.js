const { bersagli, menzione, numeroDi } = require('../lib')
const { box } = require('../stile')
const rpg = require('../rpg')
const { attivoDi } = require('../diavoli')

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
      const righe = [`✧ *Dado* : d${facce}`, `✧ *Risultato* : ${r}`]
      if (facce === 20 && r === 20) righe.push('', '🔥 *Colpo critico!*')
      if (facce === 20 && r === 1) righe.push('', '💀 *Fallimento critico...*')
      await nativo(box('🎲', 'dado', righe, 'giochi'), [{ text: '🎲 Rilancia', id: `${prefisso}dado ${facce}` }])
    },
  },
  {
    ...base,
    nome: 'moneta',
    desc: 'Testa o croce',
    cmd: ['moneta', 'coin'],
    run: async ({ nativo, prefisso }) => {
      await nativo(box('🪙', 'moneta', [`✧ *È uscito* : ${tira(2) === 1 ? 'TESTA' : 'CROCE'}`], 'giochi'), [{ text: '🪙 Rilancia', id: prefisso + 'moneta' }])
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
      await reply(box('🔮', 'scelta', [`✧ *Il destino ha scelto* : ${opzioni[tira(opzioni.length) - 1]}`], 'giochi'))
    },
  },
  {
    ...base,
    nome: 'duello',
    desc: 'Sfida un altro utente (conta il diavolo equipaggiato)',
    uso: '@utente',
    cmd: ['duello', 'sfida'],
    run: async ({ m, chi, args, invia, reply, prefisso }) => {
      const [avversario] = bersagli(m, args)
      if (!avversario) return reply(`Uso: ${prefisso}duello @utente (oppure rispondi a un suo messaggio)`)
      if (numeroDi(avversario) === numeroDi(chi)) return reply('Non puoi sfidare te stesso. ⚔️')
      const a = { id: chi, hp: 100, dev: attivoDi(rpg.utente(chi)) }
      const b = { id: avversario, hp: 100, dev: attivoDi(rpg.utente(avversario)) }
      const log = []
      for (const x of [a, b]) {
        if (x.dev) log.push(`${x.dev.rar.icona} ${menzione(x.id)} evoca *${x.dev.diavolo.corto}* (+${x.dev.atk})`)
      }
      if (log.length) log.push('')
      for (let t = 1; t <= 6; t++) {
        const [att, dif] = t % 2 ? [a, b] : [b, a]
        const critico = tira(10) === 1
        const danno = (tira(30) + (att.dev ? att.dev.atk : 0)) * (critico ? 2 : 1)
        dif.hp = Math.max(0, dif.hp - danno)
        log.push(`${t}. ${menzione(att.id)} colpisce ${menzione(dif.id)}: -${danno}${critico ? ' 💥' : ''}`)
        if (dif.hp === 0) break
      }
      let esito = '🤝 Pareggio, nessun vincitore.'
      if (a.hp !== b.hp) {
        const vince = a.hp > b.hp ? a : b
        esito = `🏆 Vince ${menzione(vince.id)}!` + (rpg.vittoria(vince.id) ? ' (+50 🪙)' : " (premio esaurito: 5 all'ora)")
      }
      await invia({
        text: box('⚔️', 'duello', [...log, '', `❤️ ${menzione(a.id)}: ${a.hp} HP`, `❤️ ${menzione(b.id)}: ${b.hp} HP`, '', esito], 'giochi'),
        mentions: [a.id, b.id],
      })
    },
  },
]
