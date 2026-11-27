const fs = require('fs')
const path = require('path')
const config = require('../config')
const { serif, maiuscoletto } = require('../stile')

const T = '`'.repeat(3)
const avvio = Date.now()

const CATEGORIE = [
  { id: 'giochi', icona: '⚔️', titolo: 'Guerra' },
  { id: 'musica', icona: '🎵', titolo: 'Musica' },
  { id: 'strumenti', icona: '🛠️', titolo: 'Strumenti' },
  { id: 'gruppo', icona: '👥', titolo: 'Gruppo' },
  { id: 'canale', icona: '📢', titolo: 'Canale' },
]
const NUM = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣']

function dispositivo(id = '') {
  if (/^(3A|2A).{18}$/.test(id)) return 'ios'
  if (/^3E.{20}$/.test(id)) return 'web'
  if (/^(.{21}|.{32})$/.test(id)) return 'android'
  return 'altro'
}

function durata(ms) {
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const mi = Math.floor((s % 3600) / 60)
  return h ? `${h}h ${mi}m` : `${mi}m ${s % 60}s`
}

function comandiDi(plugins, id) {
  return [...new Set(plugins.values())].filter(x => x.categoria === id && !x.nascosto)
}

function schermata(m, plugins, conBottone) {
  const p = config.prefisso
  const chi = m.key.participant || m.key.remoteJid
  const num = chi.split('@')[0]
  const nome = m.pushName || 'Guerriero'
  const totale = CATEGORIE.reduce((n, c) => n + comandiDi(plugins, c.id).length, 0)
  const righe = CATEGORIE.map((c, i) => {
    const n = comandiDi(plugins, c.id).length
    return `${NUM[i]} ${c.icona} *${serif(c.titolo.toUpperCase())}*  _${n || 'presto'}_`
  })
  return [
    '╭━━━━━━━━━━━━━━━━━━╮',
    `   ⚔️ *${serif(config.nome.toUpperCase())}* · ${maiuscoletto('war devil')} 🩸`,
    '╰━━━━━━━━━━━━━━━━━━╯',
    '',
    `Saluti, @${num}! ⚔️`,
    `Benvenuto nel campo di battaglia di *${serif(config.nome.toUpperCase())}*.`,
    '',
    '_« Ogni guerra comincia con un contratto. »_ 🕯️',
    '',
    `──➤ ⚔️ ${T}CONTRATTISTA${T}`,
    `✧ *Nome* : ${nome}`,
    `✧ *Tag* : @${num}`,
    `✧ *Prefisso* : ${p}`,
    `✧ *Comandi* : ${totale}`,
    `✧ *Attiva da* : ${durata(Date.now() - avvio)}`,
    '',
    ...righe,
    '',
    conBottone
      ? `_${maiuscoletto('tocca il pulsante qui sotto')}_`
      : `_${maiuscoletto('rispondi a questo messaggio con il numero')}_`,
    config.stile.firma,
  ].join('\n')
}

function testoCategoria(cat, plugins, p) {
  const lista = comandiDi(plugins, cat.id)
  const righe = lista.length
    ? lista.map(x => `┃ ➤ ${p}${x.cmd[0]}${x.desc ? ' · ' + x.desc : ''}`)
    : ['┃ ' + maiuscoletto('in arrivo')]
  return [
    `┏━━ ${cat.icona} *${serif(cat.titolo.toUpperCase())}*`,
    ...righe,
    '┗━━━━━━━━━━', '',
    `${p}menu ${maiuscoletto('per tornare indietro')}`,
  ].join('\n')
}

module.exports = {
  nome: 'menu',
  categoria: 'strumenti',
  desc: 'Mostra il menu',
  cmd: ['menu', 'help'],
  run: async ({ sock, jid, m, args, plugins, reply, attendi }) => {
    const p = config.prefisso
    const arg = (args[0] || '').toLowerCase()

    if (arg) {
      const cat = CATEGORIE.find((c, i) => c.id === arg || String(i + 1) === arg)
      if (!cat) return reply(`Categoria non trovata. Scrivi ${p}menu per vederle.`)
      return reply(testoCategoria(cat, plugins, p))
    }

    const chi = m.key.participant || m.key.remoteJid
    const disp = dispositivo(m.key.id)
    console.log('Menu richiesto, dispositivo:', disp, '| id:', m.key.id)
    const img = path.join(__dirname, '..', 'immagini', 'menu.jpg')
    const haImg = fs.existsSync(img)

    const sezioni = CATEGORIE.map((c, i) => {
      const lista = comandiDi(plugins, c.id)
      return {
        title: `${c.icona} ${c.titolo}`,
        rows: lista.length
          ? lista.map(x => ({
              header: '', title: p + x.cmd[0], description: x.desc || '', id: p + x.cmd[0],
            }))
          : [{ header: '', title: '🔜 In arrivo', description: 'Presto nuovi comandi', id: `${p}menu ${i + 1}` }],
      }
    })

    const tentativi = []
    if (disp === 'android') {
      tentativi.push(() => {
        const testo = schermata(m, plugins, true)
        return sock.sendMessage(jid, {
          ...(haImg ? { image: { url: img }, caption: testo } : { text: testo }),
          mentions: [chi],
          footer: config.stile.firma,
          nativeFlow: [{ text: '📜 Categorie', sections: sezioni }],
        }, { quoted: m })
      })
    }
    if (haImg) {
      tentativi.push(() => sock.sendMessage(jid, {
        image: { url: img }, caption: schermata(m, plugins, false), mentions: [chi],
      }, { quoted: m }))
    }
    tentativi.push(() => sock.sendMessage(jid, {
      text: schermata(m, plugins, false), mentions: [chi],
    }, { quoted: m }))

    let inviato
    for (const prova of tentativi) {
      try { inviato = await Promise.race([prova(), new Promise((_, no) => setTimeout(() => no(new Error('timeout dopo 20s')), 20000))]); console.log('Menu inviato con il metodo', tentativi.indexOf(prova) + 1); break } catch (e) {
        console.log('Invio del menu fallito, provo il metodo successivo ->', e.message)
      }
    }

    if (inviato?.key?.id) {
      attendi(inviato.key.id, async (risposta) => {
        const cat = CATEGORIE[parseInt(risposta, 10) - 1]
        if (!cat) return false
        await reply(testoCategoria(cat, plugins, p))
        return true
      })
    }
  },
}
