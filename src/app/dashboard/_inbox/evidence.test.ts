import { describe, expect, it } from "vitest";

import { describeBrowser, locateSelectedElement } from "./evidence";

const screenshot = {
  kind: "screenshot",
  width: 2000,
  height: 1600,
  selectedElementBounds: { x: 200, y: 400, width: 100, height: 80 },
} as const;

describe("Selected Element in a Screenshot", () => {
  it("does not guess the scale from the width of an older screenshot", () => {
    expect(
      locateSelectedElement({
        ...screenshot,
        selectedElementBounds: undefined,
      }),
    ).toBeNull();
  });

  it("uses the full image dimensions to place the marker", () => {
    expect(locateSelectedElement(screenshot)).toEqual({
      left: "10%",
      top: "25%",
      width: "5%",
      height: "5%",
    });
  });

  it.each([
    ["the image size is unknown", { kind: "screenshot" } as const],
    [
      "the image was uploaded",
      { ...screenshot, kind: "uploaded_image" } as const,
    ],
  ])("is not marked when %s", (_, media) => {
    expect(locateSelectedElement(media)).toBeNull();
  });

  it("is not marked when it is outside the image", () => {
    const outside = {
      ...screenshot,
      selectedElementBounds: { x: 100, y: -40, width: 50, height: 20 },
    };
    expect(locateSelectedElement(outside)).toBeNull();
  });

  it("clips an element partly outside the image", () => {
    const partial = {
      ...screenshot,
      selectedElementBounds: { x: 200, y: -80, width: 100, height: 160 },
    };
    expect(locateSelectedElement(partial)).toEqual({
      left: "10%",
      top: "0%",
      width: "5%",
      height: "5%",
    });
  });
});

describe("Browser names", () => {
  it.each([
    ["Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0", "Edge 131"],
    ["Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36", "Chrome 131"],
    ["Mozilla/5.0 Version/18.1 Safari/605.1.15", "Safari 18"],
    ["curl/8", "curl/8"],
  ])("%s", (userAgent, expected) => {
    expect(describeBrowser(userAgent)).toBe(expected);
  });
});
