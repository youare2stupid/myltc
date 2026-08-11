import "./lib/buf.js"
import "../vendor/polygon-ui.pure.css"
import "../vendor/polygon-ui.extended.css"
import "../vendor/polygon-ui.extended.js"
import "./style.css"
import { render } from "preact"
import { App } from "./ui/app.jsx"
import { logStartup, installGlobalCapture } from "./lib/journal.js"

if (window.top !== window.self) {
  document.documentElement.replaceChildren()
  try { window.top.location = window.self.location.href } catch { window.self.location.href = "about:blank" }
} else {
  installGlobalCapture()
  logStartup()
  render(<App />, document.getElementById("app"))
}
