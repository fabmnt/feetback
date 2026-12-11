export type InstallFrameworkId = "html" | "react" | "nextjs";

export type InstallGuide = {
  id: InstallFrameworkId;
  label: string;
  fileHint: string;
  steps: ReadonlyArray<string>;
  snippet: string;
};

export const FALLBACK_EMBED_ORIGIN = "https://your-feetback-domain";

export function buildInstallGuides(
  clientKey: string,
  embedOrigin: string,
): ReadonlyArray<InstallGuide> {
  const origin = embedOrigin.trim() || FALLBACK_EMBED_ORIGIN;
  const apiUrl = `${origin}/api/feedback`;
  const scriptSrc = `${origin}/feetback.js`;

  return [
    {
      id: "html",
      label: "HTML",
      fileHint: "index.html (before </body>)",
      steps: [
        "Paste this snippet right before the closing </body> tag of your app.",
        "Open your app from the configured Allowed Origin and click the floating Feetback button.",
        "Submit a test report to confirm the connection below.",
      ],
      snippet: `<script>
  window.FeetbackSettings = {
    clientKey: "${clientKey}",
    apiUrl: "${apiUrl}"
  };
</script>
<script src="${scriptSrc}" async></script>`,
    },
    {
      id: "react",
      label: "React",
      fileHint: "src/FeetbackWidget.tsx",
      steps: [
        "Render this component once near the root of your React app (for example inside App.tsx).",
        "Open your app from the configured Allowed Origin and click the floating Feetback button.",
        "Submit a test report to confirm the connection below.",
      ],
      snippet: `import { useEffect } from "react";

export function FeetbackWidget() {
  useEffect(() => {
    const browser = window as Window & {
      FeetbackSettings?: { clientKey: string; apiUrl: string };
      __feetbackRuntime?: { destroy: () => void };
    };
    browser.FeetbackSettings = {
      clientKey: "${clientKey}",
      apiUrl: "${apiUrl}",
    };
    const script = document.createElement("script");
    script.src = "${scriptSrc}";
    script.async = true;
    document.body.appendChild(script);
    return () => {
      script.remove();
      browser.__feetbackRuntime?.destroy();
    };
  }, []);

  return null;
}`,
    },
    {
      id: "nextjs",
      label: "Next.js",
      fileHint: "app/layout.tsx",
      steps: [
        "Import Script from next/script in your root layout (app/layout.tsx).",
        "Add both Script tags inside <body> so settings are defined before feetback.js loads.",
        "Open your app from the configured Allowed Origin and send a test report.",
      ],
      snippet: `import Script from "next/script";

// Inside RootLayout <body>:
<Script id="feetback-settings" strategy="afterInteractive">{\`
  window.FeetbackSettings = {
    clientKey: "${clientKey}",
    apiUrl: "${apiUrl}"
  };
\`}</Script>
<Script src="${scriptSrc}" strategy="afterInteractive" />`,
    },
  ];
}
