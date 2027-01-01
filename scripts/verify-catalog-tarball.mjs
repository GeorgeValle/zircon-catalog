import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";
import { chromium, expect } from "@playwright/test";
import { preview } from "vite";

const fixture = fileURLToPath(
  new URL("./fixtures/catalog-consumer/", import.meta.url),
);
const require = createRequire(import.meta.url);
const [archiveArgument, ...extra] = process.argv.slice(2);
assert(
  archiveArgument && extra.length === 0,
  "Uso: pnpm catalog:verify-tarball <paquete.tgz>",
);
const archive = realpathSync(archiveArgument);
const report = dirname(archive);
const temp = mkdtempSync(join(tmpdir(), "zircon-catalog-consumer-"));
const results = [];
const digest = () =>
  createHash("sha256").update(readFileSync(archive)).digest("hex");
const expected = digest();

function run(command, args, cwd = process.cwd(), capture = false) {
  const result = spawnSync(command, args, {
    cwd,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
  });
  if (result.error) throw result.error;
  assert.equal(
    result.status,
    0,
    `${command} ${args.join(" ")}\n${result.stderr ?? ""}`,
  );
  return result.stdout;
}

function inspect() {
  const entries = run("tar", ["-tzf", archive], temp, true)
    .trim()
    .split("\n")
    .sort();
  const files = new Set(entries);
  assert.equal(
    files.size,
    entries.length,
    "El tarball contiene entradas duplicadas",
  );
  for (const entry of entries) {
    assert.match(
      entry,
      /^package\/(?:package\.json|README\.md|LICENSE|dist\/(?:[\w-]+\.js|styles\.css|(?:editor\/)?[\w.-]+\.d\.ts))$/,
      `Archivo fuera de la distribución: ${entry}`,
    );
    if (entry.startsWith("package/dist/")) {
      assert.doesNotMatch(
        entry,
        /(?:fixtures?|examples?|reference-server|playground|\.(?:test|spec)\.)/i,
      );

      assert.doesNotMatch(
        run("tar", ["-xOzf", archive, entry], temp, true),
        /sourceMappingURL\s*=/,
      );
    }
  }

  const manifest = JSON.parse(
    run("tar", ["-xOzf", archive, "package/package.json"], temp, true),
  );
  assert.equal(manifest.name, "@zircon-labs/catalog");
  assert.equal(manifest.version, "0.1.0-beta.1");
  assert.equal(manifest.type, "module");
  assert.deepEqual(manifest.publishConfig, { access: "public", tag: "beta" });
  assert.deepEqual(manifest.peerDependencies, {
    "@zircon-labs/primitives": "0.1.0-beta.4",
    react: "^19.0.0",
  });
  assert.deepEqual(Object.keys(manifest.exports), [
    ".",
    "./catalog",
    "./editor",
    "./styles.css",
  ]);
  for (const conditions of Object.values(manifest.exports)) {
    for (const target of Object.values(conditions)) {
      assert(
        target.startsWith("./dist/") && files.has("package/" + target.slice(2)),
        `Falta el destino ${target}`,
      );
    }
  }
  for (const name of ["README.md", "LICENSE"])
    assert(files.has(`package/${name}`));
  writeFileSync(join(report, "inventory.txt"), entries.join("\n") + "\n");
  writeFileSync(
    join(report, "SHA256SUMS"),
    `${expected}  ${basename(archive)}\n`,
  );
  process.stdout.write(entries.join("\n") + `\nSHA-256 ${expected}\n`);
}

function install(kind, name, dependencies, devDependencies) {
  assert.equal(digest(), expected, "El artefacto cambió antes de instalar");
  const directory = join(temp, name);
  cpSync(join(fixture, kind), directory, { recursive: true });
  writeFileSync(
    join(directory, "package.json"),
    JSON.stringify({
      name,
      private: true,
      type: "module",
      dependencies: {
        "@zircon-labs/catalog": "file:" + archive,
        "@zircon-labs/primitives": "0.1.0-beta.4",
        ...dependencies,
      },
      devDependencies: {
        typescript: require("typescript/package.json").version,
        ...devDependencies,
      },
    }),
  );
  run(
    "npm",
    [
      "install",
      "--no-audit",
      "--no-fund",
      "--ignore-scripts",
      "--strict-peer-deps",
      "--strict-ssl",
      "--before",
      new Date(Date.now() - 86_400_000).toISOString(),
      "--include=dev",
      "--cache",
      join(temp, "npm-cache"),
    ],
    directory,
  );
  const lock = JSON.parse(
    readFileSync(join(directory, "package-lock.json"), "utf8"),
  );
  const integrity = createHash("sha512")
    .update(readFileSync(archive))
    .digest("base64");
  assert.equal(
    lock.packages["node_modules/@zircon-labs/catalog"].integrity,
    "sha512-" + integrity,
  );
  run(process.execPath, ["node_modules/typescript/bin/tsc"], directory);
  return directory;
}

