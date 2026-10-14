// Cache-busting: acrescenta ?v=<hash do conteudo> aos CSS/JS referenciados
// nos HTML. Com isso o Caddy pode mandar o navegador guardar esses arquivos
// por 1 ano ("immutable"): quando um arquivo muda, o hash muda, a URL muda e o
// navegador baixa a versao nova na hora.
//
//   npm run assets:version          atualiza os HTML (rode antes de commitar)
//   npm run assets:check            so confere; falha se algum ?v= estiver velho (CI)
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
// so dentro de src="" / href="" (ignora comentarios do HTML)
const ref = /((?:src|href)=")(assets\/(?:css|js)\/[\w./-]+\.(?:css|js))(?:\?v=[0-9a-f]+)?(")/g;
const hashes = new Map();

function hashOf(path) {
  if (!hashes.has(path)) {
    const content = readFileSync(join(root, path));
    hashes.set(path, createHash("sha256").update(content).digest("hex").slice(0, 10));
  }
  return hashes.get(path);
}

const stale = [];
for (const file of readdirSync(root).filter((name) => name.endsWith(".html"))) {
  const path = join(root, file);
  const html = readFileSync(path, "utf8");
  const updated = html.replace(ref, (_m, attr, asset, quote) => `${attr}${asset}?v=${hashOf(asset)}${quote}`);
  if (updated !== html) {
    stale.push(file);
    if (!checkOnly) writeFileSync(path, updated);
  }
}

if (checkOnly && stale.length) {
  console.error(`Versao dos assets desatualizada em: ${stale.join(", ")}\nRode: npm run assets:version`);
  process.exit(1);
}
console.log(stale.length ? `Atualizado: ${stale.join(", ")}` : "Assets ja estao com a versao correta.");
