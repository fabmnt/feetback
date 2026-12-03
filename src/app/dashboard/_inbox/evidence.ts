// Turns the stored context of a Feedback Item into what Users read.
import { formatToken } from "@/lib/feedback-types";
import { CONFIDENCE_THRESHOLD } from "../../../../convex/lib/triageConfig";
import { formatPercent } from "./format";
import type { IssueReport, ReportMedia } from "./issue-types";

type ImageBox = { left: string; top: string; width: string; height: string };

export function locateSelectedElement(
  media: Pick<
    ReportMedia,
    "kind" | "width" | "height" | "selectedElementBounds"
  >,
): ImageBox | null {
  const { selectedElementBounds: box, width, height } = media;

  if (media.kind !== "screenshot" || !box || !width || !height) return null;

  const left = Math.max(0, box.x);
  const top = Math.max(0, box.y);
  const visibleWidth = Math.min(width, box.x + box.width) - left;
  const visibleHeight = Math.min(height, box.y + box.height) - top;
  if (!(visibleWidth > 0 && visibleHeight > 0)) return null;

  const percent = (value: number, total: number) => `${(value / total) * 100}%`;
  return {
    left: percent(left, width),
    top: percent(top, height),
    width: percent(visibleWidth, width),
    height: percent(visibleHeight, height),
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
