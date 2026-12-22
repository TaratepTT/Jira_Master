import net from 'node:net'
import type { Request, Response, NextFunction } from 'express'

// The real client address. Render sits behind Cloudflare plus its own proxies, and the number of hops is
// not documented, so counting them with "trust proxy" can yield a proxy's address. Cloudflare writes the
// visitor's address into CF-Connecting-IP itself (a value sent by the client is replaced), so on Render that
// header is used. Anywhere else the header could be forged, so it is ignored.
//   CLIENT_IP_HEADER=x-real-ip   use another header, when hosted behind a proxy that sets one
export function clientIp(req: Request): string {
  const header = process.env.CLIENT_IP_HEADER || (process.env.RENDER ? 'cf-connecting-ip' : '')
  const given = header ? String(req.headers[header.toLowerCase()] ?? '').trim() : ''
  const ip = net.isIP(given) ? given : (req.ip || req.socket.remoteAddress || '')
  return ip.replace(/^::ffff:/, '')
}

/** Makes req.ip the real client address for everything after it: rate limits, access log, audit log */
export function realClientIp(req: Request, _res: Response, next: NextFunction): void {
  Object.defineProperty(req, 'ip', { value: clientIp(req), configurable: true, enumerable: true })
  next()
}
