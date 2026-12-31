import { build } from "esbuild";
import { readFile, mkdir, writeFile, copyFile } from "node:fs/promises";
import { resolve } from "node:path";
const at = (p) => resolve(p);
const browser = await build({
  entryPoints: ["hosting/client.tsx"],
  bundle: true,
  write: false,
  outdir: "out",
  entryNames: "bundle",
  format: "iife",
  platform: "browser",
  minify: true,
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  alias: {
    "@/i18n/navigation": at("hosting/navigation.tsx"),
    "next/navigation": at("hosting/navigation.tsx"),
    "next-intl": "use-intl",
  },
  loader: { ".woff2": "dataurl", ".woff": "dataurl" },
});
const assets = {};
for (const out of browser.outputFiles) {
  const css = out.path.endsWith(".css");
  assets[css ? "/app.css" : "/bundle.js"] = {
    type: css ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8",
    body: out.text,
  };
}
assets["/"] = {
  type: "text/html; charset=utf-8",
  body: '<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#f8fafc"><meta name="apple-mobile-web-app-capable" content="yes"><title>LHL Language Learning</title><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icons/icon-192x192.png"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script defer src="/bundle.js"></script></body></html>',
};
assets["/manifest.webmanifest"] = {
  type: "application/manifest+json",
  body: JSON.stringify({
    name: "LHL Language Learning",
    short_name: "LHL Learning",
    start_url: "/",
    display: "standalone",
    theme_color: "#f8fafc",
    background_color: "#f8fafc",
    icons: [192, 512].map((n) => ({
      src: "/icons/icon-" + n + "x" + n + ".png",
      sizes: n + "x" + n,
      type: "image/png",
    })),
  }),
};
for (const n of [192, 512]) {
  const path = "/icons/icon-" + n + "x" + n + ".png";
  assets[path] = {
    type: "image/png",
    body: (await readFile("public" + path)).toString("base64"),
    base64: true,
  };
}
if (process.argv.includes("--pages")) {
  await mkdir("docs/icons", { recursive: true });
  for (const [path, a] of Object.entries(assets)) {
    let body = a.base64 ? Buffer.from(a.body, "base64") : a.body;
    if (path === "/") body = body.replaceAll('="/', '="./');
    if (path === "/manifest.webmanifest") body = body.replaceAll('":"/', '":"./');
    await writeFile("docs" + (path === "/" ? "/index.html" : path), body);
  }
  await writeFile("docs/.nojekyll", "");
  process.exit(0);
}
await mkdir("dist/server", { recursive: true });
await build({
  entryPoints: [
    process.argv.includes("--public-api") ? "hosting/public-worker.ts" : "hosting/worker.ts",
  ],
  bundle: true,
  format: "esm",
  platform: "browser",
  outfile: process.argv.includes("--public-api") ? "dist/server/public.js" : "dist/server/index.js",
  minify: true,
  alias: {
    "node:crypto": at("hosting/crypto.ts"),
    "next/server": at("hosting/next-server.ts"),
    undici: at("hosting/no-proxy.ts"),
  },
  inject: [at("hosting/buffer.ts")],
  define: { "process.env.LOG_LEVEL": '"error"', "process.env.NODE_ENV": '"production"' },
  plugins: [
    {
      name: "embedded-assets",
      setup(b) {
        b.onResolve({ filter: /^virtual:ytb-assets$/ }, () => ({
          path: "assets",
          namespace: "inline",
        }));
        b.onLoad({ filter: /.*/, namespace: "inline" }, () => ({
          contents: "export const assets=" + JSON.stringify(assets),
          loader: "js",
        }));
      },
    },
  ],
});
try {
  await mkdir("dist/.openai", { recursive: true });
  await copyFile(".openai/hosting.json", "dist/.openai/hosting.json");
} catch (e) {
  if (e.code !== "ENOENT") throw e;
}
console.log(
  process.argv.includes("--public-api")
    ? "Independent API built: dist/server/public.js"
    : "Worker built: dist/server/index.js",
);
