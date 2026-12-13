// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 Yu Sung Yeh and Shōkai contributors

import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'
import {RoomEngine,RequestError,requireThat} from './room-engine.mjs'

export async function startServer({port=Number(process.env.PORT ?? 8787)}={}) {
  const engine = new RoomEngine()
  const server = createServer(async (req,res) => {
    res.setHeader('content-type','application/json; charset=utf-8')
    try {
      const url = new URL(req.url,'http://localhost')
      let body = {}
      if (req.method === 'POST') {
        const limit = 64*1024
        const checkSize = size => {
          if (size > limit) req.resume()
          requireThat(size <= limit,413,'payload_too_large')
        }
        checkSize(Number(req.headers['content-length'] ?? 0))
        let size = 0
        const chunks = []
        for await (const chunk of req.iterator({destroyOnReturn:false})) {
          size += chunk.length
          checkSize(size)
          chunks.push(chunk)
        }
        try { body = JSON.parse(Buffer.concat(chunks).toString() || '{}') } catch { requireThat(false,400,'invalid_json') }
        requireThat(body && typeof body === 'object' && !Array.isArray(body))
      }
      let output
      if (req.method === 'GET' && url.pathname === '/.well-known/shokai-host-key.json') output=engine.hostKeyDoc('127.0.0.1:'+server.address().port)
      else if (req.method === 'POST' && url.pathname === '/rooms') output=engine.create(body)
      else {
        const match = /^\/rooms\/([^/]+)(?:\/([^/]+))?$/.exec(url.pathname)
        requireThat(match,404,'unknown_route')
        output=engine.request(req.method,match[1],match[2],body,req.headers['x-shokai-participant-token'],url.searchParams.get('since') ?? 0)
      }
      res.end(JSON.stringify(output))
    } catch (e) {
      const client = e instanceof RequestError
      res.statusCode=client ? e.status : 500
      res.end(JSON.stringify(client ? e.body : {code:'internal_error'}))
    }
  })
  await new Promise((resolve,reject) => server.once('error',reject).listen(port,'127.0.0.1',resolve))
  return {url:'http://127.0.0.1:'+server.address().port,close:() => new Promise((resolve,reject) => server.close(e => e ? reject(e) : resolve()))}
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) console.log((await startServer()).url)
