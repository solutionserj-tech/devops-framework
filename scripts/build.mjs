// Genera los bundles de scripts/dist (ADR 0004): un archivo autocontenido por
// punto de entrada, ejecutable con el Node del runner sin npm install.
import { build } from "esbuild";

const entryPoints = {
  resolver: "scripts/src/resolver/cli.ts",
  variables: "scripts/src/variables/cli.ts",
  sonarqube: "scripts/src/sonarqube/cli.ts",
  "sonarqube-sast": "scripts/src/sonarqube/sast-cli.ts",
};

for (const [name, entry] of Object.entries(entryPoints)) {
  await build({
    entryPoints: [entry],
    outfile: `scripts/dist/${name}.cjs`,
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    // Las dependencias ESM usan import.meta.url, que esbuild deja vacío en CommonJS.
    define: { "import.meta.url": "importMetaUrl" },
    banner: { js: 'const importMetaUrl = require("node:url").pathToFileURL(__filename).href;' },
    sourcemap: false,
    legalComments: "eof",
    logLevel: "info",
  });
}
