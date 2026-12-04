const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID, createHash, timingSafeEqual } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const photos = path.join(root, 'auction');
const build = path.join(root, 'build');
const data = path.join(root, '.auction-state.json');
const { createStore, loadPassword } = require('./store.cjs');
const deployment = path.join(root, 'auction-hosting.json');
const hosting = fs.existsSync(deployment) ? JSON.parse(fs.readFileSync(deployment, 'utf8')) : null;
const store = createStore(data, hosting);
const increments = [1, 5, 10, 20];
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.svg': 'image/svg+xml',
};
const imageExtensions = ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif'];
const ordered = entries => entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
const moneyLimit = 100000000;

function catalogue() {
  return ordered(fs.readdirSync(photos, { withFileTypes: true })).filter(entry =>
    entry.isDirectory() && !entry.name.startsWith('.') && !Object.hasOwn(Object.prototype, entry.name)
  ).map(folder => {
    const files = ordered(fs.readdirSync(path.join(photos, folder.name), { withFileTypes: true }));
    const images = files.filter(file => file.isFile() && imageExtensions.includes(path.extname(file.name).toLowerCase()));
    if (!images.length) return null;
    const settings = files.some(file => file.isFile() && file.name === 'item.json')
      ? JSON.parse(fs.readFileSync(path.join(photos, folder.name, 'item.json'), 'utf8').replace(/^\uFEFF/, ''))
      : {};
    const startingPrice = settings.startingPrice ?? 1;
    if (!Number.isSafeInteger(startingPrice) || startingPrice < 0 || startingPrice > moneyLimit) {
      throw new Error(folder.name + ' requires a whole-dollar startingPrice between 0 and ' + moneyLimit);
    }
    return {
      id: folder.name,
      title: settings.title || folder.name.replace(/[_-]+/g, ' ').replace(/^./, letter => letter.toUpperCase()),
      description: settings.description || '',
      startingPrice,
      images: images.map(file => '/auction-photos/' + encodeURIComponent(folder.name) + '/' + encodeURIComponent(file.name)),
    };
  }).filter(Boolean);
}

function openRound(item) {
  return { itemId: item.id, startingPrice: item.startingPrice, skips: [], bidder: null, amount: null, revision: 0 };
}

function advance(next, lots) {
  const { itemId, bidder, amount } = next.round;
  next.results[itemId] = { winner: bidder ? next.sessions[bidder].name : null, amount };
  next.index++;
  const following = lots.find(item => item.id === next.lotIds[next.index]);
  next.round = following ? openRound(following) : null;
  if (!following) next.mode = 'finished';
}

function json(response, status, payload, headers = {}) {
  response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers });
  response.end(JSON.stringify(payload));
}

function reject(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

async function readBody(request) {
  if (request.headers['content-type'] !== 'application/json') reject('Expected JSON.', 415);
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 4096) reject('Request too large.', 413);
  }
  try {
    const parsed = JSON.parse(body);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {}
  reject('Invalid request.');
}

function activeSession(state, id, now = Date.now()) {
  const session = state.sessions[id];
  return session && !session.revoked && (session.expiresAt ?? Infinity) > now ? session : null;
}

function sessionCookie(id, maxAge) {
  return 'auction_session=' + id + '; Path=/api/auction; HttpOnly; SameSite=Strict; Max-Age=' + maxAge + (hosting ? '; Secure' : '');
}

function onlineBidders(state, now) {
  return Object.entries(state.sessions).filter(([, session]) =>
    !session.admin && !session.revoked && session.expiresAt > now && now - session.lastSeen < 30000
  ).map(([id]) => id);
}

function everyoneSkipped(state, now) {
  const online = onlineBidders(state, now);
  return online.length > 0 && online.every(id => state.round.skips.includes(id));
}

function publicState(state, lots, id, now) {
  const session = activeSession(state, id);
  const round = state.round;
  const online = onlineBidders(state, now);
  return {
    lots, mode: state.mode, saleVersion: state.saleVersion ?? 0,
    showFinishedReset: state.showFinishedReset ?? true,
    session: session ? { name: session.name, admin: session.admin } : null, results: state.results,
    online: online.length,
    round: round && {
      itemId: round.itemId, startingPrice: round.startingPrice, amount: round.amount,
      leader: round.bidder ? state.sessions[round.bidder].name : null,
      leading: round.bidder === id, revision: round.revision,
      skipped: round.skips.includes(id), skipCount: online.filter(bidder => round.skips.includes(bidder)).length,
    },
  };
}

