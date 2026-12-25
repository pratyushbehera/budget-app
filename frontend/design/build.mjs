import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";

const result = await build({
  configFile: false,
  define: { "process.env.NODE_ENV": '"production"' },
  build: { write: false, rollupOptions: { input: "design/preview.jsx" } },
});
const js = result.output.find(file => file.type === "chunk").code;
const css = await readFile("design/theme.css", "utf8");
await writeFile(process.argv[2] || "design/preview.html", `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>FinPal · Mobile design preview</title><style>${css}</style>
<body><div id="root"></div><script>${js.replaceAll("</script", "<\\/script")}</script></body></html>`);
