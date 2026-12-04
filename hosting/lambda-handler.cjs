require('./server/auction.cjs');

exports.handler = async (event, context) => {
  context.callbackWaitsForEmptyEventLoop = false;
  const route = event.rawPath;
  const method = event.requestContext.http.method;
  if (!/^\/api\/auction\/(state|join|leave|action)\/?$/.test(route)) {
    return { statusCode: 404, body: 'Not found' };
  }
  const origin = event.headers?.origin;
  if (method === 'POST' && origin && origin !== process.env.AUCTION_ORIGIN) {
    return {
      statusCode: 403,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: 'Invalid auction origin.' }),
    };
  }
  const headers = { 'content-type': event.headers?.['content-type'] || 'application/json' };
  if (event.cookies?.length) headers.cookie = event.cookies.join('; ');
  const body = method === 'POST'
    ? Buffer.from(event.body || '', event.isBase64Encoded ? 'base64' : 'utf8')
    : undefined;

  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch('http://127.0.0.1:3000' + route.replace(/\/$/, ''), {
        method, headers, body, signal: AbortSignal.timeout(7000),
      });
      return {
        statusCode: response.status,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
        cookies: response.headers.getSetCookie(),
        body: await response.text(),
      };
    } catch (error) {
      if (error.cause?.code !== 'ECONNREFUSED' || attempt >= 60) throw error;
      await new Promise(resolve => setTimeout(resolve, 50));
    }
  }
};