function mutations(next, body, id, lots, now) {
  const session = activeSession(next, id);
  if (!session) reject('Join the auction first.', 401);
  if ((body.saleVersion ?? 0) !== (next.saleVersion ?? 0)) {
    reject('The auction was reset. Refresh the lot and try again.', 409);
  }
  const round = next.round;
  if (session.admin) {
    if (body.action === 'setResetVisibility' && typeof body.visible === 'boolean') {
      next.showFinishedReset = body.visible;
    } else if (body.action === 'reset' && next.mode !== 'preview') {
      next.mode = 'preview';
      next.saleVersion = (next.saleVersion ?? 0) + 1;
      next.lotIds = [];
      next.index = 0;
      next.round = null;
      next.results = {};
    } else if (body.action === 'open' && next.mode === 'preview' && lots.length) {
      next.lotIds = lots.map(item => item.id);
      next.mode = 'live';
      next.round = openRound(lots[0]);
    } else if (body.action === 'pause' && next.mode === 'live') {
      next.mode = 'paused';
    } else if (body.action === 'resume' && next.mode === 'paused') {
      next.mode = 'live';
    } else if (body.action === 'next' && round && body.itemId === round.itemId) {
      advance(next, lots);
    } else {
      reject('That auction control is unavailable.', 409);
    }
  } else {
    if (next.mode !== 'live' || body.itemId !== round?.itemId) reject('This lot is closed or bidding is locked.', 409);
    if (body.revision !== round.revision) reject('The price changed. Review the new price and try again.', 409);
    if (body.action === 'bid' && increments.includes(body.increment)) {
      round.amount = (round.amount ?? round.startingPrice) + body.increment;
      round.bidder = id;
      round.skips = [];
      round.revision++;
    } else if (body.action === 'skip') {
      if (!round.skips.includes(id)) round.skips.push(id);
      if (everyoneSkipped(next, now)) advance(next, lots);
    } else {
      reject('Invalid bid or skip.');
    }
  }
}

function sendFile(response, filename) {
  if (!fs.existsSync(filename) || !fs.statSync(filename).isFile()) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {
    'Content-Type': types[path.extname(filename).toLowerCase()] || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
  });
  fs.createReadStream(filename).pipe(response);
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const id = request.headers.cookie?.match(/(?:^|;\s*)auction_session=([a-f0-9-]{36})(?:;|$)/)?.[1];
    if (url.pathname.startsWith('/api/auction/')) {
      const endpoint = url.pathname.slice('/api/auction/'.length);
      const reading = request.method === 'GET' && endpoint === 'state';
      if (!reading && (request.method !== 'POST' || !['join', 'leave', 'action'].includes(endpoint))) {
        reject('Unknown endpoint.', 404);
      }
      const body = reading ? null : await readBody(request);
      const lots = catalogue();
      const now = Date.now();
      const newId = endpoint === 'join' ? randomUUID() : null;
      const result = await store.run(state => {
        const session = activeSession(state, id, now);
        let changed = false;
        let viewer = id;
        let cookie;
        if (session && endpoint !== 'leave' && (!session.lastSeen || now - session.lastSeen >= 8000)) {
          session.lastSeen = now;
          session.expiresAt ??= now + 604800000;
          changed = true;
        }
        if (endpoint === 'join') {
          if (session) reject('You already joined this browser session.', 409);
          const name = typeof body.name === 'string' ? body.name.trim() : '';
          if (!name || name.length > 40) reject('Enter a name of 1–40 characters.');
          const admin = typeof body.password === 'string' && body.password.length > 0;
          const digest = value => createHash('sha256').update(value).digest();
          if (admin && !timingSafeEqual(digest(body.password), digest(adminPassword))) reject('Incorrect auctioneer password.', 403);
          for (const [key, previous] of Object.entries(state.sessions)) {
            if (key !== state.round?.bidder && (previous.revoked || previous.expiresAt <= now)) delete state.sessions[key];
          }
          state.sessions[newId] = { name, admin, lastSeen: now, expiresAt: now + 604800000 };
          viewer = newId;
          cookie = sessionCookie(newId, 604800);
          changed = true;
        } else if (endpoint === 'leave') {
          if (session) {
            if (state.round?.bidder === id) session.revoked = true;
            else delete state.sessions[id];
            changed = true;
          }
          viewer = undefined;
          cookie = sessionCookie('', 0);
        } else if (endpoint === 'action') {
          mutations(state, body, id, lots, now);
          changed = true;
        }
        if (state.mode === 'live' && everyoneSkipped(state, now)) {
          advance(state, lots);
          changed = true;
        }
        return { changed, payload: publicState(state, lots, viewer, now), cookie };
      });
      return json(response, 200, result.payload, result.cookie ? { 'Set-Cookie': result.cookie } : {});
    }

    if (request.method !== 'GET') reject('Unknown endpoint.', 404);
    if (url.pathname.startsWith('/auction-photos/')) {
      const valid = catalogue().some(item => item.images.includes(url.pathname));
      if (!valid) return response.writeHead(404).end();
      return sendFile(response, path.join(photos, ...url.pathname.split('/').slice(2).map(decodeURIComponent)));
    }
    const filename = path.resolve(build, '.' + decodeURIComponent(url.pathname));
    if (filename !== build && !filename.startsWith(build + path.sep)) return response.writeHead(404).end();
    return sendFile(response, path.extname(filename) ? filename : path.join(build, 'index.html'));
  } catch (error) {
    if (!error.status) console.error(error);
    json(response, error.status || 500, { error: error.status ? error.message : 'Auction unavailable. Check the server console.' });
  }
});

const port = Number(process.env.PORT || 3000);
let adminPassword;
loadPassword(hosting).then(password => {
  adminPassword = password;
  server.listen(port, hosting ? '0.0.0.0' : process.env.HOST || 'localhost', () => {
    if (hosting) return console.log('Auction is listening on port ' + server.address().port);
    console.log('Auction: http://localhost:' + server.address().port + '/auction');
    if (!process.env.AUCTION_ADMIN_PASSWORD) console.log('Auctioneer password: ' + adminPassword);
  });
}).catch(error => {
  console.error('Could not start the auction:', error.name, error.message);
  process.exitCode = 1;
});
