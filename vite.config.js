import { defineConfig } from "vite"
import preact from "@preact/preset-vite"
import pkg from "./package.json"

export default defineConfig({
  plugins: [preact()],
  base: "./",
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __HOMEPAGE__: JSON.stringify(pkg.homepage)
  }
})
