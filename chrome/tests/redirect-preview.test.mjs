import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import core from "../redirect-core.js";
import { createPreview } from "../preview/rules.mjs";

const targets = [
  ["Chrome", new URL("../", import.meta.url), core.computeRedirectUrl],
  ["Safari", new URL("../../safari/Reddirect Extension/Resources/", import.meta.url)]
];

for (const [browser, base, fallback] of targets) {
  const manifest = readJson(new URL("manifest.json", base));
  const rules = manifest.declarative_net_request.rule_resources
    .filter(({ enabled }) => enabled)
    .flatMap(({ path }) => readJson(new URL(path, base)));
  const webKit = browser === "Safari";
  const preview = createPreview(rules, { fallback, webKit });

  test(`${browser} preview uses the bundled redirect rule and browser-specific substitutions`, () => {
    assert.deepEqual(preview("  http://NBA.reddit.com/top%20posts?t=week#now  "), {
      kind: "redirect",
      destination: `https://reddit.com/r/nba/top%20posts?t=week${webKit ? "#now" : ""}`,
      fragmentOmitted: !webKit
    });
    assert.equal(preview("https://nba.reddit.com").destination, `https://reddit.com/r/nba/${webKit ? "undefined" : ""}`);
  });

  test(`${browser} preview shows how the bundled exceptions and unmatched URLs are handled`, () => {
    for (const host of core.RESERVED_HOSTS) {
      assert.deepEqual(preview(`https://${host}.reddit.com/path`), webKit
        ? { kind: "redirect", destination: `https://reddit.com/r/${host}/pathundefined`, fragmentOmitted: false }
        : { kind: "allowed" });
    }
    assert.equal(preview("https://old.reddit.com:8443/r/nba?t=week").destination, "https://reddit.com/r/old/r/nba?t=week");
    assert.deepEqual(preview("https://reddit.com/r/nba"), { kind: "unmatched" });
    assert.deepEqual(preview("https://foo.bar.reddit.com/"), { kind: "unmatched" });
    assert.deepEqual(preview("https://nba.reddit.com.example.test/"), { kind: "outside" });
  });

  test(`${browser} preview rejects missing, malformed, and unsupported URLs`, () => {
    for (const input of ["", "nba.reddit.com", "https://", "https://nba.reddit.com:bad/", "ftp://nba.reddit.com"]) {
      assert.deepEqual(preview(input), { kind: "invalid" });
    }
  });
}

test("Chrome preview uses the content-script fallback when no network rule matches", () => {
  const preview = createPreview([], { fallback: core.computeRedirectUrl });
  assert.deepEqual(preview("https://nba.reddit.com/top#now"), {
    kind: "redirect",
    destination: "https://reddit.com/r/nba/top#now"
  });
});

function readJson(url) {
  return JSON.parse(readFileSync(url, "utf8"));
}
