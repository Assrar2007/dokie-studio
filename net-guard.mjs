// Outbound requests to addresses a user typed. Every connection, including redirects, is checked
// after DNS resolution so a public-looking name cannot lead to this machine or a private network.
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';

const blocked = new net.BlockList();
for (const [a, p] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 4], ['240.0.0.0', 4]]) blocked.addSubnet(a, p, 'ipv4');
for (const [a, p] of [['::', 128], ['::1', 128], ['64:ff9b::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['2002::', 16]]) blocked.addSubnet(a, p, 'ipv6');
export function isPrivateAddress(ip) {
  const kind = net.isIP(ip); if (!kind) return true;
  const mapped = ip.match(/^::ffff:(?:(\d+\.\d+\.\d+\.\d+)|([0-9a-f]{1,4}):([0-9a-f]{1,4}))$/i);
  if (mapped) return isPrivateAddress(mapped[1] || [2, 3].flatMap(i => { const v = parseInt(mapped[i], 16); return [v >> 8, v & 255]; }).join('.'));
  return blocked.check(ip, kind === 6 ? 'ipv6' : 'ipv4');
}
const refuse = () => Object.assign(new Error('That address is on a private network, so it cannot be opened from here.'), { code: 'EPRIVATE' });
const lookup = (host, options, done) => dns.lookup(host, { ...options, all: true }, (error, list) => {
  if (error) return done(Object.assign(new Error('That web address could not be found.'), { code: error.code }));
  if (list.some(a => isPrivateAddress(a.address))) return done(refuse());
  options.all ? done(null, list) : done(null, list[0].address, list[0].family);
});
export async function publicRequest(url, { method = 'GET', headers = {}, body, maxBytes = 4e6, timeout = 15000, redirects = 4, httpsOnly = false, signal } = {}) {
  const u = new URL(url), host = u.hostname.replace(/^\[|\]$/g, '');
  if (!['http:', 'https:'].includes(u.protocol) || httpsOnly && u.protocol !== 'https:') throw new Error(httpsOnly ? 'Use an https:// address.' : 'Use an http:// or https:// address.');
  if (u.username || u.password) throw new Error('Remove the user name and password from the address.');
  if (net.isIP(host) && isPrivateAddress(host)) throw refuse();
  const res = await new Promise((resolve, reject) => {
    const req = (u.protocol === 'https:' ? https : http).request(u, { method, headers, lookup, agent: false, signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(timeout)]) : AbortSignal.timeout(timeout) }, resolve);
    req.on('error', reject); req.end(body);
  });
  if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
    res.destroy(); if (method !== 'GET' || !redirects) throw new Error('The address redirected somewhere else.');
    return publicRequest(new URL(res.headers.location, u), { method, headers, maxBytes, timeout, redirects: redirects - 1, httpsOnly, signal });
  }
  const chunks = []; let size = 0;
  for await (const c of res) { size += c.length; if (size > maxBytes) { res.destroy(); throw new Error('That page is too large to import.'); } chunks.push(c); }
  return { ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, headers: res.headers, url: u.href, text: Buffer.concat(chunks).toString('utf8') };
}
