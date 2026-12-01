import { randomUUID } from "node:crypto";
import {
  closeSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  fsyncSync,
  writeFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  CatalogError,
  CatalogProduct,
  ProductDraft,
} from "../../packages/catalog/src/contracts.ts";

export class CatalogHttpError extends Error {
  constructor(publicStatus: number, detail: CatalogError) {
    super(detail.message ?? detail.code);
    this.status = publicStatus;
    this.detail = detail;
  }
  readonly status: number;
  readonly detail: CatalogError;
}

export const assetPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const grace = 24 * 60 * 60 * 1000;
export const mediaUrl = (id: string) => `/media/catalog/${id}.webp`;

function missing() {
  return new CatalogHttpError(404, { code: "NOT_FOUND" });
}

interface ProductRow {
  id: string;
  draft: string;
  asset_id: string | null;
  revision: number;
}

export function openCatalog(directory: string, now = Date.now) {
  const root = resolve(directory);
  const media = join(root, "media");
  mkdirSync(root, { recursive: true });
  const lease = new DatabaseSync(join(root, "catalog-lock.sqlite"));
  let database: DatabaseSync | undefined;
  try {
    lease.exec("PRAGMA busy_timeout = 0; BEGIN EXCLUSIVE");
    mkdirSync(media, { recursive: true });
    database = new DatabaseSync(join(root, "catalog.sqlite"));
    database.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS assets (
        id TEXT PRIMARY KEY, unreferenced_at INTEGER
      ) STRICT;
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY, draft TEXT NOT NULL,
        asset_id TEXT REFERENCES assets(id), revision INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS products_asset ON products(asset_id);
      PRAGMA user_version = 1;
    `);
  } catch (error) {
    database?.close();
    lease.close();
    throw error;
  }
  const db = database;

  function transaction<T>(write: () => T): T {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = write();
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  function row(id: string): ProductRow {
    const current = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
    if (!current) throw missing();
    return current as unknown as ProductRow;
  }

  function represent(entry: ProductRow) {
    const product: CatalogProduct = {
      ...JSON.parse(entry.draft),
      id: entry.id,
    };
    if (product.image?.kind === "stored")
      product.image.src = mediaUrl(product.image.assetId);
    return { product, etag: `"${entry.id}:${entry.revision}"` };
  }

  function checkVersion(entry: ProductRow, etag: string) {
    if (etag !== represent(entry).etag) {
      throw new CatalogHttpError(412, {
        code: "CONFLICT",
        message: "El producto cambió desde que lo abriste.",
      });
    }
  }

  function persist(id: string, draft: ProductDraft, revision: number) {
    const image = draft.image;
    const asset = image?.kind === "stored" ? image.assetId : null;
    if (asset && !db.prepare("SELECT 1 FROM assets WHERE id = ?").get(asset)) {
      throw new CatalogHttpError(422, {
        code: "INVALID_INPUT",
        field: "image",
        message: "La foto cargada ya no está disponible.",
      });
    }
    const value =
      image?.kind === "stored"
        ? {
            ...draft,
            image: { kind: "stored", assetId: image.assetId, alt: image.alt },
          }
        : draft;
    db.prepare(
      `
      INSERT INTO products (id, draft, asset_id, revision) VALUES (?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET draft = excluded.draft, asset_id = excluded.asset_id, revision = excluded.revision
    `,
    ).run(id, JSON.stringify(value), asset, revision);
    if (asset)
      db.prepare("UPDATE assets SET unreferenced_at = NULL WHERE id = ?").run(
        asset,
      );
    return represent(row(id));
  }

  function markUnreferenced(id: string | null) {
    if (id)
      db.prepare(
        `
      UPDATE assets SET unreferenced_at = ?
      WHERE id = ? AND unreferenced_at IS NULL AND NOT EXISTS (SELECT 1 FROM products WHERE asset_id = ?)
    `,
      ).run(now(), id, id);
  }

  function saveImage(bytes: Buffer) {
    const id = randomUUID();
    const name = join(media, `${id}.webp`);
    const temporary = `${name}.tmp`;
    try {
      const fd = openSync(temporary, "wx");
      try {
        writeFileSync(fd, bytes);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      renameSync(temporary, name);
      if (process.platform !== "win32") {
        const dir = openSync(media, "r");
        try {
          fsyncSync(dir);
        } finally {
          closeSync(dir);
        }
      }
      db.prepare("INSERT INTO assets VALUES (?, ?)").run(id, now());
      return id;
    } finally {
      rmSync(temporary, { force: true });
    }
  }

  return {
    list() {
      const rows = db
        .prepare("SELECT * FROM products ORDER BY rowid")
        .all() as unknown as ProductRow[];
      return rows.map((entry) => represent(entry).product);
    },
    get: (id: string) => represent(row(id)),
    create: (draft: ProductDraft) =>
      transaction(() => persist(randomUUID(), draft, 1)),
    update: (id: string, draft: ProductDraft, etag: string) =>
      transaction(() => {
        const current = row(id);
        checkVersion(current, etag);
        const next = persist(id, draft, current.revision + 1);
        markUnreferenced(current.asset_id);
        return next;
      }),
    delete: (id: string, etag: string) =>
      transaction(() => {
        const current = row(id);
        checkVersion(current, etag);
        db.prepare("DELETE FROM products WHERE id = ?").run(id);
        markUnreferenced(current.asset_id);
      }),
    saveImage,
    readImage(id: string) {
      if (
        !assetPattern.test(id) ||
        !db.prepare("SELECT 1 FROM assets WHERE id = ?").get(id)
      )
        throw missing();
      return readFileSync(join(media, `${id}.webp`));
    },
    cleanup(apply = false) {
      const cutoff = now() - grace;
      const known = new Set(
        db
          .prepare("SELECT id FROM assets")
          .all()
          .map(({ id }) => id),
      );
      const eligible = db
        .prepare(
          `
        SELECT id FROM assets WHERE unreferenced_at <= ?
        AND NOT EXISTS (SELECT 1 FROM products WHERE products.asset_id = assets.id)
      `,
        )
        .all(cutoff)
        .map(({ id }) => String(id));
      const orphanFiles = readdirSync(media, { withFileTypes: true })
        .filter((entry) => {
          const id = entry.name.replace(/\.webp(?:\.tmp)?$/, "");
          return (
            entry.isFile() &&
            assetPattern.test(id) &&
            entry.name !== id &&
            (entry.name.endsWith(".tmp") || !known.has(id)) &&
            statSync(join(media, entry.name)).mtimeMs <= cutoff
          );
        })
        .map(({ name }) => name);
      const files = [...eligible.map((id) => `${id}.webp`), ...orphanFiles];
      if (apply) {
        transaction(() => {
          const remove = db.prepare("DELETE FROM assets WHERE id = ?");
          for (const id of eligible) remove.run(id);
        });
        for (const name of files) rmSync(join(media, name), { force: true });
      }
      return files;
    },
    close() {
      try {
        db.close();
      } finally {
        lease.close();
      }
    },
  };
}
