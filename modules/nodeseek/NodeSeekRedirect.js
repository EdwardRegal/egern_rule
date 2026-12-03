export default function (ctx) {
  const { method, url, headers } = ctx.request;
  if (
    method !== "GET" ||
    headers.get("Sec-Fetch-Mode") !== "navigate" ||
    headers.get("Sec-Fetch-Dest") !== "document"
  ) {
    return;
  }

  // NS Connect 加载网页时会主动设置这组请求头，避免把它送回 App。
  const referer = headers.get("Referer");
  if (
    /^https:\/\/www\.nodeseek\.com\/?$/.test(referer || "") &&
    headers.get("Accept") === "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
  ) {
    return;
  }

  const match = /^https?:\/\/(?:www\.)?nodeseek\.com\/(post-|space\/)([1-9][0-9]*(?:-[1-9][0-9]*)?)\/?(?:\?([^#]*))?$/.exec(url);
  if (!match) return;

  const [, path, id, query = ""] = match;
  const isPost = path === "post-";
  if (!isPost && id.includes("-")) return;

  let location = `nsconnect://${isPost ? "post" : "user"}/${id}`;
  if (isPost) {
    const floor = /(?:^|&)floor=([0-9]+)(?:&|$)/.exec(query);
    if (floor) location += `?floor=${floor[1]}`;
  }

  return ctx.respond({
    status: 302,
    headers: { Location: location, "Cache-Control": "no-store" },
    body: "",
  });
}
