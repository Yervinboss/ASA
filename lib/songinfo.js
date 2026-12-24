const fs = require('fs')
const { execFile } = require('child_process')
const run = require('util').promisify(execFile)

const base = (t) => ' ' + String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim() + ' '
const canale = (t) => String(t || '').replace(/vevo$| - topic$/i, '').trim()
const titoloPulito = (t) => String(t || '')
  .replace(/[\[(][^\])]*(official|video|audio|lyrics?|testo|visuali[sz]er|hd|4k)[^\])]*[\])]/gi, '')
  .replace(/\s{2,}/g, ' ').trim()

const json = async (url) => (await fetch(url, { signal: AbortSignal.timeout(6000) })).json()

async function arricchisci(s) {
  if (s.pronto) return s
  s.pronto = true
  s.nome = titoloPulito(s.titolo) || s.titolo
  s.cantante = canale(s.artista)
  s.vero = /vevo$| - topic$/i.test(s.artista)
  s.cover = `https://i.ytimg.com/vi/${s.id}/hqdefault.jpg`
  const tutto = base(s.titolo + ' ' + s.cantante + ' ' + (s.query || ''))
  if (/ (cover|remix|live|karaoke|nightcore|sped up|slowed|instrumental) /.test(base(s.titolo))) return s
  const q = s.query || (s.nome.includes(' - ') ? s.nome : s.nome + ' ' + s.cantante)
  try {
    const r = await json('https://api.deezer.com/search/track?limit=8&q=' + encodeURIComponent(q))
    const t = (r.data || []).find(x => tutto.includes(base(x.title_short)) && tutto.includes(base(x.artist.name)))
    if (!t) return s
    Object.assign(s, { nome: t.title, cantante: t.artist.name, vero: true, album: t.album.title, cover: t.album.cover_xl || t.album.cover_big || s.cover })
    const a = await json('https://api.deezer.com/album/' + t.album.id)
    s.uscita = String(a.release_date || '').split('-').reverse().join('/')
    s.genere = a.genres?.data?.[0]?.name
    s.etichetta = a.label
    s.totale = a.nb_tracks
    s.esplicito = t.explicit_lyrics
    s.numero = (await json('https://api.deezer.com/track/' + t.id)).track_position
  } catch (e) { console.log('song info ->', e.message) }
  return s
}

async function creaMp3(file, out, s) {
  const img = out + '.jpg'
  let conCopertina = false
  try {
    const r = await fetch(s.cover, { signal: AbortSignal.timeout(10000) })
    if (r.ok) { fs.writeFileSync(img, Buffer.from(await r.arrayBuffer())); conCopertina = true }
  } catch {}
  await run('ffmpeg', ['-y', '-i', file, ...(conCopertina ? ['-i', img] : []),
    '-map', '0:a', ...(conCopertina ? ['-map', '1:v', '-c:v', 'mjpeg', '-disposition:v', 'attached_pic'] : []),
    '-c:a', 'libmp3lame', '-b:a', '192k', '-id3v2_version', '3',
    '-metadata', 'title=' + s.nome, '-metadata', 'artist=' + s.cantante, '-metadata', 'album=' + (s.album || ''), out], { timeout: 180000 })
}

module.exports = { arricchisci, creaMp3 }
