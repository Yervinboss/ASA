const fs = require('fs')
function patch(file, coppie) {
  let t = fs.readFileSync(file, 'utf8')
  for (const [a, b] of coppie) {
    if (!t.includes(a)) throw new Error(file + ' - non trovato: ' + a.slice(0, 60))
    t = t.replace(a, b)
  }
  fs.writeFileSync(file, t)
}

patch('plugins/gruppo.js', [
  ["cmd: ['promuovi', 'promote'],", "cmd: ['promuovi', 'promote', 'p'],"],
  ["cmd: ['retrocedi', 'demote'],", "cmd: ['retrocedi', 'demote', 'r'],"],
])

patch('plugins/sticker.js', [
  ["  desc: 'Trasforma una foto o un video in sticker',\n  cmd: ['sticker', 's', 'stiker'],\n  run: async ({ sock, m, jid, citato, reply, invia, prefisso }) => {",
   "  desc: 'Foto o video in sticker (\"intero\" per non tagliare)',\n  uso: '[intero]',\n  cmd: ['sticker', 's', 'stiker'],\n  run: async ({ sock, m, jid, citato, args, reply, invia, prefisso }) => {"],
  ["      const filtro = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:-1:-1:color=0x00000000,format=rgba'\n      const args = ['-y', '-i', entrata, '-vf', video ? filtro + ',fps=12' : filtro, ...(video ? ['-t', '8', '-loop', '0', '-an'] : []), '-vcodec', 'libwebp', '-q:v', '60', uscita]\n      await ffmpeg(args)",
   "      // di base riempie tutto il quadrato (taglia i bordi); con \"intero\" tiene tutta l'immagine con bordi trasparenti\n      const intero = /^(intero|full|tutto)$/i.test(args[0] || '')\n      const filtro = (intero\n        ? 'scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,pad=512:512:-1:-1:color=0x00000000'\n        : 'scale=512:512:force_original_aspect_ratio=increase:flags=lanczos,crop=512:512') + ',format=yuva420p'\n      const opzioni = video\n        ? ['-vf', filtro + ',fps=15', '-t', '8', '-loop', '0', '-an', '-q:v', '70', '-compression_level', '6']\n        : ['-vf', filtro, '-q:v', '88', '-compression_level', '6', '-preset', 'picture']\n      await ffmpeg(['-y', '-i', entrata, ...opzioni, '-vcodec', 'libwebp', uscita])"],
])
console.log('patch4 ok')
