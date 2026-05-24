/* ================================================================
 * step-nest.js  —  JSON-schema-driven step rendering engine
 *
 * Usage:
 *   const nest = new StepsNest("#steps-container");
 *
 *   StepBuilder()
 *     .withId("step-1")
 *     .withBadge("Step")
 *     .withTitle("Install Something")
 *     .text("Open terminal.")
 *     .comment("Run this command")
 *     .command("sudo dnf install foo")
 *     .editor("/path/to/file", "content here")
 *     .video("https://youtube.com/embed/xyz", "How-to", "Watch this first")
 *     .image("screenshot.png", "Screenshot", "Expected result")
 *     .gallery([{src:"a.png",caption:"Step 1"},{src:"b.png",caption:"Step 2"}])
 *     .build()
 *     .pushTo(nest);
 *
 *   // Or load from JSON
 *   nest.loadFromJSON(jsonArray);
 *
 *   nest.render();
 *
 * Schema (JSON):
 *   Step       { id, badge, title, items: Item[] }
 *   TextItem   { type:"text",     content }
 *   CommentItem{ type:"comment",  content }
 *   CommandItem{ type:"command",  command }
 *   EditorItem { type:"editor",   filename, content, lang? }
 *   CalloutItem{ type:"callout",  calloutType, content, isInline, icon? }
 *   LinkItem   { type:"link",     url, text }
 *   GroupItem  { type:"group",    items: Item[] }
 *   VideoItem  { type:"video",    url, title?, caption? }
 *   ImageItem  { type:"image",    src, alt?, caption? }
 *   GalleryItem{ type:"gallery",  images: [{src, alt?, caption?}] }
 * ================================================================ */

// -------------------------------------------------------------------
// Step
// -------------------------------------------------------------------
class Step {
  constructor(id, badge, title, items) {
    this.id = id;
    this.badge = badge;
    this.title = title;
    this.items = items;
  }

  pushTo(nest) {
    nest.addStep(this);
    return this;
  }
}

// -------------------------------------------------------------------
// StepBuilder
// -------------------------------------------------------------------
class StepBuilder {
  constructor() {
    this._id = "";
    this._badge = "";
    this._title = "";
    this._items = [];
    this._stack = [];
  }

  withId(id)           { this._id = id; return this; }
  withBadge(badge)     { this._badge = badge; return this; }
  withTitle(title)     { this._title = title; return this; }

  text(content)        { return this._push({ type: "text", content }); }
  comment(content)     { return this._push({ type: "comment", content }); }
  command(cmd)         { return this._push({ type: "command", command: cmd }); }
  editor(filename, content) { return this._push({ type: "editor", filename, content }); }

  callout(calloutType, content, isInline) {
    return this._push({ type: "callout", calloutType, content, isInline: !!isInline });
  }

  link(url, text) {
    return this._push({ type: "link", url, text: text || url });
  }

  video(url, title, caption) {
    const item = { type: "video", url };
    if (title) item.title = title;
    if (caption) item.caption = caption;
    return this._push(item);
  }

  image(src, alt, caption) {
    const item = { type: "image", src };
    if (alt) item.alt = alt;
    if (caption) item.caption = caption;
    return this._push(item);
  }

  gallery(images) {
    return this._push({ type: "gallery", images: images || [] });
  }

  groupStart() {
    const g = { type: "group", items: [] };
    this._push(g);
    this._stack.push(g);
    return this;
  }

  groupEnd() {
    if (this._stack.length) this._stack.pop();
    return this;
  }

  _push(item) {
    const target = this._stack.length
      ? this._stack[this._stack.length - 1].items
      : this._items;
    target.push(item);
    return this;
  }

  build() {
    if (this._stack.length) {
      throw new Error("StepBuilder: unclosed groupStart() — missing groupEnd()");
    }
    return new Step(this._id, this._badge, this._title, this._items);
  }
}

// -------------------------------------------------------------------
// StepsNest
// -------------------------------------------------------------------
class StepsNest {
  constructor(targetSelector) {
    this.steps = [];
    this.targetSelector = targetSelector;
  }

  addStep(step) {
    this.steps.push(step);
  }

