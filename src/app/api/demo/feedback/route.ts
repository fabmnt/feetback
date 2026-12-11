import { DEMO_SANDBOX_CLIENT_KEY } from "@/lib/demo-sandbox";
import {
  normalizeFeedbackType,
  validateFeedbackSubmission,
} from "@/lib/feedback-contract";

export async function OPTIONS(request: Request) {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

/**
 * Isolated demo endpoint that validates Feedback Submissions with the same
 * contract as production and returns an ephemeral response without writing to
 * Convex or any persistent storage.
 */
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return jsonResponse(
      { errors: ["Request body must be valid JSON."] },
      400,
      origin,
    );
  }

  const validation = validateFeedbackSubmission(body);

  if (!validation.ok) {
    return jsonResponse({ errors: validation.errors }, 400, origin);
  }

  const { submission } = validation;

  return jsonResponse(
    {
      id: `demo_${crypto.randomUUID()}`,
      demo: true,
      clientKey: DEMO_SANDBOX_CLIENT_KEY,
      content: submission.content,
      type: normalizeFeedbackType(submission.type),
      reporterIdentity: submission.reporterIdentity,
      developmentContext: submission.developmentContext,
      pageContext: submission.pageContext,
      screenshot: submission.screenshot
        ? {
            kind: "screenshot",
            capturedAt: submission.screenshot.capturedAt,
            width: submission.screenshot.width,
            height: submission.screenshot.height,
            selectedElementBounds: submission.screenshot.selectedElementBounds,
          }
        : null,
      selectedElement: submission.selectedElement ?? null,
      uploadedImages: (submission.uploadedImages ?? []).map((image) => ({
        name: image.name,
        type: image.type,
        size: image.size,
      })),
      submittedAt: new Date().toISOString(),
    },
    201,
    origin,
  );
}

function jsonResponse(body: unknown, status: number, origin: string | null) {
  return Response.json(body, {
    status,
    headers: corsHeaders(origin),
  });
}

function corsHeaders(origin: string | null) {
  return {
    ...(origin ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}
