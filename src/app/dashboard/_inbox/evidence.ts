// Turns the stored context of a Feedback Item into what Users read.
import { formatToken } from "@/lib/feedback-types";
import { CONFIDENCE_THRESHOLD } from "../../../../convex/lib/triageConfig";
import { formatPercent } from "./format";
import type { IssueReport, ReportMedia } from "./issue-types";

type ImageBox = { left: string; top: string; width: string; height: string };

// Device pixel ratios come in steps of 0.25; this absorbs rounding.
const PIXEL_RATIO_STEP = 0.25;
const PIXEL_RATIO_TOLERANCE = 0.02;

/**
 * Where the Selected Element is inside a Screenshot, in CSS percentages.
 *
 * The bounding box is relative to the viewport but the Screenshot shows the
 * whole page, and the scroll position is not stored. The place is therefore
 * only known when the page fits the viewport; otherwise returns null.
 */
export function locateSelectedElement(
  item: Pick<IssueReport, "pageContext" | "selectedElement">,
  media: Pick<ReportMedia, "kind" | "width" | "height">,
): ImageBox | null {
  const box = item.selectedElement?.boundingBox;
  const viewport = item.pageContext?.viewport;

  if (
    media.kind !== "screenshot" ||
    !box ||
    !viewport?.width ||
    !media.width ||
    !media.height
  ) {
    return null;
  }

  const pixelRatio = media.width / viewport.width;
  const nearestRatio =
    Math.round(pixelRatio / PIXEL_RATIO_STEP) * PIXEL_RATIO_STEP;
  const isFullWidth =
    nearestRatio > 0 &&
    Math.abs(pixelRatio - nearestRatio) <= PIXEL_RATIO_TOLERANCE;
  const imageHeight = media.height / pixelRatio;
  const fitsViewport =
    imageHeight <= viewport.height * (1 + PIXEL_RATIO_TOLERANCE);
  const isInsideImage =
    box.x >= 0 &&
    box.y >= 0 &&
    box.x + box.width <= viewport.width &&
    box.y + box.height <= imageHeight;

  if (!isFullWidth || !fitsViewport || !isInsideImage) {
    return null;
  }

  const percent = (value: number, total: number) => `${(value / total) * 100}%`;
  return {
    left: percent(box.x, viewport.width),
    top: percent(box.y, imageHeight),
    width: percent(box.width, viewport.width),
    height: percent(box.height, imageHeight),
  };
}

// Order matters: Edge and Opera also say Chrome, and Chrome also says Safari.
const BROWSERS = [
  [/Edg\/(\d+)/, "Edge"],
  [/OPR\/(\d+)/, "Opera"],
  [/Firefox\/(\d+)/, "Firefox"],
  [/Chrome\/(\d+)/, "Chrome"],
  [/Version\/(\d+).*Safari/, "Safari"],
] as const;

export function describeBrowser(userAgent: string) {
  for (const [pattern, name] of BROWSERS) {
    const version = userAgent.match(pattern)?.[1];
    if (version) {
      return `${name} ${version}`;
    }
  }
  return userAgent;
}

export function describeEvidence(item: IssueReport) {
  const { pageContext, selectedElement, developmentContext } = item;
  const box = selectedElement?.boundingBox;
  const viewport = pageContext?.viewport;
  const rows: Array<[label: string, value: string | undefined]> = [
    ["URL", pageContext?.url],
    [
      "Element",
      selectedElement &&
        (selectedElement.selectorPath ?? selectedElement.tagName),
    ],
    ["Label", selectedElement?.label],
    ["Box", box && `${box.width}×${box.height} at ${box.x}, ${box.y}`],
    [
      "Build",
      developmentContext &&
        `${developmentContext.branch} @ ${developmentContext.commit}`,
    ],
    ["Viewport", viewport && `${viewport.width}×${viewport.height}`],
    [
      "Browser",
      pageContext?.userAgent && describeBrowser(pageContext.userAgent),
    ],
  ];

  return rows.filter((row): row is [string, string] => Boolean(row[1]));
}

export function isLowConfidence(confidence: number) {
  return confidence < CONFIDENCE_THRESHOLD;
}

/** Explains why an issue is flagged, from the reports AI was unsure about. */
export function describeReviewReason(items: IssueReport[]) {
  for (const { triage, reporterType, type } of items) {
    const { typeConfidence, groupingConfidence } = triage ?? {};

    if (
      groupingConfidence !== undefined &&
      isLowConfidence(groupingConfidence)
    ) {
      return `AI was only ${formatPercent(groupingConfidence)} sure whether a report belongs to another issue, so it stayed here.`;
    }
    if (typeConfidence !== undefined && isLowConfidence(typeConfidence)) {
      return `AI was only ${formatPercent(typeConfidence)} sure about the type, so it kept "${formatToken(reporterType ?? type)}".`;
    }
  }

  return "AI was unsure about the type or grouping.";
}
