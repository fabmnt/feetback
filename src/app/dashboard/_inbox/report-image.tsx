import Image from "next/image";

import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { locateSelectedElement } from "./evidence";
import type { ReportMedia } from "./issue-types";

// Uploaded images don't store their size; CSS uses the real one once loaded.
const FALLBACK_SIZE = { width: 1280, height: 800 };

/** A thumbnail that opens the full image with the Selected Element marked. */
export function ReportImage({
  media,
  url,
  highlight,
}: {
  media: ReportMedia;
  url: string;
  highlight: ReturnType<typeof locateSelectedElement>;
}) {
  const title =
    media.kind === "screenshot"
      ? "Screenshot"
      : (media.name ?? "Uploaded image");
  const isLocalDevelopmentImage =
    process.env.NODE_ENV === "development" &&
    /^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//.test(url);
  const marker = highlight ? (
    <span
      aria-hidden="true"
      style={highlight}
      className="absolute rounded-sm ring-2 ring-pink"
    />
  ) : null;

  return (
    <Dialog>
      <DialogTrigger
        aria-label={`Open ${title}`}
        className="relative block w-44 cursor-zoom-in overflow-hidden rounded-lg border border-line transition-shadow hover:ring-2 hover:ring-grape focus-visible:ring-2 focus-visible:ring-grape"
        // With a marker the whole image is shown, so percentages stay right.
        style={{
          aspectRatio: highlight
            ? `${media.width} / ${media.height}`
            : "16 / 10",
        }}
      >
        <Image
          src={url}
          alt=""
          fill
          unoptimized={isLocalDevelopmentImage}
          sizes="176px"
          className="object-cover object-top"
        />
        {marker}
      </DialogTrigger>
      <DialogContent className="max-w-5xl">
        <DialogTitle>{title}</DialogTitle>
        <div className="min-h-0 overflow-auto rounded-lg border border-line">
          <div className="relative mx-auto w-fit">
            <Image
              src={url}
              alt={
                media.kind === "screenshot"
                  ? "Screenshot attached to this Feedback Item"
                  : title
              }
              width={media.width ?? FALLBACK_SIZE.width}
              height={media.height ?? FALLBACK_SIZE.height}
              unoptimized
              className="h-auto max-w-full"
            />
            {marker}
          </div>
        </div>
        {highlight ? (
          <p className="text-ink-soft text-xs">
            The pink outline marks the Selected Element.
          </p>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
