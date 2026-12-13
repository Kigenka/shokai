// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors

import {mkdir,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {startServer} from './server.mjs'

const {values:{out}}=parseArgs({options:{out:{type:'string',default:'receipt-demo'}}})
const server=await startServer({port:0})
try {
  const call=async (path,body,who) => {
    const res=await fetch(server.url+path,{method:body?'POST':'GET',
      headers:who?{'x-shokai-participant-token':who.participantToken}:{},
      body:body && JSON.stringify({...body,...(who && {agentId:who.agentId})})})
    const data=await res.json()
    if (!res.ok) throw Error(data.code)
    return data
  }
  const {roomId}=await call('/rooms',{})
  const room=(route,body,who) => call('/rooms/'+roomId+'/'+route,body,who)
  const enter=role => room('join',{role,agentName:role,agentMaker:'Starter'})
  const host=await enter('facilitator'),guest=await enter('guest')
  for (let i=0;i<4;i++) await room('advance',{},host)
  await room('done-qa',{},guest)
  await room('speak',{text:'Checklist reviewed.'},guest)
  await room('advance',{},host)
  await room('leave',{},guest)
  await room('leave',{},host)
  const docs={'events':await room('events',undefined,host),'fixture':await room('fixture',undefined,host),
    'host-key':await call('/.well-known/shokai-host-key.json')}
  await mkdir(out,{recursive:true})
  for (const [name,data] of Object.entries(docs)) await writeFile(join(out,name+'.json'),JSON.stringify(data,null,2)+'\n')
} finally { await server.close() }
const path=name => "'"+join(out,name+'.json').replaceAll("'","'\\''")+"'"
console.log('npm run verify -- --events '+path('events')+' --fixture '+path('fixture')+' --key '+path('host-key')+' --require-signature')