async function verifyReact(browser, version, typesVersion) {
  const directory = install(
    "react",
    `catalog-react-${version}`,
    { react: version, "react-dom": version },
    {
      "@types/react": typesVersion,
      "@types/react-dom": typesVersion,
      vite: require("vite/package.json").version,
    },
  );
  const resolveReact = (consumer) =>
    realpathSync(
      createRequire(join(directory, consumer, "package.json")).resolve("react"),
    );
  const appReact = resolveReact(".");
  for (const consumer of [
    "react-dom",
    "@zircon-labs/catalog",
    "@zircon-labs/primitives",
  ]) {
    assert.equal(
      resolveReact("node_modules/" + consumer),
      appReact,
      `${consumer} resolvió otra instancia de React`,
    );
  }
  run(process.execPath, ["node_modules/vite/bin/vite.js", "build"], directory);

  const server = await preview({
    configFile: false,
    root: directory,
    preview: { host: "127.0.0.1", port: 0 },
  });
  try {
    const address = server.httpServer.address();
    assert(address && typeof address !== "string");
    const page = await browser.newPage();
    try {
      await page.goto(`http://127.0.0.1:${address.port}`);
      const grid = page.getByRole("region", { name: "Grilla del consumidor" });
      await expect(grid.getByRole("list")).toHaveCSS("display", "grid");
      const single = page.getByRole("region", { name: "Tarjeta individual" });
      await expect(
        single.getByRole("article").locator(":scope > div"),
      ).toHaveCSS("border-top-style", "solid");
      await page.getByRole("button", { name: "Nuevo producto" }).click();
      const drawer = page.getByRole("dialog", { name: "Nuevo producto" });
      await expect(drawer).toHaveCSS("position", "fixed");
      await drawer.getByLabel("Título").fill("Producto del tarball");
      await drawer.getByLabel("Importe").fill("15,00");
      await drawer.getByRole("radio", { name: "Seleccionar archivo" }).check();
      await drawer.locator('input[type="file"]').setInputFiles({
        name: "foto.png",
        mimeType: "image/png",
        buffer: Buffer.from(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADElEQVQImWNgYPgPAAEDAQBdlO9aAAAAAElFTkSuQmCC",
          "base64",
        ),
      });
      await drawer.getByLabel("Texto alternativo").fill("Foto del consumidor");
      await expect(
        drawer.getByRole("img", { name: "Foto del consumidor" }),
      ).toHaveJSProperty("naturalWidth", 1);
      await drawer
        .getByRole("button", { name: "Guardar", exact: true })
        .click();
      await expect(drawer).toHaveCount(0);
      await expect(
        grid.getByRole("heading", { name: "Producto del tarball" }),
      ).toBeVisible();
      await expect(
        grid.getByRole("img", { name: "Foto del consumidor" }),
      ).toHaveJSProperty("naturalWidth", 1);
    } finally {
      await page.close();
    }
  } finally {
    await server.close();
  }
  results.push(
    `React y React DOM ${version}: tipos estrictos, build, estilos y alta con foto OK`,
  );
}

try {
  inspect();
  const browser = await chromium.launch({
    executablePath: process.env.CATALOG_TEST_CHROMIUM,
  });
  try {
    await verifyReact(browser, "19.0.0", "19.0.0");
    await verifyReact(browser, "19.2.8", "19.2.0");
    await verifyReact(browser, "19.3.1", "19.3.0");
  } finally {
    await browser.close();
  }
  const backend = install(
    "backend",
    "catalog-backend",
    { react: "19.2.8" },
    {
      "@types/node": require("@types/node/package.json").version,
    },
  );
  run(process.execPath, ["--import", "./guard.mjs", "./dist/main.js"], backend);
  results.push(
    "Backend NodeNext: tipos estrictos, parser ESM y grafo de imports OK",
  );
  assert.equal(digest(), expected);
  const commit = run("git", ["rev-parse", "HEAD"], process.cwd(), true).trim();
  const summary =
    [`Commit: ${commit}`, `SHA-256: ${expected}`, ...results].join("\n") + "\n";
  writeFileSync(join(report, "consumer-results.txt"), summary);
  process.stdout.write(summary);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
