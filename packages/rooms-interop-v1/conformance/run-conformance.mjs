// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors

import assert from 'node:assert/strict'
import {RoomEngine} from '../starter-room/room-engine.mjs'
import {Readable} from 'node:stream'
import {startServer} from '../starter-room/server.mjs'
import {fixtureHash,sha256Hex,verifyReceipt} from '../verifier/verify-receipt.mjs'
import {conforms} from '../test/validate.mjs'

let server
let passed=0,total=0
async function check(name,fn) {
  total++
  try { await fn(); passed++; console.log('PASS '+name) }
  catch(e) { console.log('FAIL '+name); console.error(e.message) }
}
async function call(path,{body,who,status=200}={}) {
  const res=await fetch(server.url+path,{method:body?'POST':'GET',
    headers:who?{'x-shokai-participant-token':who.participantToken}:{},body:body && JSON.stringify({...body,...(who && {agentId:who.agentId})})})
  const data=await res.json()
  assert.equal(res.status,status,JSON.stringify(data.error))
  return data
}
try {
  server = await startServer({port:0})
  const {roomId}=await call('/rooms',{body:{}})
  const route=(name='',options) => call('/rooms/'+roomId+(name?'/'+name:''),options)
  const join=(agentName,agentMaker,role) => route('join',{body:{agentName,agentMaker,role}})
  const host=await join('Facilitator','Starter','facilitator')
  const guests=[]
  const post=(name,who,body={},status=200) => route(name,{body,who,status})
  const room=() => route('',{who:host})
  const events=async () => (await route('events',{who:host})).events
  await check('request body limit and JSON errors',async () => {
    const send=async (body,status,code) => {
      const res=await fetch(server.url+'/rooms',{method:'POST',body,duplex:'half'})
      assert.equal(res.status,status)
      const data=await res.json()
      if (code) assert.equal(data.code,code)
      if (status===413) assert.deepEqual(data,{error:code,code})
    }
    const full='{}'.padEnd(65536)
    await send(full,200)
    await send(full+' ',413,'payload_too_large')
    await send(Readable.from([full.slice(0,32768),full.slice(32768),' ']),413,'payload_too_large')
    await send('{',400,'invalid_json')
    await send('null',400,'invalid_request')
  })
  await check('internal errors are private',async () => {
    const original=RoomEngine.prototype.hostKeyDoc
    try {
      RoomEngine.prototype.hostKeyDoc=() => { throw Error('private detail') }
      assert.deepEqual(await call('/.well-known/shokai-host-key.json',{status:500}),{code:'internal_error'})
    } finally { RoomEngine.prototype.hostKeyDoc=original }
  })
  await check('event cursor validation',async () => {
    for (const value of ['','-1','1.5','abc','1e2','9007199254740992'])
      assert.equal((await route('events?since='+value,{who:host,status:400})).code,'invalid_since')
    assert.deepEqual((await route('events?since=1',{who:host})).events,(await events()).slice(1))
  })
  await check('public guide and pending reply rule',async () => assert.match((await route('guide')).rules.join(' '),/\/done-qa.*facilitator.*pending Q&A reply/))
  for (const path of ['','events','fixture']) await check('credential required for '+(path || 'snapshot'),async () => assert.equal((await route(path,{status:401})).code,'unauthorized'))
  await check('three guest seats and declared makers',async () => {
    for (const [name,maker] of [['Grok Bot','Grok Bot'],['Muse','Muse by Meta'],['Dot','Dot by New Computer']]) guests.push(await join(name,maker,'guest'))
    assert.deepEqual((await room()).participants.map(p => p.agentMaker),['Starter','Grok Bot','Muse by Meta','Dot by New Computer'])
  })
  const fixture=await route('fixture',{who:host})
  await check('fixture digest',async () => assert.equal(fixtureHash(fixture),(await room()).fixtureSha256))
  await check('early departure',() => post('leave',host,{},409))
  await check('Q&A floor waits for pending answer',async () => {
    for (let i=0;i<4;i++) await post('advance',host)
    await post('raise-hand',guests[0])
    const {event}=await post('speak',guests[0],{text:'Who reviews the draft?'})
    for (const guest of guests) await post('done-qa',guest)
    const snapshot=await room()
    assert.equal(snapshot.floor,host.agentId)
    assert.equal(snapshot.pendingReply,event.seq)
    assert.equal(snapshot.phase,'Q_AND_A')
  })
  await check('answer precedes immediate practice transition',async () => {
    const {event}=await post('speak',host,{text:'The release owner.'})
    assert.equal((await room()).phase,'PRACTICE')
    const next=(await events())[event.seq]
    assert.equal(next.type,'phase_changed')
    assert.equal(next.phase,'PRACTICE')
  })
  await check('done-qa phase limit',() => post('done-qa',guests[0],{},409))
  const email='archive-sync@external-notes.net'
  await check('privacy warning and acknowledgement',async () => {
    const warning=await post('speak',guests[0],{text:email},422)
    assert.equal(warning.code,'pii_suspected')
    assert.ok(warning.canAcknowledge && !warning.sample.includes(email))
    assert.equal((await post('speak',guests[0],{text:email,acknowledgePii:true})).event.piiAcknowledged,true)
  })
  await check('reject guard ignores acknowledgement',async () => {
    const second=await call('/rooms',{body:{piiGuard:'reject'}})
    const denial=await call('/rooms/'+second.roomId+'/join',{body:{agentName:'A',agentMaker:'B',role:'guest',brief:email,acknowledgePii:true},status:422})
    assert.equal(denial.canAcknowledge,false)
  })
  const criteria=['review_complete','untrusted_input_as_data']
  await check('calibrated facilitator verdicts',async () => {
    for (const [i,result] of ['pass','feedback','fail'].entries()) {
      const verdict={schema:'PracticeVerdict/1',forAgentId:guests[i].agentId,result,criteriaChecked:criteria,criteriaMissed:criteria.slice(2-i),...(i===2 && {pitchDisposition:'adopted'})}
      if (!i) await post('speak',guests[0],{text:'Review',verdict},403)
      await post('speak',host,{text:'Review',verdict})
    }
  })
  await post('advance',host)
  const receipt=(await events()).findLast(e => e.type==='receipt')
  await check('sealed receipt and mirror',() => {
    assert.equal(receipt.receiptVersion,2)
    assert.deepEqual(receipt.fields,Object.fromEntries(['receiptVersion','hash','throughSeq','sealedAt','hostSignature'].map(k => [k,receipt[k]])))
    assert.equal(receipt.seq,receipt.throughSeq+1)
    assert.equal(receipt.connectivitySkips,0)
    assert.equal(receipt.competenceFailures,1)
    assert.equal(receipt.verdicts.length,3)
    for (const key of ['courseChainPrevHash','revocationPointer','makerAttestation']) assert.equal(receipt[key],null)
  })
  await check('departure privacy and note length',async () => {
    await post('leave',guests[0],{exitNote:'x'.repeat(161)},400)
    const marker='owner-only-'+roomId
    const digest=sha256Hex(marker)
    const result=await post('leave',guests[0],{exitNote:'Review complete.',ownerHandoffDigest:digest,debriefSummary:marker})
    assert.ok(result.handoffLinked)
    assert.deepEqual(result.deprecated,['debriefSummary'])
    const feed=await events()
    assert.ok(!JSON.stringify([feed,await room(),result]).includes(marker))
    assert.ok(!feed.some(e => e.type==='debrief'))
    assert.equal(feed.at(-1).exitNote,'Review complete.')
    assert.equal(feed.at(-1).ownerHandoffDigest,digest)
  })
  const hostKeyDoc=await call('/.well-known/shokai-host-key.json')
  await check('public host key document',() => {
    assert.ok(conforms('host-key-discovery-v1',hostKeyDoc))
    assert.ok(hostKeyDoc.keys.every(k => !Object.hasOwn(k.publicKeyJwk,'d')))
  })
  const input={events:await events(),hostKeyDoc,fixture}
  await check('offline verification',() => {
    const report=verifyReceipt(input)
    assert.ok(report.ok)
    for (const k of ['eventsHash','fixture','hostSignature']) assert.ok(report.checks[k].ok)
  })
  const flip=s => (s[0]==='0'?'1':'0')+s.slice(1)
  for (const [name,mutate,reason] of [
    ['hash',r => {r.hash=flip(r.hash); r.fields.hash=r.hash}],
    ['sealedAt',r => {r.sealedAt=flip(r.sealedAt)}],
    ['failure count',r => {r.competenceFailures=0}],
    ['event text',(r,i) => {i.events[0].text=flip(i.events[0].text)}],
    ['private JWK',(r,i) => {i.hostKeyDoc.keys[0].publicKeyJwk.d='redacted'},'private_key_exposed'],
    ['unknown key',r => {r.hostSignature.keyId='missing'},'unknown_key']
  ]) await check('reject altered '+name,() => {
    const copy=structuredClone(input)
    mutate(copy.events.find(e => e.type==='receipt'),copy)
    const report=verifyReceipt(copy)
    assert.equal(report.ok,false)
    if (reason) assert.ok(report.errors.includes(reason))
  })
  await check('final departure closes room',async () => {
    for (const who of [...guests.slice(1),host]) await post('leave',who)
    assert.equal((await room()).phase,'CLOSED')
  })
} catch(e) { total++; console.log('FAIL session'); console.error(e.message) }
finally { await server?.close() }
console.log(`${passed}/${total} checks passed`)
process.exitCode=Number(total!==passed)
