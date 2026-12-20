const { bersagli, numeroDi, pausa } = require('../lib')
const { sangue, maiuscoletto } = require('../stile')

const sorteggia = (a) => a[Math.floor(Math.random() * a.length)]

const FRASI = [
  'il diavolo conta fino a 67 e poi si ferma',
  'il contratto ha 67 clausole, tutte scritte col sangue',
  'sei o non sei? sei 6 7',
  '67 anime dannate ballano insieme a te',
  'la guerra finisce solo quando arrivi a 67',
  'su e giu, su e giu: cosi si scrive la leggenda',
]

const RAFFICA = [
  '𝟔𝟕',
  '𝟔𝟕 𝟔𝟕 𝟔𝟕',
  '𝟔𝟕 𝟔𝟕 𝟔𝟕 𝟔𝟕 𝟔𝟕 𝟔𝟕 𝟔𝟕',
]

module.exports = {
  nome: '67',
  categoria: 'fun',
  desc: 'Il meme del 67: mano che va su e giu, raffica e muro di 67',
  uso: '(@utente per dedicarlo a qualcuno)',
  cmd: ['67', 'sixseven', 'seisette'],
  cooldown: 30000,

  run: async ({ sock, jid, m, args, chi, reply }) => {
    const bers = bersagli(m, args)
    const dedica = bers[0]
    const inizio = dedica
      ? `🤷‍♂️ @${numeroDi(dedica)}, questo 67 e per te, da @${numeroDi(chi)}`
      : `🤷‍♂️ @${numeroDi(chi)} ha evocato il 67`
    await reply(`༺ ${sangue('67')} ༻\n\n${inizio}`, { mentions: [dedica, chi].filter(Boolean) })

    // 1) animazione: UN solo messaggio che cambia velocissimo, la mano va su e giu (6... 7... 6... 7...)
    const anim = await sock.sendMessage(jid, { text: '🫴  𝟔' })
    for (let i = 1; i <= 16; i++) {
      await pausa(380)
      const su = i % 2 === 0
      const fuoco = '🔥'.repeat(Math.min(4, Math.floor(i / 4)))
      await sock.sendMessage(jid, { text: `${su ? '🫴' : '🫳'}  ${su ? '𝟔' : '𝟕'} ${fuoco}`, edit: anim.key }).catch(() => {})
    }
    await pausa(380)
    await sock.sendMessage(jid, { text: '🫴🫳  𝟔𝟕  🫴🫳  💥💥💥', edit: anim.key }).catch(() => {})

    // 2) raffica veloce
    for (const r of RAFFICA) {
      await pausa(300)
      await sock.sendMessage(jid, { text: r })
    }

    // 3) il muro: 67 volte "67" in un solo messaggio
    const muro = Array.from({ length: 67 }, () => '𝟔𝟕')
    const righe = []
    for (let i = 0; i < muro.length; i += 7) righe.push(muro.slice(i, i + 7).join(' '))
    await pausa(300)
    return sock.sendMessage(jid, {
      text: [
        righe.join('\n'),
        '',
        `† ${sangue(sorteggia(FRASI))}`,
        '',
        `_${maiuscoletto('sei o non sei?')}_`,
      ].join('\n'),
    })
  },
}
