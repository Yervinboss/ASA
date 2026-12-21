const fs = require('fs')
const path = require('path')
const pino = require('pino')
const { downloadMediaMessage } = require('@itsliaaa/baileys')

const percorsoBacio = path.resolve(__dirname, '..', 'immagini', 'bacio.jpg')

module.exports = {
  nome: 'set',
  nascosto: true,
  cmd: ['set'],
  run: async ({ sock, m, jid, args, reply, citato, prefisso, stato, salva, gruppo, owner, infoGruppo }) => {
    const cosa = (args[0] || '').toLowerCase()

    // tutto tranne .set gruppo e solo del proprietario
    if (cosa !== 'gruppo' && !owner) return reply('Solo il proprietario può usare questo comando.')

    if (cosa === 'bacio') {
      // .set bacio testo <scritta>  ->  cambia la scritta della card (senza scritta = torna a quella di prima)
      if ((args[1] || '').toLowerCase() === 'testo') {
        const scritta = args.slice(2).join(' ').trim()
        if (scritta) stato.bacioTesto = scritta
        else delete stato.bacioTesto
        salva()
        return reply(scritta ? `✅ Scritta della card aggiornata: ${scritta}` : '✅ Scritta della card ripristinata.')
      }

      // .set bacio  ->  foto allegata o a cui rispondi diventa l'immagine della card
      let bersaglio = m
      if (!m.message?.imageMessage && citato?.message?.imageMessage) {
        bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
      }
      if (!bersaglio.message?.imageMessage) {
        return reply([
          `Invia una foto con la didascalia ${prefisso}set bacio, oppure rispondi a una foto con ${prefisso}set bacio`,
          `Per cambiare la scritta: ${prefisso}set bacio testo <scritta>`,
        ].join('\n'))
      }
      const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })

      // la miniatura della card deve essere piccola: la riduco a 300x300
      let finale = buffer
      try {
        const { Jimp } = require('jimp')
        const img = await Jimp.read(buffer)
        img.cover({ w: 300, h: 300 })
        finale = await img.getBuffer('image/jpeg', { quality: 70 })
      } catch (e) {
        console.log('set bacio: non riesco a ridurre la foto ->', e.message)
      }
      fs.mkdirSync(path.dirname(percorsoBacio), { recursive: true })
      fs.writeFileSync(percorsoBacio, finale)
      return reply(`✅ Immagine della card aggiornata. Prova con ${prefisso}bacio @utente`)
    }

    if (cosa === 'gruppo') {
      if (!gruppo) return reply('Questo comando funziona solo nei gruppi.')
      const g = await infoGruppo().catch(() => null)
      if (!g) return reply('Non riesco a leggere i dati del gruppo, riprova tra poco.')
      if (!g.eAdmin && !owner) return reply('Solo gli admin del gruppo possono usare questo comando.')
      if (!g.botAdmin) return reply('Per usare questo comando devo essere admin del gruppo.')

      // foto allegata, oppure foto a cui rispondi
      let bersaglio = m
      if (!m.message?.imageMessage && citato?.message?.imageMessage) {
        bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
      }
      if (!bersaglio.message?.imageMessage) {
        return reply(`Invia una foto con la didascalia ${prefisso}set gruppo, oppure rispondi a una foto con ${prefisso}set gruppo`)
      }
      const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })

      // la foto del gruppo e quadrata: la taglio al centro
      let finale = buffer
      try {
        const { Jimp } = require('jimp')
        const img = await Jimp.read(buffer)
        img.cover({ w: 640, h: 640 })
        finale = await img.getBuffer('image/jpeg', { quality: 90 })
      } catch (e) {
        console.log('set gruppo: non riesco a ritagliare la foto ->', e.message)
      }
      await sock.updateProfilePicture(jid, finale)
      return reply('✅ Foto del gruppo aggiornata.')
    }

    // .set sposa testo <scritta>  ->  cambia la scritta della card del matrimonio
    if (cosa === 'sposa' && (args[1] || '').toLowerCase() === 'testo') {
      const scritta = args.slice(2).join(' ').trim()
      if (scritta) stato.sposaTesto = scritta
      else delete stato.sposaTesto
      salva()
      return reply(scritta ? `✅ Scritta della card aggiornata: ${scritta}` : '✅ Scritta della card ripristinata.')
    }

    if (cosa === 'mute' || cosa === 'unmute' || cosa === 'sposa') {
      const file = path.resolve(__dirname, '..', 'immagini', cosa + '.jpg')
      // .set mute reset  ->  torna al simbolo disegnato dal bot
      if ((args[1] || '').toLowerCase() === 'reset') {
        fs.rmSync(file, { force: true })
        return reply(`✅ Immagine di ${prefisso}${cosa} ripristinata: uso il simbolo del bot.`)
      }
      // foto allegata, oppure foto a cui rispondi
      let bersaglio = m
      if (!m.message?.imageMessage && citato?.message?.imageMessage) {
        bersaglio = { key: { remoteJid: jid, id: citato.id, participant: citato.partecipante }, message: citato.message }
      }
      if (!bersaglio.message?.imageMessage) {
        return reply(`Invia una foto con la didascalia ${prefisso}set ${cosa}, oppure rispondi a una foto con ${prefisso}set ${cosa}\nPer tornare al simbolo del bot: ${prefisso}set ${cosa} reset`)
      }
      const buffer = await downloadMediaMessage(bersaglio, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage })
      let finale = buffer
      try {
        const { Jimp } = require('jimp')
        const img = await Jimp.read(buffer)
        img.cover({ w: 300, h: 300 })
        finale = await img.getBuffer('image/jpeg', { quality: 70 })
      } catch (e) {
        console.log('set ' + cosa + ': non riesco a ridurre la foto ->', e.message)
      }
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, finale)
      return reply(`✅ Immagine della card aggiornata. Prova con ${prefisso}${cosa} @utente`)
    }

    return reply(`Cosa vuoi impostare? Per ora: ${prefisso}set bacio, ${prefisso}set gruppo, ${prefisso}set mute, ${prefisso}set unmute, ${prefisso}set sposa`)
  },
}
