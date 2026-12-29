// Lets the screens run in a browser on this computer, on the made-up records of `npm run demo` (port 4710). Never part of the phone app.
const http = require('node:http')
module.exports = next => (req, res, done) => {
  if (!/^\/(api|files)\//.test(req.url)) return next(req, res, done)
  const to = http.request({ host: '127.0.0.1', port: 4710, path: req.url, method: req.method, headers: { ...req.headers, host: 'localhost:4710' } }, r => { res.writeHead(r.statusCode, r.headers); r.pipe(res) })
  to.on('error', () => { res.writeHead(502); res.end('{"error":"Start npm run demo first"}') }); req.pipe(to)
}
