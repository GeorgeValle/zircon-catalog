import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import sharp from "sharp";
import { parseProductDraft } from "../../packages/catalog/src/parse-product-draft.ts";
import {
  CatalogHttpError,
  mediaUrl,
  openCatalog,
  assetPattern,
} from "./store.ts";

const fileLimit = 5 * 1024 * 1024;
const multipartLimit = fileLimit + 64 * 1024;
const pixelLimit = 25_000_000;
const jsonLimit = 64 * 1024;

// Ignore the client-supplied MIME type and filename. Sharp still validates
// the complete image after this cheap, bounded container check.
function staticFormat(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
    return "jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))) {
    // A decoder can silently flatten APNG to the first frame.
    for (let offset = 8; offset + 12 <= bytes.length;) {
      const chunk = bytes.toString("latin1", offset + 4, offset + 8);
      if (chunk === "acTL" || chunk === "fcTL" || chunk === "fdAT")
        return "unsupported";
      offset += 12 + bytes.readUInt32BE(offset);
      if (chunk === "IEND" && offset <= bytes.length) return "png";
    }
  }
  if (
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.toString("latin1", 8, 12) === "WEBP" &&
    bytes.readUInt32LE(4) + 8 === bytes.length &&
    ["VP8 ", "VP8L", "VP8X"].includes(bytes.toString("latin1", 12, 16))
  ) {
    if (bytes.toString("latin1", 12, 16) === "VP8X" && bytes[20] & 2)
      return "unsupported";
    return "webp";
  }
  const prefix = bytes.toString("latin1", 0, 64);
  // Preserve 415 for recognizable excluded media and 422 for invalid bytes.
  if (
    /^(GIF8|.{4}ftyp|\s*<(svg|\?xml))/.test(prefix) ||
    ["49492a00", "4d4d002a"].includes(bytes.toString("hex", 0, 4))
  )
    return "unsupported";
}

function invalid(status: number, message: string, field?: "image") {
  return new CatalogHttpError(status, {
    code: "INVALID_INPUT",
    message,
    field,
  });
}

async function body(req: IncomingMessage, limit: number): Promise<Buffer> {
  if (Number(req.headers["content-length"]) > limit)
    throw invalid(413, "El cuerpo excede el límite permitido.");
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit)
      throw invalid(413, "El cuerpo excede el límite permitido.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}

async function draft(req: IncomingMessage) {
  const bytes = await body(req, jsonLimit);
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString("utf8"));
  } catch {
    throw invalid(400, "JSON inválido.");
  }
  const result = parseProductDraft(value);
  if (!result.ok) throw new CatalogHttpError(422, result.error);
  return result.value;
}

async function photo(req: IncomingMessage) {
  const type = req.headers["content-type"];
  if (!type?.toLowerCase().startsWith("multipart/form-data;"))
    throw invalid(415, "Usá multipart/form-data.", "image");
  const bytes = await body(req, multipartLimit);
  let data: FormData;
  try {
    data = await new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": type },
    }).formData();
  } catch {
    throw invalid(400, "No se pudo leer el formulario multipart.", "image");
  }

  const file = data.get("file");
  const alt = data.get("alt");
  if (
    data.getAll("file").length !== 1 ||
    !(file instanceof File) ||
    data.getAll("alt").length !== 1 ||
    typeof alt !== "string"
  ) {
    throw invalid(422, "Enviá un archivo y su texto alternativo.", "image");
  }
  if (file.size > fileLimit)
    throw invalid(413, "La foto supera 5 MiB.", "image");
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    const format = staticFormat(bytes);
    if (!format || format === "unsupported")
      throw invalid(
        format ? 415 : 422,
        "Usá JPEG, PNG o WebP estático.",
        "image",
      );
    const original = sharp(bytes, {
      limitInputPixels: pixelLimit,
      failOn: "warning",
    });
    const metadata = await original.metadata();
    if (
      metadata.format !== format ||
      (metadata.pages ?? 1) > 1 ||
      !metadata.width ||
      !metadata.height ||
      metadata.width * metadata.height > pixelLimit
    ) {
      throw invalid(
        415,
        "Usá JPEG, PNG o WebP estático de hasta 25 megapíxeles.",
        "image",
      );
    }
    return { alt, bytes: await original.rotate().webp().toBuffer() };
  } catch (error) {
    if (error instanceof CatalogHttpError) throw error;
    throw invalid(422, "La foto es inválida o supera 25 megapíxeles.", "image");
  }
}