  loadFromJSON(json) {
    this.steps = json.map(s => {
      // Normalize badge: "Step 2", "Step 3" → "Step"
      let badge = s.badge;
      if (/^Step\s+\d+$/i.test(badge)) badge = "Step";
      return new Step(s.id, badge, s.title, s.items);
    });
  }

  render() {
    const targetEl = document.querySelector(this.targetSelector);
    if (!targetEl) throw new Error("StepsNest: target element not found: " + this.targetSelector);

    // Number steps sequentially
    let stepCounter = 0;
    this.steps.forEach(s => {
      if (s.badge === "Step") {
        stepCounter++;
        s._stepNumber = stepCounter;
        s._badgeDisplay = "Step " + stepCounter;
      } else {
        s._stepNumber = null;
        s._badgeDisplay = s.badge;
      }
    });

    // Generate nav HTML
    const navHtml = this._renderNav();
    const navEl = document.querySelector("#nav");
    if (navEl) navEl.innerHTML = navHtml;

    // Generate main content
    targetEl.innerHTML = this._renderAll();

    // Update step count in hero
    const countEl = document.querySelector(".grid.grid-cols-3 .text-2xl.font-bold.text-white");
    if (countEl) countEl.textContent = "" + stepCounter;

    // Update "Start from Step 1" link
    const startBtn = document.querySelector('a[href="#fedora-after-install-process-0"]');
    if (startBtn && this.steps.length > 0) {
      const firstStep = this.steps.find(s => s._stepNumber);
      if (firstStep) startBtn.textContent = "Start from Step " + firstStep._stepNumber + " \u2192";
    }

    // Re-index search data on nav links
    this._setupSearch();
    this._setupScrollspy();
    this._setupEditorChips();
    this._setupCopyButtons();
  }

  // -- nav rendering ------------------------------------------------

  _renderNav() {
    return this.steps.map(s => {
      const label = s._stepNumber ? "Step " + s._stepNumber : "\u2022";
      const searchData = (s.badge === "Step" ? "step " + s._stepNumber + ": " : "") + s.title.toLowerCase();
      return `<a href="#${this._escapeAttr(s.id)}" class="nav-link group flex items-start gap-2 rounded-lg px-3 py-2 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white" data-search="${this._escapeAttr(searchData)}"><span class="mt-0.5 shrink-0 font-mono text-[10px] font-bold text-sky-400/70 group-hover:text-sky-300">${this._escapeHtml(label)}</span><span class="truncate">${this._escapeHtml(s.title)}</span></a>`;
    }).join("\n            ");
  }

  // -- content rendering --------------------------------------------

  _renderAll() {
    return this.steps.map(s => this._renderStep(s)).join("\n");
  }

  _renderStep(s) {
    const badgeClass = "shrink-0 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-wider text-white shadow-lg shadow-sky-500/20";
    return `
<section id="${this._escapeAttr(s.id)}" class="scroll-mt-24 border-b border-white/5 py-10">
  <div class="mb-5 flex items-start gap-4">
    <div class="${badgeClass}">${this._escapeHtml(s._badgeDisplay)}</div>
    <h2 class="text-2xl font-bold leading-tight text-white sm:text-3xl">${this._escapeHtml(s.title)}</h2>
  </div>
  <div class="prose-fedora space-y-4 pl-1">
    ${s.items.map(item => this._renderItem(item)).join("\n    ")}
  </div>
</section>`;
  }

  _renderItem(item) {
    switch (item.type) {
      case "text":      return this._renderText(item);
      case "comment":   return this._renderComment(item);
      case "command":   return this._renderCommand(item);
      case "editor":    return this._renderEditor(item);
      case "callout":   return this._renderCallout(item);
      case "link":      return this._renderLink(item);
      case "group":     return this._renderGroup(item);
      case "video":     return this._renderVideo(item);
      case "image":     return this._renderImage(item);
      case "gallery":   return this._renderGallery(item);
      default:          return "";
    }
  }

  _renderText(t) {
    return `<div class="space-y-2"><p class="text-slate-300">${this._escapeHtml(t.content)}</p></div>`;
  }

  _renderComment(c) {
    return `<div class="space-y-2"><p class="pl-2 text-sm italic text-slate-400">// ${this._escapeHtml(c.content)}</p></div>`;
  }

