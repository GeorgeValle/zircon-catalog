// @vitest-environment node

import { describe, expect, it } from "vitest";
import { parseProductDraft } from "./index.js";

const draft = {
  title: "Taza Nube",
  description: "Cerámica esmaltada.",
  price: { amountMinor: 1_850_000, currency: "ARS" },
};

describe("parseProductDraft", () => {
  it("returns the writable fields and trims the title", () => {
    expect(
      parseProductDraft({
        ...draft,
        id: "assigned-by-backend",
        title: " Taza Nube ",
      }),
    ).toEqual({ ok: true, value: draft });
  });

  it.each([null, [], "", undefined])(
    "rejects a non-object draft (%j)",
    (input) => {
      expect(parseProductDraft(input)).toEqual({
        ok: false,
        error: { code: "INVALID_INPUT" },
      });
    },
  );

  it("identifies invalid text fields", () => {
    expect(parseProductDraft({ ...draft, title: "  " })).toMatchObject({
      ok: false,
      error: { field: "title" },
    });
    expect(parseProductDraft({ ...draft, description: null })).toMatchObject({
      ok: false,
      error: { field: "description" },
    });
  });

  it.each([
    { amountMinor: 0, currency: "ARS" },
    { amountMinor: 1200, currency: "JPY" },
    { amountMinor: 2375, currency: "KWD" },
  ])("preserves valid minor units (%j)", (price) => {
    expect(parseProductDraft({ ...draft, price })).toMatchObject({
      ok: true,
      value: { price },
    });
  });

  it.each([-1, 2.5, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, "150"])(
    "rejects an invalid amount (%j)",
    (amountMinor) => {
      expect(
        parseProductDraft({
          ...draft,
          price: { amountMinor, currency: "ARS" },
        }),
      ).toMatchObject({ ok: false, error: { field: "price" } });
    },
  );

  it.each(["ars", "AR", "AR1", "ARS "])(
    "rejects invalid currency syntax (%s)",
    (currency) => {
      expect(
        parseProductDraft({ ...draft, price: { amountMinor: 150, currency } }),
      ).toMatchObject({ ok: false, error: { field: "price" } });
    },
  );

  it.each([
    "/productos/taza-nube.webp",
    "https://media.example.com/tazas/nube.webp",
  ])("accepts a linked image (%s)", (src) => {
    const image = { kind: "linked", src, alt: "Taza de cerámica blanca" };
    expect(parseProductDraft({ ...draft, image })).toEqual({
      ok: true,
      value: { ...draft, image },
    });
  });

  it("preserves the asset ID and the display URL independently", () => {
    const image = {
      kind: "stored",
      src: "https://media.example.com/serve/image?token=short-lived",
      alt: "",
      assetId: "taza-nube-173",
    };
    expect(parseProductDraft({ ...draft, image })).toEqual({
      ok: true,
      value: { ...draft, image },
    });
  });

  it.each([
    "//media.example.com/image.webp",
    "/\\media.example.com/image.webp",
    "https://name:password@media.example.com/image.webp",
    "https://",
    "/img/con espacios.png",
    "file:///tmp/photo.png",
    "data:image/png;base64,AA==",
    "blob:https://example.com/temporary-id",
  ])("rejects an unsupported image source (%s)", (src) => {
    expect(
      parseProductDraft({ ...draft, image: { kind: "linked", src, alt: "" } }),
    ).toMatchObject({ ok: false, error: { field: "image" } });
  });

  it("requires a text alternative and an asset ID for managed images", () => {
    const image = { kind: "stored", src: "/productos/taza-nube.webp" };
    expect(
      parseProductDraft({
        ...draft,
        image: { ...image, alt: "", assetId: " " },
      }),
    ).toMatchObject({ ok: false, error: { field: "image" } });
    expect(
      parseProductDraft({ ...draft, image: { ...image, assetId: "asset-1" } }),
    ).toMatchObject({ ok: false, error: { field: "image" } });
  });
});
