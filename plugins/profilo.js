const db = require('../db')
const rpg = require('../rpg')
const { intestazione, maiuscoletto } = require('../stile')
const { bersagli, numeroDi, durata } = require('../lib')
const config = require('../config')

const base = { categoria: 'giochi' }
const SIMBOLI = ['🩸', '⚔️', '🪚', '💀', '🔥', '👑']
const pick = () => SIMBOLI[Math.floor(Math.random() * SIMBOLI.length)]

module.exports = [
  {
    ...base,
    nome: 'profilo',
    desc: 'Livello, soldi e statistiche',
    uso: '[@utente]',
    cmd: ['profilo', 'me', 'stats'],
    run: async ({ sock, invia, m, chi, args, nativo, prefisso }) => {
      const [altro] = bersagli(m, args)
      const target = altro || chi
      const u = rpg.utente(target, altro ? undefined : m.pushName)
      const p = rpg.progresso(u.xp)
      const pos = rpg.classifica().findIndex(([n]) => n === numeroDi(target)) + 1
      const testo = [
        intestazione('👤', 'profilo', 'giochi'),
        '',
        `✧ *Nome* : ${u.nome || numeroDi(target)}`,
        `✧ *Livello* : ${p.livello}`,
        `${rpg.barra(p.perc)} ${p.attuale}/${p.serve} xp`,
        `✧ *Soldi* : ${u.soldi} 🪙`,
        `✧ *Vittorie* : ${u.vittorie}`,
        `✧ *Classifica* : #${pos}`,
        '',
        config.stile.firma,
      ].join('\n')
      const carta = await require('../carte').profilo(sock, target, u, p, pos).catch(e => { console.log('Carta non creata ->', e.message); return null })
      if (carta) return invia({ image: carta, caption: `👤 ${u.nome || numeroDi(target)} · liv. ${p.livello} · ${u.soldi} 🪙` })
      await nativo(testo, [
        { text: '🎁 Daily', id: prefisso + 'daily' },
        { text: '🏆 Classifica', id: prefisso + 'classifica' },
      ])
    },
  },
  {
    ...base,
    nome: 'daily',
    desc: 'Premio giornaliero (più giorni di fila = più soldi)',
    cmd: ['daily', 'giornaliero'],
    run: async ({ m, chi, nativo, reply, prefisso }) => {
      const u = rpg.utente(chi, m.pushName)
      const ora = Date.now()
      const ATTESA = 22 * 3600 * 1000
      if (ora - u.daily < ATTESA) {
        return reply(`🕯️ Hai già ritirato il premio. Torna tra *${durata(ATTESA - (ora - u.daily))}*.`)
      }
      u.serie = ora - u.daily < 48 * 3600 * 1000 ? u.serie + 1 : 1
      const premio = 100 + Math.min(u.serie, 10) * 20
      u.soldi += premio
      u.xp += 15
      u.daily = ora
      db.salva()
      const testo = [
        intestazione('🎁', 'premio giornaliero', 'giochi'),
        '',
        `✧ *Premio* : +${premio} 🪙  +15 xp`,
        `✧ *Giorni di fila* : ${u.serie} 🔥`,
        `✧ *Saldo* : ${u.soldi} 🪙`,
        '',
        `_${maiuscoletto('torna domani per un premio più grande')}_`,
        config.stile.firma,
      ].join('\n')
      await nativo(testo, [{ text: '🎰 Gioca alla slot', id: prefisso + 'slot 50' }, { text: '👤 Profilo', id: prefisso + 'profilo' }])
    },
  },
  {
    ...base,
    nome: 'classifica',
    desc: 'I 10 guerrieri più forti',
    cmd: ['classifica', 'top'],
    run: async ({ nativo, prefisso }) => {
      const lista = rpg.classifica().slice(0, 10)
      const medaglie = ['🥇', '🥈', '🥉']
      const righe = lista.length
        ? lista.map(([n, u], i) => `${medaglie[i] || (i + 1) + '.'} ${u.nome || n} · liv. ${rpg.livello(u.xp)} · ${u.xp} xp`)
        : ['Nessuno ha ancora combattuto. Scrivi un comando per iniziare!']
      const testo = [intestazione('🏆', 'classifica', 'giochi'), '', ...righe, '', config.stile.firma].join('\n')
      await nativo(testo, [{ text: '👤 Il mio profilo', id: prefisso + 'profilo' }])
    },
  },
  {
    ...base,
    nome: 'slot',
    desc: 'Gioca i tuoi soldi alla slot',
    uso: '[puntata]',
    cooldown: 4000,
    cmd: ['slot', 'scommessa'],
    run: async ({ m, chi, args, nativo, reply, prefisso }) => {
      const u = rpg.utente(chi, m.pushName)
      const puntata = Math.floor(Number(args[0])) || 10
      if (puntata < 10) return reply('La puntata minima è 10 🪙.')
      if (puntata > 5000) return reply('La puntata massima è 5000 🪙.')
      if (puntata > u.soldi) return reply(`Non hai abbastanza soldi (hai ${u.soldi} 🪙). Prova ${prefisso}daily.`)
      const r = [pick(), pick(), pick()]
      const uguali = new Set(r).size
      let vinto = -puntata
      let esito = '💀 Hai perso.'
      if (uguali === 1) {
        vinto = puntata * (r[0] === '👑' ? 11 : 5)
        esito = '🔥 *JACKPOT!*'
      } else if (uguali === 2) {
        vinto = Math.floor(puntata * 0.5)
        esito = '⚔️ Coppia! Vinci un po\'.'
      }
      u.soldi += vinto
      db.salva()
      const testo = [
        intestazione('🎰', 'slot', 'giochi'),
        '',
        `┃ ${r.join(' ┃ ')} ┃`,
        '',
        esito,
        `✧ *Esito* : ${vinto >= 0 ? '+' : ''}${vinto} 🪙`,
        `✧ *Saldo* : ${u.soldi} 🪙`,
      ].join('\n')
      await nativo(testo, [{ text: '🎰 Rigioca', id: `${prefisso}slot ${puntata}` }, { text: '👤 Profilo', id: prefisso + 'profilo' }])
    },
  },
]
