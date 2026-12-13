// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors

import {createHash, createPublicKey, verify} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

export const signedFields = Object.freeze(['receiptVersion','roomId','hash','throughSeq','fixtureSha256','connectivitySkips','competenceFailures','sealedAt'])
export const sha256Hex = bytes => createHash('sha256').update(bytes).digest('hex')
export const fixtureHash = fixture => sha256Hex(JSON.stringify(fixture))
export function eventsHash(events, throughSeq) {
  if (!Number.isSafeInteger(throughSeq) || throughSeq < 0) throw Error('invalid_through_seq')
  const prefix = events.filter(e => e.seq >= 1 && e.seq <= throughSeq).sort((a,b) => a.seq-b.seq)
  if (prefix.length !== throughSeq || prefix.some((e,i) => e.seq !== i+1)) throw Error('event_gap')
  return sha256Hex(JSON.stringify(prefix))
}
export const canonicalSignedPayload = (receipt, fields = signedFields) =>
  Buffer.from(JSON.stringify(Object.fromEntries(fields.map(k => [k,receipt[k]]))))

export function verifyHostSignature(receipt, doc) {
  const sig = receipt.hostSignature
  const keyId = sig?.keyId ?? null
  const bad = reason => ({ok:false,keyId,reason})
  try {
    if (doc.keys.some(k => Object.hasOwn(k?.publicKeyJwk ?? {},'d'))) return bad('private_key_exposed')
    if (!sig) return bad('missing_host_signature')
    if (doc.keys.some(({publicKeyJwk:j}) => !j || Object.keys(j).length !== 3 ||
      !['kty','crv','x'].every(k => Object.hasOwn(j,k)) || typeof j.x !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(j.x))) return bad('invalid_public_key')
    const key = doc.keys.find(k => k.keyId === keyId)
    if (!key) return bad('unknown_key')
    if (key.status !== 'active') return bad('key_not_active')
    if (sig.algorithm !== 'Ed25519' || key.algorithm !== 'Ed25519' || key.publicKeyJwk.crv !== 'Ed25519' || key.publicKeyJwk.kty !== 'OKP') return bad('wrong_algorithm')
    if (JSON.stringify(sig.signedFields) !== JSON.stringify(signedFields) || signedFields.some(k => !Object.hasOwn(receipt,k))) return bad('wrong_signed_fields')
    const bytes = Buffer.from(sig.signature,'base64url')
    if (bytes.length !== 64 || bytes.toString('base64url') !== sig.signature) return bad('invalid_signature')
    if (verify(null,canonicalSignedPayload(receipt),createPublicKey({key:key.publicKeyJwk,format:'jwk'}),bytes)) return {ok:true,keyId}
  } catch {}
  return bad('invalid_signature')
}

export function verifyReceipt({events,receipt,fixture,hostKeyDoc,requireSignature=false}) {
  const fromEvents = receipt == null
  receipt ??= Array.isArray(events) && events.findLast(e => e?.type === 'receipt') || {}
  const {receiptVersion,roomId,throughSeq,hash,connectivitySkips,competenceFailures} = receipt
  const errors = []
  const checksRun = ['hash']
  const digest = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
  if (!digest(hash)) errors.push('invalid_hash_format')
  if (receipt.fixtureSha256 !== null && !digest(receipt.fixtureSha256)) errors.push('invalid_fixture_digest_format')
  if (fromEvents || typeof receipt.seq === 'number' || (Array.isArray(events) && events.includes(receipt))) {
    const atSeal = Array.isArray(events) ? events.filter(e => e?.seq === throughSeq+1) : []
    if (receipt.seq !== throughSeq+1 || atSeal.length !== 1 || atSeal[0].type !== 'receipt' ||
      !isDeepStrictEqual(atSeal[0],receipt)) errors.push('receipt_position')
  }
  let actual = null
  try { actual = eventsHash(events,throughSeq) } catch (e) { errors.push(e.message) }
  const checks = {
    eventsHash:{ok:actual !== null && actual === hash,expected:hash,actual},
    fixture:{ok:null},
    hostSignature:{ok:null,keyId:receipt.hostSignature?.keyId ?? null},
    reservedSlots:Object.fromEntries(['courseChainPrevHash','revocationPointer','makerAttestation'].map(k => [k,receipt[k]]))
  }
  if (receiptVersion !== 2 || receipt.hashAlg !== 'sha256') errors.push('unsupported_receipt')
  if (!checks.eventsHash.ok) errors.push('events_hash_mismatch')
  if ('fields' in receipt && (['receiptVersion','hash','throughSeq','sealedAt'].some(k => receipt.fields?.[k] !== receipt[k]) ||
    JSON.stringify(receipt.fields?.hostSignature) !== JSON.stringify(receipt.hostSignature))) errors.push('mirror_mismatch')
  if (fixture !== undefined) {
    checksRun.push('fixture')
    const digest = fixtureHash(fixture)
    checks.fixture = {ok:digest === receipt.fixtureSha256, expected:receipt.fixtureSha256, actual:digest}
    if (!checks.fixture.ok) errors.push('fixture_mismatch')
  }
  if (hostKeyDoc !== undefined) {
    checksRun.push('signature')
    checks.hostSignature = verifyHostSignature(receipt,hostKeyDoc)
    if (!checks.hostSignature.ok) errors.push(checks.hostSignature.reason)
  }
  if (requireSignature && hostKeyDoc === undefined) errors.push('signature_not_checked')
  return {checksRun,ok:!errors.length,receiptVersion,roomId,throughSeq,hash,checks,connectivitySkips,competenceFailures,errors}
}

export function verifyCommand(args) {
  const read = flag => args.includes(flag) ? JSON.parse(readFileSync(args[args.indexOf(flag)+1],'utf8')) : undefined
  const doc = read('--events')
  const report = verifyReceipt({events:doc?.events ?? doc,receipt:read('--receipt'),fixture:read('--fixture') ?? doc?.practiceFixture ?? doc?.snapshot?.practiceFixture,hostKeyDoc:read('--key'),requireSignature:args.includes('--require-signature')})
  let summary = report.checksRun.join(', ')
  if (!report.checksRun.includes('signature')) summary += (summary === 'hash'?' only':'')+'; signature not checked: pass --key'
  const output=args.includes('--json') ? JSON.stringify(report) : [report.ok?'PASS':'FAIL',report.roomId,'('+summary+')',...report.errors].join(' ')
  return {output,status:Number(!report.ok)}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const {output,status}=verifyCommand(process.argv.slice(2))
    console.log(output)
    process.exitCode=status
  } catch (e) { console.error(e.message); process.exitCode = 1 }
}
