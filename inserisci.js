const fs = require('fs')
let t = fs.readFileSync('plugins/req.js', 'utf8')
const m = '  // chi accettare, chi rifiutare, chi lasciare in attesa'
const c = fs.readFileSync('c2.tmp', 'utf8')
if (!t.includes(m) || t.includes('async function applica')) throw new Error('il file non e come previsto')
fs.writeFileSync('plugins/req.js', t.replace(m, () => c + m))
console.log('RIPARATO')