function json(
  res: ServerResponse,
  status: number,
  data: unknown,
  headers = {},
) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(JSON.stringify(data));
}

function version(req: IncomingMessage) {
  const tag = req.headers["if-match"];
  if (!tag || tag === "*")
    throw new CatalogHttpError(428, {
      code: "CONFLICT",
      message: "Consultá la versión vigente del producto.",
    });
  return tag;
}

export function createCatalogServer(
  directory: string,
  onError = console.error,
) {
  // libvips permissions are process-wide. Restrict both local API entry points.
  sharp.block({ operation: ["VipsForeignLoad"] });
  sharp.unblock({
    operation: [
      "VipsForeignLoadJpegBuffer",
      "VipsForeignLoadPngBuffer",
      "VipsForeignLoadWebpBuffer",
    ],
  });
  const store = openCatalog(directory);
  const server = createServer(async (req, res) => {
    try {
      const pathname = (req.url ?? "").split("?")[0];
      const method = req.method;
      const origin = req.headers.origin;
      const loopback = /^127\.0\.0\.1(?::\d+)?$|^localhost(?::\d+)?$/;
      const host = req.headers.host ?? "";
      if (
        !loopback.test(host) ||
        (method !== "GET" &&
          (req.headers["sec-fetch-site"] === "cross-site" ||
            (origin && origin !== `http://${host}`)))
      ) {
        throw new CatalogHttpError(403, { code: "FORBIDDEN" });
      }
      if (pathname === "/api/catalog/products") {
        if (method === "GET") return json(res, 200, store.list());
        if (method === "POST") {
          const { product, etag } = store.create(await draft(req));
          return json(res, 201, product, {
            ETag: etag,
            Location: `${pathname}/${product.id}`,
          });
        }
      }
      if (pathname.startsWith("/api/catalog/products/")) {
        const id = pathname.slice("/api/catalog/products/".length);
        if (assetPattern.test(id)) {
          if (method === "GET") {
            const { product, etag } = store.get(id);
            return json(res, 200, product, { ETag: etag });
          }
          if (method === "PUT") {
            const tag = version(req);
            const { product, etag } = store.update(id, await draft(req), tag);
            return json(res, 200, product, { ETag: etag });
          }
          if (method === "DELETE") {
            store.delete(id, version(req));
            res.writeHead(204, { "Cache-Control": "no-store" }).end();
            return;
          }
        }
      }
      if (pathname === "/api/catalog/images" && method === "POST") {
        const { bytes, alt } = await photo(req);
        const assetId = store.saveImage(bytes);
        const src = mediaUrl(assetId);
        return json(
          res,
          201,
          { kind: "stored", assetId, src, alt },
          { Location: src },
        );
      }
      const image = /^\/media\/catalog\/([a-f0-9-]+)\.webp$/.exec(pathname);
      if (image && method === "GET") {
        const bytes = store.readImage(image[1]);
        res
          .writeHead(200, {
            "Content-Type": "image/webp",
            "Content-Length": bytes.length,
            "X-Content-Type-Options": "nosniff",
          })
          .end(bytes);
        return;
      }
      throw new CatalogHttpError(404, { code: "NOT_FOUND" });
    } catch (error) {
      if (error instanceof CatalogHttpError) {
        if (error.status === 413 || !req.complete) {
          res.setHeader("Connection", "close");
          req.resume();
        }
        return json(res, error.status, error.detail);
      }
      onError(error);
      return json(res, 503, {
        code: "UNAVAILABLE",
        message: "El servidor no pudo completar la operación.",
      });
    }
  });
  server.once("close", () => store.close());
  return server;
}
