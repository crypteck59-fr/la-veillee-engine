/**
 * Safe static file serving: no directory traversal, explicit MIME types,
 * no directory listing.
 */
import { createReadStream, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";

export const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon",
  ".woff2": "font/woff2", ".glb": "model/gltf-binary", ".gltf": "model/gltf+json", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".wav": "audio/wav",
  ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".map": "application/json; charset=utf-8",
};

/**
 * Try to serve `urlPath` (already stripped of the mount prefix) from `dir`.
 * Returns true if a response was sent.
 */
export function serveFile(req, res, dir, urlPath, { index = "index.html", cache = "no-cache" } = {}) {
  let rel;
  try { rel = decodeURIComponent(urlPath.split("?")[0]); } catch { return false; }
  if (rel.includes("\0")) return false;
  const root = resolve(dir);
  let file = normalize(join(root, rel));
  if (file !== root && !file.startsWith(root + sep)) return false;
  let st;
  try { st = statSync(file); } catch { return false; }
  if (st.isDirectory()) {
    file = join(file, index);
    try { st = statSync(file); } catch { return false; }
    if (!st.isFile()) return false;
  }
  if (!st.isFile()) return false;
  const type = MIME[extname(file).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": type, "Content-Length": st.size, "Cache-Control": cache });
  if (req.method === "HEAD") { res.end(); return true; }
  createReadStream(file).pipe(res);
  return true;
}
