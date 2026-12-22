import { createHash, randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "electron-vite";
import type { Plugin } from "vite";

/**
 * Renderer-only Content-Security-Policy, injected into index.html at the
 * <!--musubi-csp--> placeholder.
 *
 * Production: strict. Scripts and styles must come from the app bundle itself.
 * Development: the same policy, plus exactly what Vite's dev server needs:
 *   - the dev-server websocket on loopback (connect-src)
 *   - hashes (not 'unsafe-inline') for the inline React Refresh preamble
 *   - a per-start random nonce for the <style> tags Vite injects for HMR
 * Neither environment allows remote origins, eval or inline event handlers.
 */
function musubiCsp(): Plugin {
  let dev = false;
  const nonce = randomBytes(16).toString("base64");

  return {
    name: "musubi-renderer-csp",
    configResolved(config) {
      dev = config.command === "serve";
    },
    transformIndexHtml: {
      order: "post",
      handler(html) {
        const inlineScripts = [...html.matchAll(/<script(?![^>]*\ssrc=)[^>]*>([\s\S]*?)<\/script>/g)]
          .map((match) => match[1] ?? "")
          .filter((body) => body.length > 0);
        const hashes = inlineScripts.map((body) => `'sha256-${createHash("sha256").update(body).digest("base64")}'`);

        const directives = [
          "default-src 'self'",
          `script-src 'self' ${hashes.join(" ")}`.trim(),
          dev ? `style-src 'self' 'nonce-${nonce}'` : "style-src 'self'",
          "img-src 'self'",
          "font-src 'self'",
          dev ? "connect-src 'self' ws://localhost:* ws://127.0.0.1:*" : "connect-src 'self'",
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'none'",
          "frame-src 'none'"
        ];
        const tags =
          `<meta http-equiv="Content-Security-Policy" content="${directives.join("; ")}" />` +
          (dev ? `<meta property="csp-nonce" nonce="${nonce}" />` : "");
        return html.replace("<!--musubi-csp-->", tags);
      }
    }
  };
}

export default defineConfig({
  main: {},
  preload: {
    build: {
      rollupOptions: {
        output: {
          format: "cjs",
          entryFileNames: "[name].cjs"
        }
      }
    }
  },
  renderer: {
    plugins: [react(), musubiCsp()],
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src/renderer/src", import.meta.url))
      }
    },
    build: {
      // No data: URLs, so the CSP never needs to allow them.
      assetsInlineLimit: 0
    }
  }
});
