// @vitest-environment node
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { request } from "node:http";
import { spawnSync } from "node:child_process";
import sharp from "sharp";
import { afterEach, beforeEach, expect, test } from "vitest";
import type {
  CatalogProduct,
  StoredCatalogImage,
} from "../../packages/catalog/src/contracts.ts";
import { openCatalog } from "./store.ts";
import { startReferenceServer } from "./testing.ts";

let directory: string;
let server: Awaited<ReturnType<typeof startReferenceServer>> | undefined;
const draft = {
  title: "Taza",
  description: "Cerámica",
  price: { currency: "ARS", amountMinor: 100 },
};
const products = "/api/catalog/products";
const images = "/api/catalog/images";

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "zircon-reference-"));
});
afterEach(async () => {
  await server?.stop();
  server = undefined;
  await rm(directory, { recursive: true, force: true });
});

function write(method: string, body?: unknown, etag?: string) {
  return {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(etag ? { "If-Match": etag } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
}
function multipart(bytes: Uint8Array, type = "image/webp") {
  const form = new FormData();
  form.set("file", new Blob([new Uint8Array(bytes)], { type }), "photo.webp");
  form.set("alt", "Foto de prueba");
  return { method: "POST", body: form };
}

test("restarts the process and serves the same saved product and photo bytes", async () => {
  server = await startReferenceServer(directory);
  const upload = await fetch(
    server.url + images,
    multipart(await readFile("public/catalog/camera.webp")),
  );
  expect(upload.status).toBe(201);
  const image: StoredCatalogImage = await upload.json();
  const creation = await fetch(
    server.url + products,
    write("POST", { ...draft, image }),
  );
  expect(creation.status).toBe(201);
  const product: CatalogProduct = await creation.json();
  expect(product.image).toEqual(image);
  const media = await fetch(server.url + image.src);
  expect(media.headers.get("content-type")).toBe("image/webp");
  const bytes = Buffer.from(await media.arrayBuffer());
  expect(bytes.length).toBeGreaterThan(0);
  await server.stop();
  server = await startReferenceServer(directory);
  const list = await fetch(server.url + products);
  expect(await list.json()).toEqual([product]);
  const detail = await fetch(server.url + products + "/" + product.id);
  expect(await detail.json()).toEqual(product);
  expect(
    Buffer.from(await (await fetch(server.url + image.src)).arrayBuffer()),
  ).toEqual(bytes);
});

test("serializes concurrent writes and requires the selected version for deletion", async () => {
  server = await startReferenceServer(directory);
  const created = await fetch(server.url + products, write("POST", draft));
  const path = server.url + created.headers.get("location");
  const etag = (await fetch(path)).headers.get("etag")!;
  const writes = await Promise.all(
    ["Primera", "Segunda"].map((title) =>
      fetch(path, write("PUT", { ...draft, title }, etag)),
    ),
  );
  expect(writes.map(({ status }) => status).sort()).toEqual([200, 412]);
  expect((await fetch(path, write("DELETE"))).status).toBe(428);
  expect((await fetch(path, write("DELETE", undefined, etag))).status).toBe(
    412,
  );
  const current = await fetch(path);
  expect(current.headers.get("etag")).not.toBe(etag);
  expect(
    (
      await fetch(
        path,
        write("DELETE", undefined, current.headers.get("etag")!),
      )
    ).status,
  ).toBe(204);
});

test("validates decoded content, the file limit and the streamed multipart body limit", async () => {
  server = await startReferenceServer(directory);
  const url = server.url + images;
  expect((await fetch(url, multipart(Buffer.from("not a photo")))).status).toBe(
    422,
  );
  const large = await sharp({
    create: { width: 5001, height: 5000, channels: 3, background: "#fff" },
  })
    .png()
    .toBuffer();
  expect((await fetch(url, multipart(large, "image/png"))).status).toBe(422);
  const file = await fetch(url, multipart(Buffer.alloc(5 * 1024 * 1024 + 1)));
  expect(file.status).toBe(413);
  expect(await file.json()).toMatchObject({ field: "image" });
  const streamed = await new Promise<number | undefined>((resolve, reject) => {
    const req = request(
      url,
      {
        method: "POST",
        headers: { "Content-Type": "multipart/form-data; boundary=test" },
      },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
    req.on("error", reject);
    for (let i = 0; i < 82; i++) req.write(Buffer.alloc(64 * 1024));
    req.end();
  });
  expect(streamed).toBe(413);
});

test("retains a shared photo and grants a fresh 24 hours after its last reference is removed", () => {
  let now = 0;
  const store = openCatalog(directory, () => now);
  try {
    const assetId = store.saveImage(Buffer.from("fixture"));
    const orphan = store.saveImage(Buffer.from("orphan"));
    const image = {
      kind: "stored" as const,
      assetId,
      src: "/unused.webp",
      alt: "",
    };
    const first = store.create({ ...draft, image });
    const second = store.create({ ...draft, image });
    now = 48 * 60 * 60 * 1000;
    store.delete(first.product.id, first.etag);
    expect(store.cleanup()).toEqual([`${orphan}.webp`]);
    expect(store.readImage(orphan)).toEqual(Buffer.from("orphan"));
    store.cleanup(true);
    expect(() => store.readImage(orphan)).toThrow();
    expect(store.readImage(assetId)).toEqual(Buffer.from("fixture"));
    store.update(second.product.id, draft, second.etag);
    expect(store.cleanup()).toEqual([]);
    now += 24 * 60 * 60 * 1000 - 1;
    expect(store.cleanup()).toEqual([]);
    now += 1;
    expect(store.cleanup()).toEqual([`${assetId}.webp`]);
  } finally {
    store.close();
  }
});

test("cleanup defaults to a dry run, requires --apply and refuses an active catalog", async () => {
  const store = openCatalog(directory, () => 0);
  const assetId = store.saveImage(Buffer.from("old"));
  const cleanup = (...flags: string[]) =>
    spawnSync(
      process.execPath,
      ["examples/reference-server/main.ts", "cleanup", ...flags],
      {
        env: { ...process.env, CATALOG_DATA_DIR: directory },
        encoding: "utf8",
      },
    );
  try {
    expect(cleanup("--apply").status).not.toBe(0);
  } finally {
    store.close();
  }
  const preview = cleanup();
  expect(preview.status).toBe(0);
  expect(preview.stdout).toContain(assetId);
  const file = join(directory, "media", assetId + ".webp");
  expect(await readFile(file, "utf8")).toBe("old");
  expect(cleanup("--apply").status).toBe(0);
  await expect(readFile(file)).rejects.toMatchObject({ code: "ENOENT" });
});

test("invalid stored references leave the previous product and revision intact", () => {
  const store = openCatalog(directory);
  try {
    const product = store.create(draft);
    expect(() =>
      store.update(
        product.product.id,
        {
          ...draft,
          image: {
            kind: "stored",
            assetId: "missing",
            src: "/missing.webp",
            alt: "",
          },
        },
        product.etag,
      ),
    ).toThrow();
    expect(store.get(product.product.id)).toEqual(product);
  } finally {
    store.close();
  }
});
