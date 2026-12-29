const http = require('node:http');

const port = Number(process.env.WEBHOOK_PROXY_PORT || 3001);
const upstream = process.env.WEBHOOK_UPSTREAM || 'http://127.0.0.1:3000';

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (!/^\/webhook(?:\/[A-F0-9]{8})?$/.test(url.pathname) || !['GET', 'POST'].includes(req.method)) {
    res.writeHead(404); return res.end('Not found');
  }
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 65536) { res.writeHead(413); return res.end('Too large'); }
      chunks.push(chunk);
    }
    const headers = {};
    if (req.headers['x-hub-signature-256']) headers['x-hub-signature-256'] = req.headers['x-hub-signature-256'];
    if (req.headers['content-type']) headers['content-type'] = req.headers['content-type'];
    const response = await fetch(new URL(url.pathname + url.search, upstream), {
      method: req.method,
      headers,
      body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
    });
    res.writeHead(response.status, { 'content-type': response.headers.get('content-type') || 'text/plain' });
    res.end(Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error('Falha no proxy de webhook:', error.message);
    if (!res.headersSent) res.writeHead(502);
    res.end('Bad gateway');
  }
}).listen(port, '127.0.0.1', () => console.log(`Proxy de webhook em http://127.0.0.1:${port}`));

