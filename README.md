# NodeSeek 跳转 NS Connect (Egern 模块)

在浏览器打开 NodeSeek 网页时，自动跳转到 **NS Connect**（`nsconnect://`）客户端。

## 模块地址

- **脚本智能版（唯一推荐）**：
  ```
  https://raw.githubusercontent.com/EdwardRegal/nodeseek-egern/main/nodeseek_nsconnect.yaml
  ```
  通过 `http_request` 脚本拦截浏览器顶层页面导航请求（`Accept: text/html`），返回 **200 HTML 中转页** 唤起 `nsconnect://`（避免 HTTP 302 重定向自定义 Scheme 报错“不支持的 URL”），并自动放行携带同源 `Referer` 的 NS Connect 客户端自身请求、`/api/`、`/cdn-cgi/`、`/static/` 及登录路径。

- **纯重写轻量版（已不推荐，仅作参考）**：
  ```
  https://raw.githubusercontent.com/EdwardRegal/nodeseek-egern/main/nodeseek_nsconnect_lite.yaml
  ```
  > ⚠️ 注意：纯 `url_rewrites` 无法区分浏览器与 NS Connect 客户端请求，且 iOS 浏览器/WebView 会拦截 HTTP 302 跳转 `nsconnect://` 并提示「加载失败：不支持的 URL」，请直接使用上方的脚本智能版。

## 支持的跳转映射

| NodeSeek 网页地址 | 跳转目标 (`nsconnect://`) |
| --- | --- |
| `https://www.nodeseek.com/post-893437-2` | `nsconnect://post/893437-2` |
| `https://www.nodeseek.com/post-893437` | `nsconnect://post/893437-1` |
| `https://www.nodeseek.com/space/12345` | `nsconnect://user/12345` |
| `https://www.nodeseek.com/search?q=关键词` | `nsconnect://search?q=关键词` |
| `https://www.nodeseek.com/` | `nsconnect://` |

## 使用前提

在 Egern 中启用模块后，请确认：
1. 已全局开启 **MITM** 开关；
2. 已安装并信任 **Egern CA 证书**。
