// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors

import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

export function validate(s,v,root=s) {
  if (s.$ref) return validate(root.$defs[s.$ref.split('/').pop()],v,root)
  const matches = t => t === 'array' ? Array.isArray(v) : t === 'null' ? v === null : t === 'integer' ? Number.isInteger(v) :
    t === 'object' ? v !== null && typeof v === 'object' && !Array.isArray(v) : typeof v === t
  const equal = (a,b) => { try { assert.deepEqual(a,b); return true } catch { return false } }
  if (s.type && ![s.type].flat().some(matches)) return false
  if (s.enum && !s.enum.some(e => equal(e,v)) || 'const' in s && !equal(s.const,v)) return false
  if (s.oneOf && s.oneOf.filter(sub => validate(sub,v,root)).length !== 1) return false
  if (typeof v === 'string' && (s.pattern && !new RegExp(s.pattern).test(v) || [...v].length > s.maxLength)) return false
  if (Array.isArray(v) && (v.length < s.minItems || v.length > s.maxItems || s.items && !v.every(x => validate(s.items,x,root)) || s.contains && !v.some(x => validate(s.contains,x,root)))) return false
  if (matches('object')) {
    if (s.required?.some(k => !Object.hasOwn(v,k))) return false
    for (const [k,x] of Object.entries(v)) {
      if (Object.hasOwn(s.properties ?? {},k)) { if (!validate(s.properties[k],x,root)) return false }
      else if (s.additionalProperties === false) return false
    }
  }
  return true
}
export const conforms = (name,v) => validate(JSON.parse(readFileSync(new URL('../schemas/'+name+'.schema.json',import.meta.url))),v)
