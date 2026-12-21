const fs = require('fs')
const os = require('os')
const path = require('path')
const { execFile } = require('child_process')
const run = require('util').promisify(execFile)

const S = 640

function bandiera() {
  const buf = Buffer.alloc(S * S * 4)
  const R = S * 0.2, r = R / 2, w = 14
  const lati = [90, 210, 330].map(a => [Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180)])
  const bordo = (x, y) => {
    const d = Math.max(...lati.map(([a, b]) => x * a + y * b))
    return d <= r && d >= r - w
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const h = y / S * 160
      const dx = x - S / 2, dy = y - S / 2
      const blu = (h >= 15 && h < 40) || (h >= 120 && h < 145) || bordo(dx, dy) || bordo(-dx, -dy)
      buf.set(blu ? [0, 56, 184, 165] : [255, 255, 255, 100], (y * S + x) * 4)
    }
  }
  return buf
}

module.exports = async function israele(url) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'isr-'))
  const foto = path.join(dir, 'foto.jpg')
  const over = path.join(dir, 'flag.raw')
  const out = path.join(dir, 'out.jpg')
  try {
    const res = await fetch(url)
    if (!res.ok) throw new Error('Foto non scaricata')
    fs.writeFileSync(foto, Buffer.from(await res.arrayBuffer()))
    fs.writeFileSync(over, bandiera())
    await run('ffmpeg', ['-y', '-i', foto,
      '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${S}x${S}`, '-i', over,
      '-filter_complex', `[0]scale=${S}:${S}:force_original_aspect_ratio=increase,crop=${S}:${S}[a];[a][1]overlay`,
      '-frames:v', '1', out])
    return fs.readFileSync(out)
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
