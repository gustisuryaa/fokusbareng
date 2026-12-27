import { it, expect } from 'vitest'
import { exercise } from '../scripts/e2e-sjk.mjs'

function simulation(fault) {
  const events = []
  const users = new Map()
  let stopped, restarted
  function compose(command, ...args) {
    if (command === 'port') return fault === 'stan' ? '127.0.0.1:8080' :
      restarted === 'web' ? '127.0.0.1:56002' : '127.0.0.1:56001'
    if (command === 'ps') return stopped
    if (command === 'exec') return fault === 'lost-db' ? '0' : '2'
    const service = args.at(-1)
    events.push(command + ' ' + service)
    if (command === 'stop') stopped = service
    else if (command === 'start') {
      restarted = service
      stopped = undefined
    } else throw Error(command)
  }
  async function request(url, options) {
    const { pathname, searchParams, port } = new URL(url)
    expect(port).toBe(restarted === 'web' ? '56002' : '56001')
    if (stopped === 'web' && fault !== 'web-alive') {
      throw new TypeError('fetch failed', {cause:{code:fault === 'dns' ? 'ENOTFOUND' : 'ECONNREFUSED'}})
    }
    if (pathname === '/') return new Response('<div id="app"></div>')
    if (pathname === '/api/health') return Response.json({status:'ok'})
    if (pathname === '/api/ready') return stopped === 'db' && fault !== 'green'
      ? Response.json({status:'unavailable'}, {status:503}) : Response.json({status:'ready'})
    if (stopped === 'db') return Response.json({error:{code:'database-unavailable'}}, {status:503})
    const action = searchParams.get('aksi')
    const params = JSON.parse(options.body)
    if (action === 'sesi' && !options.headers.Cookie) return Response.json({data:null})
    if (action === 'daftar' || action === 'masuk') {
      if (action === 'daftar') users.set(params.email, {uid:String(users.size),name:params.name})
      const account = users.get(params.email)
      return Response.json({data:account}, {headers:{'Set-Cookie':'PHPSESSID=' + account.uid + '; HttpOnly'}})
    }
    const account = [...users.values()].find(u => 'PHPSESSID=' + u.uid === options.headers.Cookie)
    const history = {room:{outcome:account.uid === '0' ? 'win' : 'loss', at:1}}
    if (fault === 'changed' && restarted === 'db') history.room.at++
    const data = {sesi:account, profil_saya:{name:account.name,duelPoints:0},
      buat_room:'room', ambil_room:{invitePin:'012345'}, buka_room:'guest_lobby', riwayat_saya:history}
    return Response.json({data:data[action] ?? null})
  }
  return {events, run:() => exercise({compose, request, log:() => {}})}
}

it('memulihkan db sebelum web, lalu menggunakan port baru', async () => {
  const sim = simulation()
  await sim.run()
  expect(sim.events).toEqual(['stop db','start db','stop web','start web'])
})
it.each(['stan','green','changed','web-alive','lost-db','dns'])('menolak hasil SJK palsu %s', async fault => {
  const sim = simulation(fault)
  await expect(sim.run()).rejects.toThrow()
  if (fault === 'stan') expect(sim.events).toEqual([])
  else expect(sim.events.at(-1)).toBe(['green','changed'].includes(fault) ? 'start db' : 'start web')
})