  _renderCommand(c) {
    const cmd = this._escapeHtml(c.command);
    return `<div class="space-y-2">
  <div class="cmd-line group/cmd relative flex items-start gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 font-mono text-sm text-emerald-100">
    <span class="select-none text-emerald-400">$</span><code class="flex-1 break-all">${cmd}</code>
    <button type="button" class="copy-inline-btn shrink-0 rounded bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wider text-emerald-200/60 opacity-0 transition group-hover/cmd:opacity-100 hover:bg-white/10">copy</button>
  </div>
</div>`;
  }

  _renderEditor(e) {
    const filename = this._escapeHtml(e.filename);
    const highlighted = this._highlight(e.content);
    return `<div class="space-y-2">
  <div class="editor-card">
    <div class="editor-tabbar">
      <div class="editor-dots"><span class="editor-dot editor-dot-red"></span><span class="editor-dot editor-dot-yellow"></span><span class="editor-dot editor-dot-green"></span></div>
      <span class="editor-filename">${filename}</span>
    </div>
    <div class="editor-body">
      <pre class="code-block group relative my-0 overflow-x-auto leading-relaxed border-0 rounded-none"><button type="button" class="copy-code-btn copy-btn absolute right-2 top-2 rounded-md bg-white/10 px-2 py-1 text-xs text-white/70 opacity-0 transition group-hover:opacity-100 hover:bg-white/20">Copy</button><code>${highlighted}</code></pre>
    </div>
  </div>
</div>`;
  }

  _renderCallout(c) {
    const iconMap = {
      info:    "\u{1F4A1}",
      success: "\u2705",
      warning: "\u26A0\uFE0F",
      danger:  "\u274C",
      tip:     "\u{1F4A1}",
    };
    const icon = c.icon || iconMap[c.calloutType] || "\u{1F4A1}";
    const text = this._escapeHtml(c.content);

    if (c.isInline) {
      return `<div class="space-y-2">
  <div class="callout-inline callout-${this._escapeAttr(c.calloutType)}">
    <span class="callout-icon">${icon}</span><span>${text}</span>
  </div>
</div>`;
    }
    return `<div class="space-y-2">
  <div class="callout callout-${this._escapeAttr(c.calloutType)}">
    <div class="callout-icon-box">${icon}</div>
    <div class="callout-text">${text}</div>
  </div>
</div>`;
  }

  _renderLink(l) {
    const url = this._escapeAttr(l.url);
    const text = this._escapeHtml(l.text);
    return `<div class="space-y-2"><p class="pl-2 text-sm italic text-slate-400"><a href="${url}" class="text-sky-400 hover:text-sky-300 underline" target="_blank" rel="noopener">${text}</a></p></div>`;
  }

  _renderVideo(v) {
    const url = this._escapeAttr(v.url);
    const title = v.title ? `<h4 class="text-sm font-semibold text-slate-300 mb-1">${this._escapeHtml(v.title)}</h4>` : '';
    const caption = v.caption ? `<p class="text-xs text-slate-400 mt-1">${this._escapeHtml(v.caption)}</p>` : '';
    let embedHtml;
    const ytMatch = url.match(/(?:youtube\.com\/(?:embed\/|watch\?v=)|youtu\.be\/)([a-zA-Z0-9_-]+)/);
    if (ytMatch) {
      embedHtml = `<iframe class="w-full aspect-video rounded-lg border border-white/5" src="https://www.youtube.com/embed/${ytMatch[1]}" frameborder="0" allowfullscreen></iframe>`;
    } else if (url.match(/\.(mp4|webm|ogg)(\?|$)/i)) {
      embedHtml = `<video controls class="w-full rounded-lg border border-white/5"><source src="${url}"></video>`;
    } else {
      embedHtml = `<a href="${url}" target="_blank" rel="noopener" class="text-sky-400 hover:text-sky-300 underline">${url}</a>`;
    }
    return `<div class="space-y-2">${title}<div class="media-video">${embedHtml}</div>${caption}</div>`;
  }

