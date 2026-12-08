export function createPreview(rules, { fallback, webKit = false } = {}) {
  // The bundled rules use main-frame regex filters with allow and redirect actions.
  const mainFrameRules = rules
    .filter(({ condition }) => condition.resourceTypes.includes("main_frame"))
    // WebKit's content rule compiler skips the alternation in the bundled allow filters.
    .filter(({ condition }) => !webKit || !condition.regexFilter.includes("|"))
    .sort((a, b) => b.priority - a.priority || Number(b.action.type === "allow") - Number(a.action.type === "allow"))
    .map(({ condition, action }) => ({
      filter: new RegExp(condition.regexFilter, condition.isUrlFilterCaseSensitive ? "" : "i"),
      action
    }));

  return (input) => {
    const value = input.trim();
    if (!/^https?:\/\//i.test(value)) {
      return { kind: "invalid" };
    }
    let url;
    try {
      url = new URL(value);
    } catch {
      return { kind: "invalid" };
    }

    // The rule regex alone can match lookalike domains. Site access is scoped to Reddit.
    if (url.hostname !== "reddit.com" && !url.hostname.endsWith(".reddit.com")) {
      return { kind: "outside" };
    }

    for (const { filter, action } of mainFrameRules) {
      const match = filter.exec(url.href);
      if (!match) {
        continue;
      }
      if (action.type === "allow") {
        return { kind: "allowed" };
      }
      // WebKit inserts "undefined" for an absent capture and inherits the source fragment.
      const target = action.redirect.regexSubstitution.replace(/\\([0-9])/g, (_, group) => match[group] ?? (webKit ? "undefined" : ""));
      const fragmentStart = url.href.indexOf("#");
      const inheritsFragment = webKit && fragmentStart !== -1 && !target.includes("#");
      const destination = inheritsFragment ? target + url.href.slice(fragmentStart) : target;
      return { kind: "redirect", destination, fragmentOmitted: fragmentStart !== -1 && !destination.includes("#") };
    }

    const destination = fallback?.(url.href);
    if (destination) {
      return { kind: "redirect", destination };
    }
    return { kind: "unmatched" };
  };
}
