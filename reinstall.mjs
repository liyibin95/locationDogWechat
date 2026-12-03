import fs from 'node:fs'

if (fs.existsSync('package-lock.json')) {
  fs.unlinkSync('package-lock.json')
  console.log('Removed package-lock.json')
}

if (fs.existsSync('cleanup.mjs')) {
  fs.unlinkSync('cleanup.mjs')
}
