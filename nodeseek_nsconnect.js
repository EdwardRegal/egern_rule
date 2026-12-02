/**
 * Egern 脚本：在浏览器打开 NodeSeek 时自动跳转到 NS Connect (nsconnect://)
 * 通过返回 HTML 中转页触发 Deep Link，避免 HTTP 302 跳转自定义 Scheme 报错“不支持的 URL”
 * 并自动放行 NS Connect 客户端自身请求、API、静态资源及 Cloudflare 验证请求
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
 * 在原网页 URL 上追加 _ns_web=1 参数，用于“继续访问网页版”放行
 * @param {string} rawUrl
 * @returns {string}
 */
function buildWebFallbackUrl(rawUrl) {
  const hashIndex = rawUrl.indexOf('#');
  const base = hashIndex >= 0 ? rawUrl.slice(0, hashIndex) : rawUrl;
  const hash = hashIndex >= 0 ? rawUrl.slice(hashIndex) : '';
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}_ns_web=1${hash}`;
}

/**
 * HTML 特殊字符转义
 * @param {string} str
 * @returns {string}
 */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

/**
 * 生成 200 HTML 中转页，兼容 Safari 及各类内置浏览器/WebView 唤醒自定义 URL Scheme
 * @param {string} targetUrl
 * @param {string} webFallbackUrl
 * @returns {string}
 */
function buildRedirectHtml(targetUrl, webFallbackUrl) {
  const safeTargetAttr = escapeHtml(targetUrl);
  const safeWebAttr = escapeHtml(webFallbackUrl);
  const safeTargetJs = JSON.stringify(targetUrl).replace(/</g, '\\u003c');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta http-equiv="refresh" content="0;url=${safeTargetAttr}">
  <title>正在打开 NS Connect...</title>
  <style>
    :root { color-scheme: light dark; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", sans-serif;
      background: #f5f5f7;
      color: #1d1d1f;
      padding: 24px;
      box-sizing: border-box;
    }
    .card {
      width: 100%;
      max-width: 360px;
      background: #ffffff;
      border-radius: 16px;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.08);
    }
    h1 { font-size: 18px; margin: 0 0 8px; font-weight: 600; }
    p { font-size: 14px; color: #6e6e73; margin: 0 0 20px; line-height: 1.5; }
    .btn {
      display: block;
      width: 100%;
      padding: 12px 16px;
      box-sizing: border-box;
      border-radius: 10px;
      background: #007aff;
      color: #ffffff;
      text-decoration: none;
      font-size: 15px;
      font-weight: 600;
    }
    .sub-link {
      display: inline-block;
      margin-top: 14px;
      font-size: 13px;
      color: #6e6e73;
      text-decoration: none;
    }
    @media (prefers-color-scheme: dark) {
      body { background: #000000; color: #f5f5f7; }
      .card { background: #1c1c1e; box-shadow: none; }
      p, .sub-link { color: #98989d; }
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>正在打开 NS Connect</h1>
    <p>若未自动跳转，请点击下方按钮手动打开客户端。</p>
    <a class="btn" href="${safeTargetAttr}">在 NS Connect 中打开</a>
    <a class="sub-link" href="${safeWebAttr}">继续访问网页版</a>
  </div>
  <script>
    (function () {
      var target = ${safeTargetJs};
      try {
        window.location.replace(target);
      } catch (e) {
        window.location.href = target;
      }
    })();
  </script>
</body>
</html>`;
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
  const webFallbackUrl = buildWebFallbackUrl(url);
  console.log(`[NS Connect] 中转跳转: ${url} -> ${target}`);

  return ctx.respond({
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
    body: buildRedirectHtml(target, webFallbackUrl),
  });
}