  _renderImage(img) {
    const src = this._escapeAttr(img.src);
    const alt = img.alt ? this._escapeAttr(img.alt) : '';
    const caption = img.caption ? `<p class="text-xs text-center text-slate-400 mt-1">${this._escapeHtml(img.caption)}</p>` : '';
    return `<div class="space-y-2"><figure><img src="${src}" alt="${alt}" class="w-full rounded-lg border border-white/5" loading="lazy" />${caption}</figure></div>`;
  }

  _renderGallery(g) {
    if (!g.images || !g.images.length) return '<div class="text-xs text-slate-500 italic">(empty gallery)</div>';
    const imgs = g.images.map(img => {
      const src = this._escapeAttr(img.src);
      const alt = img.alt ? this._escapeAttr(img.alt) : '';
      const cap = img.caption ? `<figcaption class="text-xs text-center text-slate-400 mt-1">${this._escapeHtml(img.caption)}</figcaption>` : '';
      return `<figure><img src="${src}" alt="${alt}" class="w-full rounded-lg border border-white/5" loading="lazy" />${cap}</figure>`;
    }).join('\n        ');
    return `<div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${imgs}</div>`;
  }

  _renderGroup(g) {
    const inner = g.items.map(item => this._renderItem(item)).join("\n    ");
    return `<div class="step-group">
    ${inner}
  </div>`;
  }

  // -- helpers ------------------------------------------------------

