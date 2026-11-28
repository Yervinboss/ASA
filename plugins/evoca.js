const db = require('../db')
const rpg = require('../rpg')
const D = require('../diavoli')
const { box, avviso } = require('../stile')
const { pausa } = require('../lib')

const COSTO = 100
const base = { categoria: 'giochi' }
const barra = (n) => '▰'.repeat(n) + '▱'.repeat(5 - n)

// i diavoli dell'utente, dal più raro al meno raro (la stessa lista serve per .diavoli e .equipaggia)
function elenco(u) {
  return Object.entries(u.diavoli || {})
    .map(([id, copie]) => [D.trova(id), copie])
    .filter(([d]) => d)
    .sort((x, y) => D.ORDINE.indexOf(x[0].rar) - D.ORDINE.indexOf(y[0].rar) || x[0].nome.localeCompare(y[0].nome))
}

async function carta(sock, jid, u, d, atk, copie) {
  try { return await require('../carte').diavolo(sock, jid, u, d, D.RARITA[d.rar], atk, copie) }
  catch (e) { console.log('Carta del diavolo non creata ->', e.message); return null }
}

module.exports = [
  {
    ...base,
    nome: 'evoca',
    desc: `Firma un contratto con un diavolo (${COSTO} monete)`,
    cmd: ['evoca', 'contratto'],
    cooldown: 12000,
    run: async ({ chi, m, jid, sock, reply, invia, modifica, nativo, prefisso }) => {
      const u = rpg.utente(chi, m.pushName)
      if (u.soldi < COSTO) {
        return reply(avviso([`Per firmare un contratto servono ${COSTO} 🪙.`, `Ne hai ${u.soldi}. Prova ${prefisso}daily.`], '🩸', 'contratto'))
      }
      u.soldi -= COSTO
      db.salva()

      const d = D.estrai()
      const r = D.RARITA[d.rar]
      const nome = u.nome || m.pushName || 'Guerriero'
      const frames = [
        `🩸 *CONTRATTO* 🩸\n${barra(1)}\nIl contratto prende forma...`,
        `🪚 *CONTRATTO* 🪚\n${barra(2)}\nLa motosega ruggisce nel buio...`,
        `🕯️ *CONTRATTO* 🕯️\n${barra(3)}\nQualcosa risponde dall'inferno...`,
        `💀 *CONTRATTO* 💀\n${barra(4)}\nIl sangue di ${nome} è la firma.`,
        `${r.icona.repeat(5)}\n${barra(5)}\n${r.frase}`,
      ]
      // un solo messaggio che si modifica in diretta
      const msg = await reply(frames[0])
      for (const f of frames.slice(1)) {
        await pausa(1300)
        await modifica(msg, f).catch(() => {})
      }
      await pausa(1500)

      const copie = rpg.aggiungiDiavolo(chi, d.id)
      const atk = D.attacco(d, copie)
      await modifica(msg, `${r.icona} *${d.nome.toUpperCase()}* ${r.icona}\n${copie === 1 ? '✨ Nuovo diavolo!' : `🔁 Copia n°${copie}: +2 attacco`}`).catch(() => {})

      const dettagli = [
        `✧ *Rarità* : ${r.nome}`,
        `✧ *Attacco* : +${atk}`,
        `✧ *Copie* : ${copie}`,
        `✧ *Mossa* : ${d.mossa}`,
        `✧ *Saldo* : ${u.soldi} 🪙`,
      ]
      const img = await carta(sock, chi, u, d, atk, copie)
      if (img) return invia({ image: img, caption: dettagli.join('\n') })
      await nativo(box('🩸', 'contratto firmato', dettagli, 'giochi'), [
        { text: '🩸 Evoca ancora', id: prefisso + 'evoca' },
        { text: '📜 I miei diavoli', id: prefisso + 'diavoli' },
      ])
    },
  },
  {
    ...base,
    nome: 'diavoli',
    desc: 'La tua collezione di diavoli',
    cmd: ['diavoli', 'collezione'],
    run: async ({ chi, m, nativo, prefisso }) => {
      const u = rpg.utente(chi, m.pushName)
      const lista = elenco(u)
      if (!lista.length) {
        return nativo(box('📜', 'i tuoi diavoli', ['Non hai ancora nessun diavolo.', `Firma un contratto con ${prefisso}evoca (${COSTO} 🪙).`], 'giochi'), [
          { text: '🩸 Evoca', id: prefisso + 'evoca' },
        ])
      }
      const righe = lista.map(([d, copie], i) => `${i + 1}. ${D.RARITA[d.rar].icona} ${d.nome} ×${copie} · +${D.attacco(d, copie)}${u.attivo === d.id ? ' ⭐' : ''}`)
      righe.push('', `✧ *Collezione* : ${lista.length}/${D.DIAVOLI.length}`, `_${prefisso}equipaggia <numero> per usarlo nei duelli_`)
      await nativo(box('📜', 'i tuoi diavoli', righe, 'giochi'), [{ text: '🩸 Evoca ancora', id: prefisso + 'evoca' }])
    },
  },
  {
    ...base,
    nome: 'equipaggia',
    desc: 'Scegli il diavolo che combatte per te',
    uso: '<numero>',
    cmd: ['equipaggia', 'equip'],
    run: async ({ chi, m, args, reply, prefisso }) => {
      const u = rpg.utente(chi, m.pushName)
      const lista = elenco(u)
      if (!lista.length) return reply(avviso(`Non hai ancora diavoli. Usa ${prefisso}evoca.`, '🩸', 'equipaggia'))
      const n = parseInt(args[0], 10)
      if (!n || n < 1 || n > lista.length) return reply(`Uso: ${prefisso}equipaggia <numero>\n(i numeri sono in ${prefisso}diavoli)`)
      const [d, copie] = lista[n - 1]
      u.attivo = d.id
      db.salva()
      await reply(box('⭐', 'equipaggiato', [`${D.RARITA[d.rar].icona} *${d.nome}*`, `✧ *Attacco nei duelli* : +${D.attacco(d, copie)}`], 'giochi'))
    },
  },
]
