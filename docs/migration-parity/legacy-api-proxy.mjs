import { request as httpRequest } from 'node:http';

export function proxyApiRequest(request, response, backendOrigin) {
  const upstream = httpRequest(new URL(request.url, backendOrigin), {
    method: request.method,
    headers: { ...request.headers, host: backendOrigin.host }
  }, upstreamResponse => {
    response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
    upstreamResponse.pipe(response);
  });
  upstream.on('error', error => {
    if (response.headersSent) return response.destroy(error);
    response.writeHead(502, { 'content-type':'text/plain; charset=utf-8' });
    response.end(`API de demonstração indisponível: ${error.message}`);
  });
  request.pipe(upstream);
}
