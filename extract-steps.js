/**
 * Extract steps from index.html — handles multiple items per space-y-2
 * Run: node extract-steps.js > steps.json
 */
const fs = require("fs");
const cheerio = require("cheerio");
const html = fs.readFileSync("index.html", "utf-8");
const $ = cheerio.load(html);

const sections = $("section[id]");
const steps = [];

sections.each((_, section) => {
  const $sec = $(section);
  const id = $sec.attr("id");
  if (!id || id === "top") return;

  const $header = $sec.children().first();
  const $prose = $sec.find(".prose-fedora").first();

  const $badge = $header.children().first();
  const $title = $header.find("h2").first();

  const badge = $badge.length ? $badge.text().trim() : "";
  const title = $title.length ? $title.text().trim() : "";
  if (!title && !badge) return;

  const items = [];
  if ($prose.length) {
    $prose.children().each((_, child) => {
      const parsed = parseNode($(child));
      if (parsed) {
        if (Array.isArray(parsed)) items.push(...parsed);
        else items.push(parsed);
      }
    });
  }

  steps.push({ id, badge, title, items });
});

function parseNode($el) {
  const cls = $el.attr("class") || "";
  const tag = ($el[0] && $el[0].tagName) || "";

  // step-group — already grouped
  if (cls.includes("step-group")) {
    const items = [];
    $el.children().each((_, c) => {
      const p = parseSingle($(c));
      if (p) items.push(p);
    });
    return items.length ? { type: "group", items } : null;
  }

  // space-y-2 — can contain multiple children
  if (cls.includes("space-y-2")) {
    const results = [];
    $el.children().each((_, c) => {
      const p = parseSingle($(c));
      if (p) results.push(p);
    });
    if (results.length === 0) return null;
    if (results.length === 1) return results[0];
    // Multiple items: wrap in group
    return { type: "group", items: results };
  }

  // callout top-level
  if (cls.includes("callout")) {
    const isInline = cls.includes("callout-inline");
    let calloutType = "info";
    if (cls.includes("callout-success")) calloutType = "success";
    else if (cls.includes("callout-warning")) calloutType = "warning";
    else if (cls.includes("callout-danger")) calloutType = "danger";
    else if (cls.includes("callout-tip")) calloutType = "tip";
    return { type: "callout", calloutType, content: $el.text().trim(), isInline };
  }

  // Fallback — try to parse as single
  return parseSingle($el);
}

function parseSingle($el) {
  const tag = ($el[0] && $el[0].tagName) || "";
  const cls = $el.attr("class") || "";

  // p.text-slate-300
  if (tag === "p" && cls.includes("text-slate-300")) {
    return { type: "text", content: $el.text().trim() };
  }

  // p with link
  if (tag === "p" && $el.find("a").length) {
    const $a = $el.find("a").first();
    return { type: "link", url: $a.attr("href"), text: $a.text().trim() };
  }

  // comment line
  if (tag === "p" && cls.includes("text-sm") && cls.includes("italic") && cls.includes("text-slate-400")) {
    let txt = $el.text().trim();
    if (txt.startsWith("//")) txt = txt.replace(/^\/\/\s*/, "");
    return { type: "comment", content: txt };
  }

  // .cmd-line
  if (cls.includes("cmd-line")) {
    const code = $el.find("code").first().text().trim();
    return { type: "command", command: code };
  }

  // .editor-card
  if (cls.includes("editor-card")) {
    const filename = $el.find(".editor-filename").first().text().trim();
    const codeEl = $el.find(".editor-body code");
    let code = codeEl.length ? codeEl.text() : "";
    const lines = code.split("\n").map(l => l.replace(/^ {4}/, ""));
    return { type: "editor", filename, content: lines.join("\n").trim() };
  }

  // callout
  if (cls.includes("callout")) {
    const isInline = cls.includes("callout-inline");
    let calloutType = "info";
    if (cls.includes("callout-success")) calloutType = "success";
    else if (cls.includes("callout-warning")) calloutType = "warning";
    else if (cls.includes("callout-danger")) calloutType = "danger";
    else if (cls.includes("callout-tip")) calloutType = "tip";
    return { type: "callout", calloutType, content: $el.text().trim(), isInline };
  }

  // text fallback
  const txt = $el.text().trim();
  if (txt) return { type: "text", content: txt };

  return null;
}

console.log(JSON.stringify(steps, null, 2));
