import { defineConfig } from 'tsup';
import { swcPlugin } from 'esbuild-plugin-swc';
import type { Plugin } from 'esbuild';
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync, readdirSync } from 'node:fs';
import { join, relative, dirname, posix } from 'node:path';

const SRC = 'src';
const OUT = '../../dist/apps/backend';
const DS_INTEROP = 'if (module.exports && module.exports.default) module.exports = module.exports.default; // import() interop for crouton';

// crouton-api loads every resource's hooks / repository / schema module at runtime from
// <resources dir>/<name>/ (it tries `.ts`, then `.js`). So the production build compiles EVERY source
// file to its own .js next to a copy of the resource.json files (same layout as src/), instead of one
// main.js bundle — the same approach as the BantuLex admin. `node dist/apps/backend/main.js` then needs
// no tsx at runtime.
const copyJson = async (dir: string): Promise<number> => {
  let n = 0;
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) n += await copyJson(p);
    else if (e.name.endsWith('.json')) {
      const to = join(OUT, relative(SRC, p));
      await mkdir(dirname(to), { recursive: true });
      await cp(p, to);
      n++;
    }
  }
  return n;
};

// The generated zod types (raw .ts, ~200 KB compiled) are imported by every resource's schema.ts.
// Compile them ONCE to generated-types.js and rewrite each import to a relative require of that file,
// instead of inlining a copy into all 196 schema.js files.
const TYPES_OUT = 'generated-types';
const typesEntry = '../../generated/default/types/src/index.ts';
const sharedGeneratedTypes: Plugin = {
  name: 'shared-generated-types',
  setup(build) {
    build.onResolve({ filter: /^@crouton\/generated-default-types$/ }, (args) => {
      const fromDir = dirname(relative(SRC, args.importer)).split('\\').join('/');
      let rel = posix.relative(fromDir, `${TYPES_OUT}.js`);
      if (!rel.startsWith('.')) rel = `./${rel}`;
      return { path: rel, external: true };
    });
  },
};

// Every source file is its own entry, so relative imports between them stay `require('./x.js')` instead
// of being inlined: one module instance per file, as with tsx in dev (e.g. shared/next-id.ts keeps a
// process-wide memo of handed-out ids).
const localModulesExternal: Plugin = {
  name: 'local-modules-external',
  setup(build) {
    build.onResolve({ filter: /^\.\.?\// }, (args) => {
      if (!args.importer || relative(SRC, args.importer).startsWith('..')) return undefined;
      const target = join(dirname(args.importer), args.path);
      if (existsSync(`${target}.ts`)) return { path: `${args.path}.js`, external: true };
      if (existsSync(join(target, 'index.ts'))) return { path: `${args.path}/index.js`, external: true };
      return undefined;
    });
  },
};

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return e.name.endsWith('.ts') && !/\.(spec|test)\.ts$/.test(e.name) ? [p] : [];
  });

// entry name = output path without extension, mirroring src/
const entry = Object.fromEntries([
  ...sources(SRC).map((p) => [relative(SRC, p).replace(/\.ts$/, ''), p]),
  [TYPES_OUT, typesEntry],
]);

export default defineConfig({
  entry,
  format: ['cjs'],
  outDir: OUT,
  clean: true,
  sourcemap: true,
  platform: 'node',
  target: 'node22',
  keepNames: true, // NestJS DI requires class names to be preserved
  esbuildPlugins: [
    sharedGeneratedTypes,
    localModulesExternal,
    swcPlugin({
      jsc: {
        parser: { syntax: 'typescript', decorators: true },
        transform: {
          legacyDecorator: true,
          decoratorMetadata: true,
        },
        jsc: {
          target: 'es2022',
          keepClassNames: true,
        },
      },
    }),
  ],
  // Dependencies stay external (installed with `pnpm deploy --prod` in the image). The generated Prisma
  // client stays external too: it loads its query-compiler .wasm from its own package directory.
  // generated-types.js itself (its own entry) bundles the zod types; zod stays external.
  // noExternal: keep tsup from externalizing the types package before sharedGeneratedTypes rewrites it.
  noExternal: [/^@crouton\/generated-default-types$/],
  onSuccess: async () => {
    const n = await copyJson(SRC);
    console.log(`copied ${n} json file(s) to ${OUT}`);
    // crouton-api loads data sources with `await import(index)` and reads `.default`. For a CommonJS
    // file Node's import() makes `default` the whole module.exports ({ default: client }), so crouton
    // would get a wrapper without any Prisma models (tsx hides this in dev). Export the client itself.
    const dsDir = join(OUT, 'app/data-sources');
    for (const ds of await readdir(dsDir, { withFileTypes: true })) {
      if (!ds.isDirectory()) continue;
      const file = join(dsDir, ds.name, 'index.js');
      const js = await readFile(file, 'utf8');
      if (!js.includes(DS_INTEROP)) await writeFile(file, `${js}\n${DS_INTEROP}\n`);
    }
  },
});
