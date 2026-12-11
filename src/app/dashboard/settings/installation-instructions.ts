const dateFormatter = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function buildEmbedSnippet(clientKey: string, embedOrigin: string) {
  return `<script>
  window.FeetbackSettings = {
    clientKey: "${clientKey}",
    apiUrl: "${embedOrigin}/api/feedback"
  };
</script>
<script src="${embedOrigin}/feetback.js" async></script>`;
}

export function buildInstallationInstructions(
  app: {
    name: string;
    clientKey: string;
    allowedOrigins: readonly string[];
  },
  embedOrigin: string,
) {
  const snippet = buildEmbedSnippet(app.clientKey, embedOrigin);
  const originsStep =
    app.allowedOrigins.length > 0
      ? `1. Confirm Allowed Origins in Feetback Settings (${app.allowedOrigins.join(", ")}).`
      : "1. Add at least one Allowed Origin (for example https://app.example.com) in Feetback Settings and save.";

  return [
    `# Feetback installation for ${app.name}`,
    "",
    `Client Key: ${app.clientKey}`,
    "",
    "## Steps",
    originsStep,
    "2. Paste this embed snippet right before the closing </body> tag:",
    "",
    "```html",
    snippet,
    "```",
    "",
    "3. Open the Feedback Button in your app and send a test Feedback Item. Installation status updates automatically after the first submission is received.",
  ].join("\n");
}

export function formatLastFeedbackTimestamp(isoDate: string) {
  const parsed = Date.parse(isoDate);

  if (Number.isNaN(parsed)) {
    return "";
  }

  return dateFormatter.format(parsed);
}
