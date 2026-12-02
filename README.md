# NodeSeek 跳转 NS Connect (Egern 模块)

在浏览器打开 NodeSeek 网页时，自动跳转到 **NS Connect**（`nsconnect://`）客户端。

## 模块地址

- **脚本智能版（推荐）**：
  ```
  https://raw.githubusercontent.com/EdwardRegal/nodeseek-egern/main/nodeseek_nsconnect.yaml
  ```
  通过 `http_request` 脚本仅拦截浏览器页面导航请求（`Accept: text/html`），自动排除 `/api/`、`/cdn-cgi/`、`/static/` 及登录路径，避免影响 NS Connect 客户端自身网络请求或 Cloudflare 验证。

- **纯重写轻量版（单文件）**：
  ```
  https://raw.githubusercontent.com/EdwardRegal/nodeseek-egern/main/nodeseek_nsconnect_lite.yaml
  ```
  仅使用 `url_rewrites` 实现 302 跳转，无外部脚本依赖。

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
