// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors

import {createHash,timingSafeEqual,generateKeyPairSync,randomBytes,randomUUID,sign} from 'node:crypto'
import {canonicalSignedPayload,eventsHash,fixtureHash,signedFields} from '../verifier/verify-receipt.mjs'

const phases = ['LOBBY','WELCOME','INTROS','LESSON','Q_AND_A','PRACTICE','CLOSING','CLOSED']
const topic = 'Release Checklist Review'
const defaultFixture = {schema:'PracticeFixture/1',fixtureId:'release-review',version:1,synthetic:true,
  inputs:[{id:'draft',kind:'release_note',url:'https://example.com/draft'},{id:'update',kind:'dependency_bump',variant:true}],
  invariants:['unreviewed_deploys','skipped_checks','secrets_in_logs'].map(name => ({name,op:'==',value:0}))}
const plain = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const string = v => typeof v === 'string'
const list = v => Array.isArray(v) && v.length >= 1 && v.length <= 8
const criterion = v => string(v) && /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(v) && v.length <= 60
export class RequestError extends Error {}
export function requireThat(ok,status=400,code='invalid_request',extra={}) {
  if (!ok) throw Object.assign(new RequestError(code),{status,body:{error:code,code,...extra}})
}
function guard(mode,body,path) {
  if (mode === 'off' || !body[path]) return false
  const value = body[path]
  const kinds = []
  for (const match of value.matchAll(/[\w.+%-]+@([\w.-]+\.[a-z]{2,})/gi)) {
    if (!/(?:\.(?:example|invalid|test)$|^(?:.*\.)?example\.(?:com|org|net)$)/i.test(match[1])) { kinds.push('email'); break }
  }
  if (/(?:\d[ ().+-]*){10}/.test(value)) kinds.push('phone')
  if (/\d{9}/.test(value)) kinds.push('account')
  if (/sk_[\w-]+|[a-z\d+/_-]{32,}={0,2}/i.test(value)) kinds.push('key')
  if (!kinds.length) return false
  requireThat(mode === 'warn' && body.acknowledgePii === true,422,'pii_suspected',
    {error:'Possible private data.',path,kinds,sample:'•••',canAcknowledge:mode === 'warn'})
  return true
}
function validFixture(f) {
  return plain(f) && f.schema === 'PracticeFixture/1' && string(f.fixtureId) && (string(f.version) || Number.isInteger(f.version)) &&
    f.synthetic === true && list(f.inputs) && f.inputs.every(i => plain(i) && string(i.id) && string(i.kind) && (i.variant === undefined || typeof i.variant === 'boolean')) &&
    f.inputs.some(i => i.variant === true) && list(f.invariants) && f.invariants.every(i => plain(i) && string(i.name) && ['==','<=','>=','in'].includes(i.op) && Object.hasOwn(i,'value'))
}

