import { describe, expect, it } from "vitest";

import { describeBrowser, locateSelectedElement } from "./evidence";

const item = {
  pageContext: { viewport: { width: 1000, height: 800 } },
  selectedElement: {
    tagName: "button",
    boundingBox: { x: 100, y: 200, width: 50, height: 40 },
  },
};

const screenshot = { kind: "screenshot", width: 2000, height: 1600 } as const;

describe("Selected Element in a Screenshot", () => {
  it("is placed in percentages, whatever the device pixel ratio", () => {
    expect(locateSelectedElement(item, screenshot)).toEqual({
      left: "10%",
      top: "25%",
      width: "5%",
      height: "5%",
    });
  });

  it.each([
    ["the page is taller than the viewport", { ...screenshot, height: 4000 }],
    ["the image does not span the viewport", { ...screenshot, width: 1240 }],
    ["the image size is unknown", { kind: "screenshot" } as const],
    [
      "the image was uploaded",
      { ...screenshot, kind: "uploaded_image" } as const,
    ],
  ])("is not marked when %s", (_, media) => {
    expect(locateSelectedElement(item, media)).toBeNull();
  });

  it("is not marked when it is outside the image", () => {
    const outside = {
      ...item,
      selectedElement: {
        tagName: "button",
        boundingBox: { x: 100, y: -20, width: 50, height: 40 },
      },
    };
    expect(locateSelectedElement(outside, screenshot)).toBeNull();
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
