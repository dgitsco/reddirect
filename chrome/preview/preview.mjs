import { createPreview } from "./rules.mjs";

const form = document.querySelector("form");
const input = document.querySelector("#url");
const button = form.querySelector("button");
const verdict = document.querySelector("#verdict");
const detail = document.querySelector("#detail");
const destination = document.querySelector("#destination");

const messages = {
  invalid: ["Enter a valid URL", "Use a full URL beginning with https:// or http://."],
  outside: ["No redirect", "Reddirect only runs on reddit.com and its subdomains."],
  allowed: ["No redirect", "A built-in exception lets this Reddit host open as entered."],
  unmatched: ["No redirect", "No redirect rule applies to this URL."],
  redirect: ["Would redirect", "Destination"]
};

function showResult(title, description = "", target = "") {
  verdict.textContent = title;
  detail.textContent = description;
  destination.textContent = target;
  destination.hidden = !target;
}

let preview;
form.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!preview) {
    return;
  }
  const result = preview(input.value);
  const [title, description] = messages[result.kind];
  showResult(title, result.fragmentOmitted ? "The redirect rule drops the URL fragment." : description, result.destination);
  if (result.kind === "invalid") {
    input.setAttribute("aria-invalid", "true");
    input.focus();
  }
});

input.addEventListener("input", () => {
  input.removeAttribute("aria-invalid");
  if (preview) {
    showResult("Ready to preview");
  }
});

try {
  const runtime = (globalThis.browser ?? globalThis.chrome).runtime;
  const manifest = runtime.getManifest();
  const sources = manifest.declarative_net_request.rule_resources.filter(({ enabled }) => enabled);
  const ruleSets = await Promise.all(sources.map(async ({ path }) => {
    const response = await fetch(runtime.getURL(path));
    if (!response.ok) {
      throw new Error("Could not load bundled rules");
    }
    return response.json();
  }));

  let fallback;
  if (manifest.content_scripts) {
    await import("../redirect-core.js");
    fallback = globalThis.RedDirect.computeRedirectUrl;
  }
  const webKit = manifest.permissions.includes("declarativeNetRequestWithHostAccess");
  preview = createPreview(ruleSets.flat(), { fallback, webKit });
  showResult("Ready to preview");
  button.disabled = false;
} catch {
  showResult("Preview unavailable", "The bundled redirect rules could not be loaded. Reload this page to try again.");
}