  _escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  _escapeAttr(str) {
    return String(str).replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  _highlight(code) {
    const lines = code.split("\n");
    return lines.map(line => {
      const trimmed = line.replace(/^\s{4}/, "");
      const indent = line.length - line.replace(/^\s+/, "").length;
      const prefix = indent > 0 ? " ".repeat(indent) : "";
      return prefix + this._highlightLine(trimmed);
    }).join("\n");
  }

  _highlightLine(line) {
    if (!line) return "";

    const tokens = [];
    let last = 0;

    const pattern = /(#.*)|(\/\/.*)|('(?:[^'\\]|\\.)*')|("(?:[^"\\]|\\.)*")|(\$\w+(?:\.\w+)*)|(\[.*?\])|(\b[a-zA-Z_]\w*=(?:\S+))|(\b(?:true|false|yes|no|on|off)\b)|(\b(?:\d+(?:\.\d+)?)\b)|(\b(?:export|import|unset|if|then|fi|else|elif|for|while|do|done|in|case|esac|eval|exec|return|local|function|declare|typeset|select|until|continue|break|sudo|chmod|chown|mkdir|rm|mv|cp|touch|cd|ls|cat|echo|printf|source|dnf|systemctl|rpm|grubby|nano|vim|sed|ssh-keygen|ssh-agent|ssh-add|git|nvm|node|npm|npx|flutter|dart|sdk|pip|python|composer|php|mysql|mongod|wg-quick|flatpak|chsh|timedatectl|localectl)\b)|(\b[A-Z_][A-Z0-9_]+(?=\s*[=:])\b)/gi;

    let m;
    while ((m = pattern.exec(line)) !== null) {
      if (m.index > last) tokens.push(this._escapeHtml(line.slice(last, m.index)));

      const [
        , comment, lineComment,
        singleStr, doubleStr,
        shellVar, sectionHeader,
        keyValue, boolVal, number,
        keyword, func
      ] = m;

      if (comment)        tokens.push('<span class="cm">', this._escapeHtml(comment), '</span>');
      else if (lineComment) tokens.push('<span class="cm">', this._escapeHtml(lineComment), '</span>');
      else if (singleStr)  tokens.push('<span class="str">', this._escapeHtml(singleStr), '</span>');
      else if (doubleStr)  tokens.push('<span class="str">', this._escapeHtml(doubleStr), '</span>');
      else if (shellVar)   tokens.push('<span class="fn">', shellVar, '</span>');
      else if (sectionHeader) tokens.push('<span class="kw">', sectionHeader, '</span>');
      else if (keyValue)   tokens.push(this._hlKeyValue(keyValue));
      else if (boolVal)    tokens.push('<span class="str">', boolVal, '</span>');
      else if (number)     tokens.push('<span class="num">', number, '</span>');
      else if (keyword)    tokens.push('<span class="kw">', keyword, '</span>');
      else if (func)       tokens.push('<span class="fn">', func, '</span>');

      last = pattern.lastIndex;
    }

    if (last < line.length) tokens.push(this._escapeHtml(line.slice(last)));
    return tokens.join('');
  }

  _hlKeyValue(kv) {
    const eq = kv.indexOf('=');
    const k = kv.slice(0, eq);
    const v = kv.slice(eq + 1);
    const keyClass = /^[A-Z]/.test(k) ? 'fn' : 'kw';
    let vHL;
    if (/^\d+$/.test(v)) {
      vHL = '<span class="num">' + v + '</span>';
    } else {
      vHL = '<span class="str">' + v + '</span>';
    }
    return '<span class="' + keyClass + '">' + k + '</span>=' + vHL;
  }

  // -- post-render setup -------------------------------------------

  _setupSearch() {
    const search = document.getElementById("search");
    const links = document.querySelectorAll("#nav .nav-link");
    const noResults = document.getElementById("no-results");
    if (!search) return;

    const filter = () => {
      const q = search.value.trim().toLowerCase();
      let visible = 0;
      links.forEach(l => {
        const hay = l.dataset.search || "";
        const show = !q || hay.includes(q);
        l.style.display = show ? "" : "none";
        if (show) visible++;
      });
      if (noResults) noResults.classList.toggle("hidden", visible > 0);
    };

    search.addEventListener("input", filter);
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== search) {
        e.preventDefault();
        search.focus();
      }
    });
  }

  _setupScrollspy() {
    const links = document.querySelectorAll("#nav .nav-link");
    if (!links.length) return;

    const navMap = new Map();
    links.forEach(l => navMap.set(l.getAttribute("href").slice(1), l));

    const allSections = document.querySelectorAll("section[id]");
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach(en => {
          if (en.isIntersecting) {
            links.forEach(l => l.classList.remove("active"));
            const link = navMap.get(en.target.id);
            if (link) link.classList.add("active");
          }
        });
      },
      { rootMargin: "-30% 0px -65% 0px" }
    );
    allSections.forEach(s => io.observe(s));
  }

  _setupEditorChips() {
    const chips = document.querySelectorAll("#editor-chips .editor-chip");
    let currentEditor = "nano";
    const allEditors = ["nano", "vi", "vim"];

    function escapeRx(s) {
      return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }

    function swapAll(codeEl, target) {
      const orig = codeEl.getAttribute("data-orig");
      if (!orig) return;
      let result = orig;
      allEditors.forEach(ed => {
        if (ed === target) return;
        const rx = new RegExp("\\b" + escapeRx(ed) + "\\b", "g");
        result = result.replace(rx, target);
      });
      if (result !== codeEl.innerText) codeEl.innerText = result;
    }

    function setEditor(editor) {
      if (editor === currentEditor) return;
      const cmds = document.querySelectorAll(".cmd-line code");
      cmds.forEach(code => {
        if (!code.getAttribute("data-orig")) code.setAttribute("data-orig", code.innerText);
      });
      cmds.forEach(code => swapAll(code, editor));
      currentEditor = editor;
      chips.forEach(c => c.classList.toggle("active", c.dataset.editor === editor));
    }

    chips.forEach(chip => {
      chip.addEventListener("click", function () {
        setEditor(this.dataset.editor);
      });
    });
  }

  _setupCopyButtons() {
    function toast(msg) {
      const t = document.getElementById("toast");
      if (!t) return;
      t.textContent = msg || "Copied!";
      t.style.opacity = "1";
      t.style.transform = "translate(-50%, 0)";
      clearTimeout(window.__tt);
      window.__tt = setTimeout(() => {
        t.style.opacity = "0";
        t.style.transform = "translate(-50%, 1rem)";
      }, 1400);
    }

    document.addEventListener("click", (e) => {
      const btn = e.target.closest(".copy-code-btn");
      if (btn) {
        const code = btn.parentElement.querySelector("code").innerText;
        navigator.clipboard.writeText(code).then(() => toast("Block copied"));
        return;
      }
      const btn2 = e.target.closest(".copy-inline-btn");
      if (btn2) {
        const code = btn2.parentElement.querySelector("code").innerText;
        navigator.clipboard.writeText(code).then(() => toast("Command copied"));
      }
    });
  }
}
