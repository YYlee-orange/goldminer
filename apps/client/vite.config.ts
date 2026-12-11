import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), ["PAGES_BASE_PATH", "VITE_GAME_SERVER_URL"]);
  const pages = mode === "pages";
  const base = pages ? env.PAGES_BASE_PATH?.trim() || "./" : "/";
  const endpoint = env.VITE_GAME_SERVER_URL?.trim();

  if (pages && !endpoint) {
    throw new Error("Pages requires VITE_GAME_SERVER_URL, for example https://api.example.com");
  }
  if (command === "build" && endpoint) {
    const url = URL.parse(endpoint);
    if (!url || url.protocol !== "https:" || (endpoint !== url.origin && endpoint !== `${url.origin}/`)) {
      throw new Error("VITE_GAME_SERVER_URL must be an HTTPS origin, without credentials, a path, or query parameters");
    }
  }
  if (base !== "./" && base !== "/" && !/^\/(?!\.{1,2}\/)[\w.-]+\/$/.test(base)) {
    throw new Error("PAGES_BASE_PATH must be /, ./, or /repository-name/");
  }

  return {
    base,
    server: {
      proxy: {
        "/socket.io": { target: `http://127.0.0.1:${process.env.GAME_SERVER_PORT ?? "3917"}`, ws: true },
      },
    },
  };
});
