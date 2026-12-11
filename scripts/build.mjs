// Genera los bundles de scripts/dist (ADR 0004): un archivo autocontenido por
// punto de entrada, ejecutable con el Node del runner sin npm install.
import { build } from "esbuild";

const entryPoints = {
  resolver: "scripts/src/resolver/cli.ts",
  adapters: "scripts/src/adapters/cli.ts",
};

for (const [name, entry] of Object.entries(entryPoints)) {
  await build({
    entryPoints: [entry],
    outfile: `scripts/dist/${name}.cjs`,
    bundle: true,
    platform: "node",
    target: "node20",
    format: "cjs",
    sourcemap: false,
    legalComments: "eof",
    logLevel: "info",
  });
}
