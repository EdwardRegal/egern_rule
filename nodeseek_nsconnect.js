/**
 * Egern 脚本：在浏览器打开 NodeSeek 时自动跳转到 NS Connect (nsconnect://)
 * 参照 TgRedirect.js 使用 302 Location 实现毫秒级唤醒，并精确放行 NS Connect 客户端自身请求、API、静态资源及 Cloudflare 验证
 */

/**
 * 兼容 Egern Headers 对象与普通对象，大小写无关地读取请求头
 * @param {any} headers
 * @param {string} name
 * @returns {string}
 */
function getHeader(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    const val = headers.get(name);
    return val == null ? '' : String(val);
  }
  const target = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) {
      const val = headers[key];
      return Array.isArray(val) ? val.join(', ') : String(val);
    }
  }
  return '';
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
 * 判断 Referer 是否来自 NodeSeek 自身
 * NS Connect 客户端的 HTTPHTMLClient / HiddenWebViewHTMLClient 均固定携带 Referer: https://www.nodeseek.com/
 * 放行同源 Referer 可避免误伤客户端自身请求，同时避免站内浏览死循环
 * @param {string} referer
 * @returns {boolean}
 */
function isNodeSeekReferer(referer) {
  if (!referer) return false;
  const parsed = parseUrl(referer);
  if (!parsed) return false;
  return parsed.host === 'nodeseek.com' || parsed.host.endsWith('.nodeseek.com');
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

  // 4. 首页及其他常规浏览页面唤醒 NS Connect
  return 'nsconnect://';
}

export default async function (ctx) {
  const req = ctx.request || {};
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET') {
    return;
  }

  const url = req.url || '';
  const headers = req.headers;

  // 仅拦截浏览器页面 HTML 导航请求，避免误伤静态资源及 API 请求
  const accept = getHeader(headers, 'accept');
  if (!accept.includes('text/html')) {
    return;
  }

  // 若存在 Sec-Fetch-Mode / Sec-Fetch-Dest，仅处理顶层 document 导航
  const fetchMode = getHeader(headers, 'sec-fetch-mode');
  if (fetchMode && fetchMode !== 'navigate') {
    return;
  }
  const fetchDest = getHeader(headers, 'sec-fetch-dest');
  if (fetchDest && fetchDest !== 'document') {
    return;
  }

  // NS Connect 客户端的 URLSession 请求不带 Sec-Fetch-* 头，且固定携带同源 Referer；
  // 浏览器站内导航虽也带同源 Referer，但会携带 Sec-Fetch-Mode: navigate 与 Sec-Fetch-Dest: document
  const isBrowserNavigation = fetchMode === 'navigate' && fetchDest === 'document';
  if (!isBrowserNavigation && isNodeSeekReferer(getHeader(headers, 'referer'))) {
    return;
  }

  const parsed = parseUrl(url);
  if (!parsed) {
    return;
  }

  // 用户手动选择“继续访问网页版”时放行
  if (getQueryParam(parsed.search, '_ns_web') === '1') {
    return;
  }

  // 排除 API、Cloudflare 验证、静态资源及登录/注册路径
  const { pathname } = parsed;
  if (
    pathname.startsWith('/api/') ||
    pathname.startsWith('/cdn-cgi/') ||
    pathname.startsWith('/static/') ||
    pathname.startsWith('/assets/') ||
    pathname === '/signIn.html' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/signUp.html'
  ) {
    return;
  }

  const target = buildNsConnectUrl(parsed);
  console.log(`[NS Connect] 302 跳转: ${url} -> ${target}`);

  return ctx.respond({
    status: 302,
    headers: {
      Location: target,
      'Cache-Control': 'no-store, no-cache',
    },
    body: '',
  });
}