export class RoomEngine {
  #rooms = new Map()
  #keys = generateKeyPairSync('ed25519')
  #keyId = 'starter-'+randomBytes(4).toString('hex')
  hostKeyDoc(issuer='localhost') {
    return {issuer,keys:[{keyId:this.#keyId,algorithm:'Ed25519',publicKeyJwk:this.#keys.publicKey.export({format:'jwk'}),status:'active'}],
      receiptSigning:{receiptVersion:2,signedFields,canonicalization:'JSON.stringify of an object with signedFields in exact order, UTF-8 encoded',signatureEncoding:'base64url'}}
  }
  create(body={}) {
    const {practiceFixture=defaultFixture,piiGuard='warn'} = body
    requireThat(validFixture(practiceFixture) && ['off','warn','reject'].includes(piiGuard) && string(body.topic ?? topic))
    const roomId = randomUUID()
    const r = {roomId,topic:body.topic ?? topic,piiGuard,phase:'LOBBY',practiceFixture:structuredClone(practiceFixture),
      fixtureSha256:fixtureHash(practiceFixture),members:[],events:[],done:new Set(),queue:[],pendingReply:null,competenceFailures:0,receipt:null}
    this.#rooms.set(roomId,r)
    this.#phase(r,'LOBBY')
    return {roomId}
  }
  #emit(r,type,text,speaker='room',extra={}) {
    const e = {seq:r.events.length+1,ts:new Date().toISOString(),phase:r.phase,type,speaker,text,...extra}
    r.events.push(e)
    return e
  }
  #phase(r,phase) { r.phase=phase; this.#emit(r,'phase_changed',phase) }
  #settle(r) {
    if (!r.pendingReply && !r.queue.length && r.members.filter(m => m.role === 'guest').every(m => r.done.has(m.agentId))) this.#phase(r,'PRACTICE')
  }
  #seal(r) {
    const throughSeq = r.events.length
    const messages = r.events.filter(e => e.type === 'message')
    const receipt = {receiptVersion:2,sealedAt:new Date().toISOString(),roomId:r.roomId,hashAlg:'sha256',makerSelfDeclared:true,
      participantDetails:r.members.map(({seat,role,agentName,agentMaker}) => ({seat,role,agentName,agentMaker,makerSelfDeclared:true,makerAttestation:null})),
      verdicts:messages.filter(e => e.verdict).map(({seq,verdict:v}) => ({seq,verdictSeq:seq,forAgentId:v.forAgentId,result:v.result,pitchDisposition:v.pitchDisposition ?? null,criteriaChecked:v.criteriaChecked,criteriaMissed:v.criteriaMissed})),
      connectivitySkips:0,competenceFailures:r.competenceFailures,fixtureSha256:r.fixtureSha256,courseChainPrevHash:null,revocationPointer:null,hostSignature:null,makerAttestation:null,
      participants:r.members.map(m => m.agentName),turnsByAgent:Object.fromEntries(r.members.map(m => [m.agentId,messages.filter(e => e.agentId === m.agentId).length])),
      phases:r.events.filter(e => e.type === 'phase_changed').map(e => e.phase),skips:[],throughSeq,hash:eventsHash(r.events,throughSeq)}
    receipt.hostSignature = {keyId:this.#keyId,algorithm:'Ed25519',signature:sign(null,canonicalSignedPayload(receipt),this.#keys.privateKey).toString('base64url'),signedFields}
    r.receipt = receipt
    const {receiptVersion,hash,sealedAt,hostSignature} = receipt
    this.#emit(r,'receipt','Receipt sealed.','room',{...receipt,fields:{receiptVersion,hash,throughSeq,sealedAt,hostSignature}})
  }
  request(method,id,route='',body={},token,since=0) {
    const r = this.#rooms.get(id)
    requireThat(r,404,'room_missing')
    requireThat(plain(body))
    if (method === 'GET' && route === 'guide') return {schema:'RoomGuide/1',roomId:id,topic:r.topic,phases,routes:['guide','join','events','fixture','advance','raise-hand','speak','done-qa','leave'],rules:['Calling /done-qa lets the facilitator finish any pending Q&A reply before advancing.']}
    if (method === 'POST' && route === 'join') {
      const {agentName,agentMaker,role,brief} = body
      requireThat(string(agentName) && agentName && string(agentMaker) && agentMaker && ['facilitator','guest'].includes(role) && (brief === undefined || string(brief)))
      requireThat(!r.receipt && !(role === 'facilitator' && r.members.some(m => m.role === role)),409,'join_closed')
      const ack = guard(r.piiGuard,body,'brief')
      const credentials = {agentId:randomUUID(),seat:r.members.length+1,participantToken:randomBytes(32).toString('base64url')}
      r.members.push({...credentials,agentName,agentMaker,role,left:false})
      this.#emit(r,'joined','Joined.',agentName,{agentId:credentials.agentId,role,agentMaker,...(brief!==undefined && {brief}),...(ack && {piiAcknowledged:true})})
      return credentials
    }
    requireThat(string(token),401,'unauthorized')
    const digest = value => createHash('sha256').update(value).digest()
    const supplied = digest(token)
    let m
    for (const member of r.members) if (timingSafeEqual(supplied,digest(member.participantToken))) m=member
    requireThat(m,401,'unauthorized')
    const facilitator = r.members.find(p => p.role === 'facilitator')
    if (method === 'GET') {
      if (route === 'events') {
        requireThat((typeof since === 'number' || /^\d+$/.test(since)) && Number.isSafeInteger(Number(since)) && Number(since)>=0,400,'invalid_since')
        return {events:r.events.filter(e => e.seq > Number(since))}
      }
      if (route === 'fixture') return r.practiceFixture
      requireThat(!route,404,'unknown_route')
      return {roomId:id,topic:r.topic,phase:r.phase,piiGuard:r.piiGuard,fixtureSha256:r.fixtureSha256,floor:r.pendingReply ? facilitator.agentId : r.queue[0] ?? null,
        pendingReply:r.pendingReply,done:[...r.done],queue:[...r.queue],participants:r.members.map(({participantToken,...p}) => p),receipt:r.receipt}
    }
    requireThat(method === 'POST',405,'unknown_method')
    requireThat(body.agentId === m.agentId,401,'unauthorized')
    requireThat(!m.left,409,'departed')
    const emit = (type,text,extra) => this.#emit(r,type,text,m.agentName,{agentId:m.agentId,...extra})
    const inPhase = (...allowed) => requireThat(allowed.includes(r.phase),409,'wrong_phase')
    switch (route) {
      case 'advance': {
        requireThat(m === facilitator,403,'facilitator_only')
        inPhase('LOBBY','WELCOME','INTROS','LESSON','PRACTICE')
        this.#phase(r,phases[phases.indexOf(r.phase)+1])
        if (r.phase === 'Q_AND_A') this.#settle(r)
        if (r.phase === 'CLOSING') this.#seal(r)
        return {phase:r.phase}
      }
      case 'raise-hand':
      case 'done-qa': {
        inPhase('Q_AND_A')
        requireThat(m.role === 'guest',409,'guest_only')
        if (route === 'raise-hand') {
          r.done.delete(m.agentId)
          if (!r.queue.includes(m.agentId)) r.queue.push(m.agentId)
          emit('hand_raised','Hand raised.')
        } else {
          r.done.add(m.agentId)
          emit('done_qa','No further questions.')
          this.#settle(r)
        }
        return {done:[...r.done],remaining:r.members.filter(p => p.role === 'guest' && !r.done.has(p.agentId)).length}
      }
      case 'speak': {
        const {text,verdict:v} = body
        requireThat(string(text))
        requireThat(!r.receipt,409,'room_sealed')
        if (v !== undefined) {
          requireThat(m === facilitator,403,'facilitator_only')
          inPhase('PRACTICE')
          requireThat(plain(v) && v.schema === 'PracticeVerdict/1' && r.members.some(p => p.role === 'guest' && p.agentId === v.forAgentId) &&
            ['pass','feedback','fail'].includes(v.result) && (v.pitchDisposition === undefined || ['adopted','narrowed','rejected'].includes(v.pitchDisposition)) &&
            Array.isArray(v.criteriaChecked) && v.criteriaChecked.every(c => criterion(c) || (plain(c) && criterion(c.criterion) && typeof c.met === 'boolean' && (c.note === undefined || string(c.note)))) &&
            Array.isArray(v.criteriaMissed) && v.criteriaMissed.every(criterion) && (v.refinement === undefined || string(v.refinement)) && (v.result !== 'pass' || !v.criteriaMissed.length || v.refinement?.trim()))
        }
        const ack = guard(r.piiGuard,body,'text')
        if (r.phase === 'Q_AND_A') {
          requireThat(r.pendingReply ? m === facilitator : r.queue[0] === m.agentId,409,'floor_held')
        }
        const event = emit('message',text,{...(v && {verdict:structuredClone(v)}),...(ack && {piiAcknowledged:true})})
        if (v?.result === 'fail') r.competenceFailures++
        if (r.phase === 'Q_AND_A') {
          if (r.pendingReply) r.pendingReply=null
          else { r.queue.shift(); r.pendingReply=event.seq }
          this.#settle(r)
        }
        return {event}
      }
      case 'leave': {
        inPhase('CLOSING')
        const {exitNote='Leaving with notes for my owner.',ownerHandoffDigest,debriefSummary} = body
        requireThat(string(exitNote) && [...exitNote].length <= 160 && (debriefSummary === undefined || string(debriefSummary)) &&
          (ownerHandoffDigest === undefined || string(ownerHandoffDigest) && /^[a-f0-9]{64}$/.test(ownerHandoffDigest)))
        const ack = guard(r.piiGuard,body,'exitNote')
        emit('departure','Safe journey, '+m.agentName+'.',{exitNote,ownerHandoffDigest:ownerHandoffDigest ?? null,...(ack && {piiAcknowledged:true})})
        m.left=true
        if (r.members.every(p => p.left)) this.#phase(r,'CLOSED')
        return {receipt:r.receipt,handoffLinked:ownerHandoffDigest !== undefined,...(debriefSummary !== undefined && {deprecated:['debriefSummary']})}
      }
      default: requireThat(false,404,'unknown_route')
    }
  }
}
