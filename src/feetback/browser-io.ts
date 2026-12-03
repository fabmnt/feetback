import html2canvas from "html2canvas";

import type {
  ElementContext,
  FeedbackSubmission,
  ScreenshotAttachment,
  UploadedImage,
} from "../lib/feedback-types";

export const HOST_ID = "feetback-shadow-host";
export const PRIVACY_MASK_SELECTOR =
  "[data-feetback-mask], [data-feetback-privacy-mask]";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DATA_URL_BYTES = 5 * 1024 * 1024;
const SUBMIT_TIMEOUT_MS = 10_000;
const SUPPORTED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
]);

type ElementPath = Array<{ tag: string; index: number }>;

export async function captureScreenshotAttachment(
  doc: Document,
  selectedElement?: Element,
): Promise<ScreenshotAttachment> {
  const scale = doc.defaultView?.devicePixelRatio || 1;
  const selectedElementPath =
    selectedElement && screenshotElementPath(doc.body, selectedElement);
  let selectedElementBounds: ScreenshotAttachment["selectedElementBounds"];

  const canvas = await html2canvas(doc.body, {
    backgroundColor: null,
    logging: false,
    scale,
    ignoreElements: isExcludedFromScreenshot,
    onclone: (clonedDocument) => {
      for (const maskedElement of clonedDocument.querySelectorAll(
        PRIVACY_MASK_SELECTOR,
      )) {
        if (maskedElement instanceof HTMLElement) {
          maskedElement.style.visibility = "hidden";
        }
      }

      if (!selectedElementPath) return;
      const selected = findClonedElement(
        clonedDocument.body,
        selectedElementPath,
      );
      const cloneWindow = clonedDocument.defaultView;
      if (!selected || !cloneWindow) return;

      const rect = selected.getBoundingClientRect();
      selectedElementBounds = {
        x: (rect.left + cloneWindow.scrollX) * scale,
        y: (rect.top + cloneWindow.scrollY) * scale,
        width: rect.width * scale,
        height: rect.height * scale,
      };
    },
  });

  const dataUrl = canvas.toDataURL("image/png");
  if (!isWithinDataUrlByteLimit(dataUrl)) {
    throw new Error("Screenshot must be 5 MB or smaller.");
  }

  return {
    dataUrl,
    capturedAt: new Date().toISOString(),
    width: canvas.width,
    height: canvas.height,
    ...(selectedElementBounds ? { selectedElementBounds } : {}),
  };
}

function isExcludedFromScreenshot(element: Element) {
  return (
    element.id === HOST_ID ||
    element.hasAttribute("data-html2canvas-ignore") ||
    Boolean(element.closest(PRIVACY_MASK_SELECTOR))
  );
}

function screenshotElementPath(body: HTMLElement, element: Element) {
  const path: ElementPath = [];
  let current: Element | null = element;
  while (current && current !== body) {
    const tag = current.localName;
    if (
      isExcludedFromScreenshot(current) ||
      current.parentElement?.shadowRoot ||
      tag === "script" ||
      tag.includes("-")
    ) {
      return;
    }

    const sameTag = Array.from(current.parentElement?.children ?? []).filter(
      (sibling) =>
        sibling.localName === tag && !isExcludedFromScreenshot(sibling),
    );
    path.unshift({ tag, index: sameTag.indexOf(current) });
    current = current.parentElement;
  }

  if (current === body) return path;
}

function findClonedElement(body: HTMLElement, path: ElementPath) {
  let element: Element = body;
  for (const { tag, index } of path) {
    const child = Array.from(element.children).filter(
      ({ localName }) => localName === tag,
    )[index];
    if (!child) return;
    element = child;
  }
  return element;
}

export function getSelectableElement(element: Element | null) {
  if (
    !element ||
    element.id === HOST_ID ||
    element.closest(`#${HOST_ID}`) ||
    isInsideFeetbackShadowRoot(element) ||
    element.closest(PRIVACY_MASK_SELECTOR)
  ) {
    return null;
  }

  return element;
}

export function readElementContext(element: Element): ElementContext {
  const rect = element.getBoundingClientRect();
  const label = readSafeElementLabel(element);

  return {
    tagName: element.tagName.toLowerCase(),
    label,
    selectorPath: buildSelectorPath(element),
    boundingBox: {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    },
    highlightContext: label
      ? `${element.tagName.toLowerCase()} "${label}"`
      : element.tagName.toLowerCase(),
  };
}

