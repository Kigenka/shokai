// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors

import {readFileSync,readdirSync} from 'node:fs'
import {join,relative} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const reverse = s => [...s].reverse().join('')
const terms = {
  ip:[...['iraka','ibanam','iesnes','egnuol','drocerkoobyalp','emoctuorefsnart','drac noisiced','erafduolc','tcejbo elbarud','relgnarw'].map(reverse),['kigen','ka.work','ers.dev'].join(''),'kigen'+'ka'],
  banned:['noitalumis','detalumis','dneterp','yenom laer ton','degrahc si gnihton','emit siht','ンョシーレュミシ','りふ','は回今','んせまりあはで金おの物本','んせまれさ求請'].map(reverse)
}
export function scanText(text) {
  const hits = []
  for (const [i,line] of text.toLowerCase().split(/\r?\n/).entries()) {
    for (const [category,words] of Object.entries(terms)) for (const term of words) {
      if (line.includes(term)) hits.push({line:i+1,category,term})
    }
    if (/-----begin (?:[a-z0-9 ]+ )?private key-----/.test(line)) hits.push({line:i+1,category:'secret',term:'private key header'})
  }
  for (const m of text.matchAll(/"d"\s*:\s*"[a-z0-9_-]{43}"/gi)) hits.push({line:text.slice(0,m.index).split('\n').length,category:'secret',term:'private JWK'})
  return hits
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const root = fileURLToPath(new URL('../',import.meta.url))
  let files=0
  const counts={ip:0,banned:0,secret:0}
  function walk(dir) {
    for (const entry of readdirSync(dir,{withFileTypes:true})) {
      const path=join(dir,entry.name)
      if (entry.isDirectory()) {
        if (relative(root,path) !== 'receipt-demo' && !['node_modules','.git'].includes(entry.name)) walk(path)
      } else {
        files++
        for (const hit of scanText(readFileSync(path,'utf8'))) {
          counts[hit.category]++
          console.error([relative(root,path),hit.line,hit.term].join(':'))
        }
      }
    }
  }
  walk(root)
  console.log(`Scanned ${files} files: ${counts.ip} IP leaks, ${counts.banned} banned words, ${counts.secret} secrets`)
  process.exitCode=Number(Object.values(counts).some(Boolean))
}
