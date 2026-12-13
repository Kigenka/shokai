// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors

import test from 'node:test'
import assert from 'node:assert/strict'
import {RoomEngine} from '../starter-room/room-engine.mjs'
import {eventsHash,sha256Hex,fixtureHash,verifyCommand,verifyReceipt} from '../verifier/verify-receipt.mjs'
import {scanText} from '../conformance/check-boundary.mjs'
import {conforms} from './validate.mjs'

function setup(piiGuard='warn') {
  const engine=new RoomEngine()
  const {roomId}=engine.create({piiGuard})
  const join=role => engine.request('POST',roomId,'join',{agentName:role,agentMaker:'Maker',role})
  const host=join('facilitator'),guest=join('guest')
  const post=(route,who=host,body={}) => engine.request('POST',roomId,route,{agentId:who.agentId,...body},who.participantToken)
  const get=route => engine.request('GET',roomId,route,{},host.participantToken)
  const practice=() => { for (let i=0;i<4;i++) post('advance'); post('done-qa',guest) }
  return {engine,post,get,practice,host,guest}
}
const status=n => e => e.status===n
test('floor, flags and phase limits',() => {
  const {post,get,guest}=setup()
  assert.throws(() => post('done-qa',guest),status(409))
  for (let i=0;i<4;i++) post('advance')
  post('raise-hand',guest)
  post('done-qa',guest)
  assert.deepEqual(post('raise-hand',guest).done,[])
  post('speak',guest,{text:'Question?'})
  assert.throws(() => post('speak',guest,{text:'Another?'}),status(409))
  post('done-qa',guest)
  post('speak',undefined,{text:'Answer.'})
  assert.equal(get('').phase,'PRACTICE')
})
test('privacy guard covers private patterns and example domains',() => {
  for (const mode of ['warn','reject']) {
    const {post,guest}=setup(mode)
    for (const text of ['name@other.net','212-555-0101','123456789','sk_'+'sample','a'.repeat(32)]) {
      assert.throws(() => post('speak',guest,{text}),e => e.status===422 && e.body.path==='text' && !e.body.sample.includes(text))
      const retry=() => post('speak',guest,{text,acknowledgePii:true})
      if (mode==='warn') assert.ok(retry().event.piiAcknowledged)
      else assert.throws(retry,status(422))
    }
    for (const domain of ['example.com','a.example','b.invalid','c.test','example.org','example.net']) post('speak',guest,{text:'a@'+domain})
  }
})
test('practice and departure validation',() => {
  const {post,practice,guest,host}=setup()
  assert.throws(() => post('leave'),status(409))
  practice()
  const verdict={schema:'PracticeVerdict/1',forAgentId:guest.agentId,result:'pass',criteriaChecked:[{criterion:'review',met:false}],criteriaMissed:['review']}
  const submit=() => post('speak',host,{text:'Review',verdict})
  assert.throws(submit,status(400))
  verdict.refinement='Repeat the review.'
  submit()
  verdict.forAgentId=host.agentId
  assert.throws(submit,status(400))
  post('advance')
  for (const body of [{exitNote:'x'.repeat(161)},{debriefSummary:1},{ownerHandoffDigest:'bad'}]) assert.throws(() => post('leave',guest,body),status(400))
  assert.throws(() => post('leave',guest,{exitNote:'a@other.net'}),status(422))
  assert.equal(post('leave',guest).handoffLinked,false)
})
function sealed() {
  const {engine,post,get,practice,guest}=setup()
  practice()
  const verdict={schema:'PracticeVerdict/1',forAgentId:guest.agentId,result:'pass',criteriaChecked:['review'],criteriaMissed:[]}
  post('speak',undefined,{text:'Reviewed.',verdict})
  post('advance')
  return {events:get('events').events,fixture:get('fixture'),hostKeyDoc:engine.hostKeyDoc(),verdict,guest}
}
test('starter documents conform to wire schemas',() => {
  const {events,fixture,hostKeyDoc,verdict,guest}=sealed()
  const receipt=structuredClone(events.at(-1))
  Object.assign(receipt.verdicts[0],{teacherId:'A',speaker:'B',targetAgentId:guest.agentId})
  for (const [name,doc] of [['receipt-v2',receipt],['practice-fixture-v1',fixture],['practice-verdict-v1',verdict],
    ['leave-request-v1',{agentId:guest.agentId,exitNote:'Finished.'}],['host-key-discovery-v1',hostKeyDoc]]) assert.ok(conforms(name,doc),name)
  verdict.criteriaChecked=[{criterion:'review',met:true,note:'Done.'}]
  assert.ok(conforms('practice-verdict-v1',verdict))
  hostKeyDoc.keys[0].publicKeyJwk.d='redacted'
  assert.equal(conforms('host-key-discovery-v1',hostKeyDoc),false)
})
test('ordered event prefix, fixture and signature checks',() => {
  const input=sealed()
  const r=input.events.at(-1)
  assert.equal(eventsHash([...input.events].reverse(),r.throughSeq),r.hash)
  assert.throws(() => eventsHash(input.events.slice(1),r.throughSeq))
  assert.equal(fixtureHash(input.fixture),sha256Hex(JSON.stringify(input.fixture)))
  assert.ok(verifyReceipt(input).ok)
  for (const change of [i => i.fixture.version++,i => i.events.at(-1).fields.hash='bad',
    i => i.events.at(-1).hostSignature.signedFields.reverse(),i => i.events.at(-1).hostSignature.signature='bad']) {
    const copy=structuredClone(input)
    change(copy)
    assert.equal(verifyReceipt(copy).ok,false)
  }
  input.hostKeyDoc.keys[0].publicKeyJwk.d='redacted'
  assert.ok(verifyReceipt(input).errors.includes('private_key_exposed'))
})
test('boundary categories, case folding and line numbers',() => {
  for (const [category,text] of [['ip','KI'+'GEN'+'KA'],['banned','this'+' timeout'],['banned','請求'+'されません'],
    ['secret','-----BEGIN '+'PRIVATE KEY-----'],['secret',JSON.stringify({d:'a'.repeat(43)})]]) {
    assert.ok(scanText('first\n'+text).some(hit => hit.line===2 && hit.category===category))
  }
})
test('receipt mirror, formats and position',() => {
  const input=sealed()
  const reject=(change,reason) => {
    const copy=structuredClone(input)
    change(copy.events.at(-1),copy.events)
    assert.ok(verifyReceipt(copy).errors.includes(reason),reason)
  }
  for (const k of Object.keys(input.events.at(-1).fields)) reject(r => r.fields[k]=null,'mirror_mismatch')
  reject(r => r.hash='A'.repeat(64),'invalid_hash_format')
  reject(r => r.fixtureSha256='short','invalid_fixture_digest_format')
  for (const n of [-1,0.5,2**53]) reject(r => r.throughSeq=n,'invalid_through_seq')
  reject(r => delete r.seq,'receipt_position')
  reject(r => r.seq++,'receipt_position')
  reject((r,events) => events.push({type:'departure',seq:r.seq}),'receipt_position')
  for (const type of ['message','homecoming','room_closed']) {
    const copy=structuredClone(input)
    copy.events.push({type,seq:copy.events.at(-1).seq+1})
    assert.equal(verifyReceipt(copy).errors.includes('receipt_position'),false,'post-receipt '+type+' stays outside the hash')
  }
  const receipt=input.events.pop()
  assert.ok(verifyReceipt({...input,receipt}).errors.includes('receipt_position'))
})
test('trusted signing keys and signature presence',() => {
  const input=sealed()
  const key=input.hostKeyDoc.keys[0],jwk=key.publicKeyJwk
  const reason=expected => assert.equal(verifyReceipt(input).checks.hostSignature.reason,expected)
  for (const status of [undefined,'retired']) { key.status=status; reason('key_not_active') }
  key.status='active'
  jwk.extra=true
  reason('invalid_public_key')
  input.hostKeyDoc.keys.push({publicKeyJwk:{d:'redacted'}})
  reason('private_key_exposed')
  input.hostKeyDoc.keys.pop()
  delete jwk.extra
  for (const x of ['a'.repeat(42),'!'.repeat(43)]) { jwk.x=x; reason('invalid_public_key') }
  delete input.events.at(-1).hostSignature
  reason('missing_host_signature')
})
test('participant credentials require a matching string',() => {
  const {engine,get,guest}=setup()
  const {roomId}=get('')
  for (const token of [undefined,1,{},'',guest.participantToken+'x'])
    assert.throws(() => engine.request('GET',roomId,'events',{},token),status(401))
  assert.ok(engine.request('GET',roomId,'events',{},guest.participantToken).events.length)
})
test('offline CLI reports checks',async () => {
  const {mkdtemp,rm,writeFile}=await import('node:fs/promises')
  const out=await mkdtemp('./.receipt-test-')
  try {
    const {events,fixture,hostKeyDoc}=sealed()
    for (const [name,data] of Object.entries({events,fixture,'host-key':hostKeyDoc}))
      await writeFile(out+'/'+name+'.json',JSON.stringify(data))
    const verify=(...args) => verifyCommand(['--events',out+'/events.json',...args])
    assert.match(verify().output,/^PASS .* \(hash only; signature not checked: pass --key\)/)
    const required=verify('--require-signature','--json')
    assert.equal(required.status,1)
    assert.ok(JSON.parse(required.output).errors.includes('signature_not_checked'))
    const args=['--fixture',out+'/fixture.json','--key',out+'/host-key.json','--require-signature']
    assert.match(verify(...args).output,/^PASS .* \(hash, fixture, signature\)/)
    assert.deepEqual(JSON.parse(verify(...args,'--json').output).checksRun,['hash','fixture','signature'])
  } finally { await rm(out,{recursive:true}) }
})
