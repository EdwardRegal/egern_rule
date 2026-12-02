/**
 * Egern 脚本：在浏览器打开 NodeSeek 时自动跳转到 NS Connect (nsconnect://)
 * 支持帖子详情、用户主页、搜索及首页唤醒，并自动过滤 API/静态资源/Cloudflare 请求
 */

/**
 * 将请求头键名统一转为小写，兼容不同大小写格式
 * @param {Record<string, string>} headers
 * @returns {Record<string, string>}
 */
function normalizeHeaders(headers) {
  const result = {};
  for (const key of Object.keys(headers)) {
    result[key.toLowerCase()] = String(headers[key]);
  }
  return result;
}

/**
 * 使用正则安全解析 URL，避免部分运行时缺少完整 WHATWG URL 实现
 * @param {string} rawUrl
 */
function parseUrl(rawUrl) {
  const match = rawUrl.match(/^https?:\/\/([^/?#]+)(\/[^?#]*)?(\?[^#]*)?(#.*)?$/i);
  if (!match) return null;
  return {
    host: match[1].toLowerCase(),
    pathname: match[2] || '/',
    search: match[3] || '',
    hash: match[4] || '',
  };
}

/**
 * 从查询字符串中读取指定参数值
 * @param {string} search
 * @param {string} name
 * @returns {string}
 */
function getQueryParam(search, name) {
  if (!search) return '';
  const regex = new RegExp(`[?&]${name}=([^&#]*)`);
  const match = search.match(regex);
  if (!match) return '';
  try {
    return decodeURIComponent(match[1].replace(/\+/g, ' '));
  } catch {
    return match[1];
  }
}

/**
 * 将 NodeSeek 网页地址映射为 nsconnect:// Deep Link
 * @param {{ host: string, pathname: string, search: string, hash: string }} parsed
 * @returns {string}
 */
function buildNsConnectUrl(parsed) {
  const { pathname, search, hash } = parsed;

  // 1. 帖子详情页：/post-893437-1 或 /post-893437
  const postMatch = pathname.match(/^\/post-(\d+)(?:-(\d+))?\/?$/);
  if (postMatch) {
    const postId = postMatch[1];
    const page = postMatch[2] || '1';
    const floorMatch = hash.match(/^#(\d+)$/);
    const floorQuery = floorMatch ? `?floor=${floorMatch[1]}` : '';
    return `nsconnect://post/${postId}-${page}${floorQuery}`;
  }

  // 2. 用户主页：/space/12345
  const userMatch = pathname.match(/^\/space\/(\d+)\/?$/);
  if (userMatch) {
    return `nsconnect://user/${userMatch[1]}`;
  }

  // 3. 搜索页：/search?q=xxx
  if (pathname === '/search' || pathname === '/search/') {
    const q = getQueryParam(search, 'q').trim();
    if (q) {
      const scope = getQueryParam(search, 'scope');
      const scopeQuery = scope === 'user' ? '&scope=user' : '';
      return `nsconnect://search?q=${encodeURIComponent(q)}${scopeQuery}`;
    }
  }

  // 4. 首页及其他常规浏览页面直接唤醒 NS Connect
  return 'nsconnect://';
}

export default async function (ctx) {
  const req = ctx.request || {};
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    return;
  }

  const url = req.url || '';
  const headers = normalizeHeaders(req.headers || {});

  // 仅拦截浏览器页面 HTML 导航请求，避免误伤静态资源、API 及原生 App 请求
  const accept = headers['accept'] || '';
  if (!accept.includes('text/html')) {
    return;
  }

  // 若存在 Sec-Fetch-Dest，仅处理顶层 document 导航（放行 iframe / 验证页等子请求）
  const fetchDest = headers['sec-fetch-dest'];
  if (fetchDest && fetchDest !== 'document') {
    return;
  }

  const parsed = parseUrl(url);
  if (!parsed) {
    return;
  }

  // 排除 API、Cloudflare 验证、静态资源及登录路径
  const { pathname } = parsed;
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/cdn-cgi/') ||
    pathname.startsWith('/static/') ||
    pathname === '/signIn.html' ||
    pathname === '/login'
  ) {
    return;
  }

  const target = buildNsConnectUrl(parsed);
  console.log(`[NS Connect] 跳转: ${url} -> ${target}`);

  return {
    response: {
      status: 302,
      headers: {
        Location: target,
        'Cache-Control': 'no-store',
      },
      body: '',
    },
  };
}