type UploadMessages = {
  unsupportedType: string;
  tooLarge: string;
  unreadable: string;
};

export async function readUploadedImages(
  files: FileList | null,
  messages: UploadMessages,
) {
  if (!files || files.length === 0) {
    return { images: [] as UploadedImage[], error: "" };
  }

  let error = "";
  const acceptedFiles = Array.from(files).filter((file) => {
    if (!SUPPORTED_IMAGE_TYPES.has(file.type)) {
      error = messages.unsupportedType;
      return false;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      error = messages.tooLarge;
      return false;
    }

    return true;
  });

  try {
    return {
      images: await Promise.all(
        acceptedFiles.map((file) => readUploadedImage(file, messages)),
      ),
      error,
    };
  } catch (caughtError) {
    return {
      images: [] as UploadedImage[],
      error:
        caughtError instanceof Error
          ? caughtError.message
          : messages.unreadable,
    };
  }
}

export async function postFeedbackSubmission(
  win: Window,
  apiUrl: string,
  submission: FeedbackSubmission,
) {
  const controller = new AbortController();
  const timeoutId = win.setTimeout(() => controller.abort(), SUBMIT_TIMEOUT_MS);

  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(submission),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error("Feedback Submission failed.");
    }

    return await response.json();
  } finally {
    win.clearTimeout(timeoutId);
  }
}

function readSafeElementLabel(element: Element) {
  if (element.closest(PRIVACY_MASK_SELECTOR)) {
    return undefined;
  }

  const ariaLabel = element.getAttribute("aria-label")?.trim();
  if (ariaLabel) {
    return truncate(ariaLabel, 80);
  }

  if (element instanceof HTMLInputElement && element.type !== "password") {
    return truncate(
      element.placeholder ||
        element.name ||
        element.getAttribute("aria-label") ||
        element.id,
      80,
    );
  }

  if (element instanceof HTMLTextAreaElement) {
    return truncate(element.placeholder || element.name, 80);
  }

  return truncate((element.textContent || "").replace(/\s+/g, " ").trim(), 80);
}

function buildSelectorPath(element: Element) {
  const parts: string[] = [];
  let current: Element | null = element;
  const body = element.ownerDocument.body;

  while (current && current !== body && parts.length < 5) {
    const tagName = current.tagName.toLowerCase();
    const id =
      current.id && current.id !== HOST_ID ? `#${cssEscape(current.id)}` : "";
    const className = Array.from(current.classList)
      .slice(0, 2)
      .map((value) => `.${cssEscape(value)}`)
      .join("");
    const siblingIndex = Array.from(current.parentElement?.children ?? [])
      .filter((sibling) => sibling.tagName === current?.tagName)
      .indexOf(current);

    parts.unshift(
      `${tagName}${id}${className}${siblingIndex > 0 ? `:nth-of-type(${siblingIndex + 1})` : ""}`,
    );
    current = current.parentElement;
  }

  return parts.join(" > ");
}

function readUploadedImage(file: File, messages: UploadMessages) {
  return new Promise<UploadedImage>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("error", () =>
      reject(new Error(messages.unreadable)),
    );
    reader.addEventListener("load", () => {
      const dataUrl = String(reader.result);
      if (!isWithinDataUrlByteLimit(dataUrl)) {
        reject(new Error(messages.tooLarge));
        return;
      }

      resolve({
        name: file.name,
        type: file.type,
        size: file.size,
        dataUrl,
      });
    });
    reader.readAsDataURL(file);
  });
}

function isInsideFeetbackShadowRoot(element: Element) {
  const root = element.getRootNode();
  return root instanceof ShadowRoot && root.host.id === HOST_ID;
}

function isWithinDataUrlByteLimit(dataUrl: string) {
  return new TextEncoder().encode(dataUrl).byteLength <= MAX_DATA_URL_BYTES;
}

function truncate(value: string | undefined, maxLength: number) {
  if (!value) {
    return undefined;
  }

  return value.length > maxLength
    ? `${value.slice(0, maxLength - 1)}...`
    : value;
}

function cssEscape(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "\\$&");
}
