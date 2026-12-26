// Shared Redis cache for public JSON feeds. Keep timestamps, errors and private requests out.
const { createHash } = require('node:crypto');

let client;
let connecting;
let retryAfter = 0;
const commandTimeout = 350;

function bounded(operation) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Redis cache timeout')), commandTimeout);
  });
  return Promise.race([operation, timeout]).finally(() => clearTimeout(timer));
}

async function redisConnection() {
  const url = process.env.REDIS_URL;
  if (!url || Date.now() < retryAfter) return null;
  if (client?.isReady) return client;
  if (!connecting) {
    connecting = (async () => {
      try {
        const { createClient } = require('redis');
        client = createClient({
          url,
          disableOfflineQueue: true,
          socket: { connectTimeout: commandTimeout, reconnectStrategy: false },
        });
        client.on('error', () => { retryAfter = Date.now() + 15000; });
        await bounded(client.connect());
        return client;
      } catch {
        if (client?.isOpen) client.destroy();
        client = undefined;
        retryAfter = Date.now() + 15000;
        return null;
      }
    })();
  }
  try {
    return await connecting;
  } finally {
    connecting = undefined;
  }
}

function cacheKey(name, query) {
  const pairs = Object.entries(query ?? {}).sort(([a], [b]) => a.localeCompare(b));
  const digest = createHash('sha256').update(JSON.stringify(pairs)).digest('hex');
  return `orbit:v1:${name}:${digest}`;
}

function cachePublic(name, handler) {
  return async function cachedHandler(req, res) {
    if (!process.env.REDIS_URL || req.method !== 'GET' || req.headers?.authorization || req.headers?.cookie) {
      return handler(req, res);
    }
    const redis = await redisConnection();
    if (!redis) return handler(req, res);

    const key = cacheKey(name, req.query);
    try {
      const raw = await bounded(redis.get(key));
      if (raw) {
        const entry = JSON.parse(raw);
        const remaining = Math.ceil((entry.expires - Date.now()) / 1000);
        if (remaining > 0 && entry.payload && entry.control) {
          res.setHeader('Cache-Control', entry.control.replace(/s-maxage=\d+/, 's-maxage=' + remaining));
          res.setHeader('X-Orbit-Cache', 'HIT');
          return res.status(200).json(entry.payload);
        }
      }
    } catch {
      retryAfter = Date.now() + 15000;
      return handler(req, res);
    }

    const sendJson = res.json;
    let pendingWrite;
    res.json = function json(payload) {
      const control = String(res.getHeader('Cache-Control') ?? '');
      const ttl = Number(/\bs-maxage=(\d+)/.exec(control)?.[1]);
      if (res.statusCode !== 200 || res.getHeader('Set-Cookie') || !/^public\b/.test(control) || !ttl) {
        return sendJson.call(res, payload);
      }
      const value = JSON.stringify({ payload, control, expires: Date.now() + ttl * 1000 });
      if (Buffer.byteLength(value) > 1024 * 1024) return sendJson.call(res, payload);
      pendingWrite = bounded(redis.set(key, value, { EX: ttl })).then(
        () => res.setHeader('X-Orbit-Cache', 'MISS'),
        () => { retryAfter = Date.now() + 15000; },
      ).then(() => sendJson.call(res, payload));
      return res;
    };
    try {
      const response = await handler(req, res);
      return pendingWrite ? await pendingWrite : response;
    } finally {
      res.json = sendJson;
    }
  };
}

module.exports = { cachePublic };
