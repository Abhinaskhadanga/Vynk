import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import './build.mjs'
for (const name of fs.readdirSync('scripts').filter(n=>/^check(?:-[a-z-]+)?\.mjs$/.test(n)).sort()) {
 execFileSync(process.execPath,['scripts/'+name],{stdio:'inherit'})
}
