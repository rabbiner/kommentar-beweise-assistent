(() => {
  if (window.__kbaSelectorActive) return;
  window.__kbaSelectorActive = true;

  let hovered = null;
  let selectionActive = true;

  const hud = document.createElement("div");
  hud.id = "kba-hud";
  hud.innerHTML = "<strong>Kommentar auswählen</strong> Bewegen Sie den Mauszeiger auf den Kommentar und klicken Sie darauf. <button type=\"button\">Abbrechen</button>";
  document.documentElement.appendChild(hud);
  hud.querySelector("button").addEventListener("click", cleanup);

  document.addEventListener("mousemove", onMouseMove, true);
  document.addEventListener("click", onClick, true);
  document.addEventListener("keydown", onKeyDown, true);

  function onMouseMove(event) {
    if (!selectionActive || isAssistantElement(event.target)) return;
    const candidate = findCandidate(event.target);
    if (candidate === hovered) return;
    hovered?.classList.remove("kba-hover-target");
    hovered = candidate;
    hovered?.classList.add("kba-hover-target");
  }

  function onClick(event) {
    if (!selectionActive || isAssistantElement(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const candidate = findCandidate(event.target);
    if (!candidate) return;
    selectionActive = false;
    candidate.classList.remove("kba-hover-target");
    hud.remove();
    openConfirm(candidate, event.target);
  }

  function onKeyDown(event) {
    if (event.key === "Escape") cleanup();
  }

  function findCandidate(start) {
    const candidates = [];
    let node = start instanceof Element ? start : start?.parentElement;
    for (let depth = 0; node && depth < 8; depth += 1, node = node.parentElement) {
      if (isAssistantElement(node) || node === document.body || node === document.documentElement) continue;
      const text = cleanText(node.innerText || node.textContent || "");
      const rect = node.getBoundingClientRect();
      if (text.length < 3 || text.length > 2200 || rect.height < 18 || rect.height > 700) continue;
      let score = 0;
      if (text.length >= 10 && text.length <= 900) score += 3;
      if (node.matches("article, li, [role='listitem']")) score += 4;
      if (node.querySelector("a[href]")) score += 2;
      if (node.querySelector("time")) score += 2;
      if (rect.height >= 28 && rect.height <= 360) score += 2;
      score -= depth * 0.15;
      candidates.push({ node, score, depth });
    }
    candidates.sort((a, b) => b.score - a.score || a.depth - b.depth);
    return candidates[0]?.node || start;
  }

  function openConfirm(element, clickedElement) {
    const username = inferUsername(element);
    const extractedText = extractCommentText(element, clickedElement, username);
    const profileUrl = inferProfileUrl(element, username);
    const dialog = document.createElement("div");
    dialog.id = "kba-confirm-dialog";
    const card = document.createElement("div");
    card.className = "kba-card";
    card.innerHTML = `
      <h2>Erfassten Text prüfen</h2>
      <p>Bedienelemente, Zeitangaben und Zähler wurden automatisch entfernt. Kontrollieren Sie kurz, ob nur der genaue Kommentartext übrig ist.</p>
      <label for="kba-username">Profilname / Benutzername</label>
      <input id="kba-username" autocomplete="off">
      <label for="kba-profile-url">Profil-Link, falls erkannt</label>
      <input id="kba-profile-url" type="url" autocomplete="off" placeholder="https://…">
      <label for="kba-comment">Nur der genaue Kommentartext</label>
      <textarea id="kba-comment"></textarea>
      <div class="kba-actions">
        <button class="kba-cancel" type="button">Abbrechen</button>
        <button class="kba-save" type="button">Beweis sichern</button>
      </div>`;
    dialog.appendChild(card);
    document.documentElement.appendChild(dialog);

    const usernameInput = card.querySelector("#kba-username");
    const profileUrlInput = card.querySelector("#kba-profile-url");
    const commentInput = card.querySelector("#kba-comment");
    usernameInput.value = username;
    profileUrlInput.value = profileUrl;
    commentInput.value = extractedText;
    commentInput.focus();

    card.querySelector(".kba-cancel").addEventListener("click", cleanup);
    card.querySelector(".kba-save").addEventListener("click", async () => {
      const commentText = cleanText(commentInput.value);
      if (!commentText) {
        commentInput.focus();
        return;
      }
      const selectedUsername = cleanText(usernameInput.value);
      const selectedProfileUrl = normalizeProfileUrl(profileUrlInput.value);
      if (!element.isConnected) {
        showToast("Der Kommentar ist nicht mehr auf der Seite vorhanden. Schließen Sie dieses Fenster und wählen Sie ihn erneut aus.", true);
        return;
      }
      const rect = element.getBoundingClientRect();
      const rectValues = [rect.x, rect.y, rect.width, rect.height, window.innerWidth, window.innerHeight];
      const intersectsViewport = rectValues.every(Number.isFinite)
        && rect.width >= 1
        && rect.height >= 1
        && rect.right > 0
        && rect.bottom > 0
        && rect.left < window.innerWidth
        && rect.top < window.innerHeight;
      if (!intersectsViewport) {
        showToast("Der Kommentar ist im sichtbaren Bereich nicht mehr zu sehen. Schließen Sie dieses Fenster, scrollen Sie zur richtigen Stelle und wählen Sie den Kommentar erneut aus.", true);
        return;
      }
      card.querySelector(".kba-save").disabled = true;
      document.querySelector("#kba-toast")?.remove();
      dialog.remove();
      finishListeners();
      await afterNextPaint();
      let response;
      try {
        response = await chrome.runtime.sendMessage({
          type: "SAVE_COMMENT",
          payload: {
            commentText,
            username: selectedUsername,
            profileUrl: selectedProfileUrl,
            pageUrl: location.href,
            pageTitle: document.title,
            selectionBox: {
              x: Math.round(rect.x),
              y: Math.round(rect.y),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
              viewportWidth: window.innerWidth,
              viewportHeight: window.innerHeight,
              devicePixelRatio: window.devicePixelRatio || 1
            }
          }
        });
      } catch (error) {
        response = { ok: false, error: error.message };
      }
      if (!response?.ok) {
        document.documentElement.appendChild(dialog);
        window.__kbaSelectorActive = true;
        card.querySelector(".kba-save").disabled = false;
        showToast(response?.error || "Der Beweis konnte nicht gesichert werden.", true);
        return;
      }
      dialog.remove();
      showToast(response.cropCreated
        ? "Der Kommentar wurde gesichert. Öffnen Sie jetzt das Dossier; dort führt Sie Schritt 1 zum Profil des Verfassers."
        : "Die Vollansicht wurde gesichert, der separate Ausschnitt konnte jedoch nicht erstellt werden. Prüfen Sie das Dossier und erfassen Sie den Kommentar bei Bedarf erneut.",
      !response.cropCreated);
    });
  }

  function inferUsername(element) {
    const links = [...element.querySelectorAll("a[href]")];
    const candidates = links
      .map((link) => cleanText(link.textContent || link.getAttribute("aria-label") || ""))
      .filter((text) => text && text.length <= 80 && !/^(ответить|нравится|reply|replies|like|likes|antwort|antworten|gefällt mir|mehr|more)$/iu.test(text));
    const atName = cleanText(element.innerText || "").match(/@[\p{L}\p{N}._-]+/u)?.[0];
    return atName || candidates[0] || "";
  }

  function extractCommentText(element, clickedElement, username) {
    const clickedTag = clickedElement?.tagName?.toLocaleLowerCase();
    if (clickedElement && !["a", "button", "time", "svg", "path"].includes(clickedTag)) {
      const clickedText = cleanCommentCandidate(clickedElement.innerText || clickedElement.textContent || "", username);
      if (isPlausibleComment(clickedText, username)) return clickedText;
    }

    const clone = element.cloneNode(true);
    clone.querySelectorAll("button, time, svg, img, input, textarea, select, [role='button'], [aria-hidden='true']").forEach((node) => node.remove());
    const raw = String(clone.innerText || clone.textContent || "");
    const lines = raw.split(/\n+/u)
      .map((line) => cleanCommentCandidate(line, username))
      .filter((line) => isPlausibleComment(line, username));
    if (lines.length) return lines.sort((a, b) => b.length - a.length)[0];
    return cleanCommentCandidate(raw, username);
  }

  function cleanCommentCandidate(value, username) {
    let text = cleanText(value);
    const cleanUsername = cleanText(username).replace(/^@/u, "");
    if (cleanUsername) {
      const usernamePattern = new RegExp(`^@?${escapeRegex(cleanUsername)}(?:\\s+|[·:,-]+\\s*)`, "iu");
      text = text.replace(usernamePattern, "");
    }
    const action = "antworten?|reply|replies|like|likes|gefällt\\s+mir|mehr|more|übersetzung\\s+anzeigen|see\\s+translation|посмотреть\\s+перевод|ответить|нравится";
    text = text
      .replace(new RegExp(`\\s*(?:\\d+\\s*[-–]\\s*\\d+\\s*)?(?:${action})(?:\\s+\\d+)?\\s*$`, "iu"), "")
      .replace(/\s+(?:vor\s+)?\d+\s*(?:s|sek|min|m|h|std|t|tag(?:en)?|w|wo|woche(?:n)?|j|jahr(?:en)?|d|y)\s*$/iu, "")
      .trim();
    return text;
  }

  function isPlausibleComment(text, username) {
    const clean = cleanText(text);
    if (clean.length < 2 || clean.length > 1600) return false;
    if (clean.replace(/^@/u, "").toLocaleLowerCase() === cleanText(username).replace(/^@/u, "").toLocaleLowerCase()) return false;
    if (/^(?:\d+[\s.,-]*)+$/u.test(clean)) return false;
    return !/^(?:antworten?|reply|replies|like|likes|gefällt\s+mir|mehr|more|übersetzung\s+anzeigen|see\s+translation|посмотреть\s+перевод|ответить|нравится)(?:\s+\d+)?$/iu.test(clean);
  }

  function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function inferProfileUrl(element, username) {
    const platform = detectPlatform(location.hostname);
    const normalizedUsername = String(username || "").replace(/^@/, "").toLocaleLowerCase();
    const links = [...element.querySelectorAll("a[href]")];
    const scored = links.map((link) => {
      let url;
      try {
        url = new URL(link.getAttribute("href"), location.href);
      } catch {
        return null;
      }
      if (!/^https?:$/.test(url.protocol) || detectPlatform(url.hostname) !== platform) return null;
      const path = url.pathname.replace(/\/+$/, "");
      const label = cleanText(link.textContent || link.getAttribute("aria-label") || "").toLocaleLowerCase();
      let score = 0;
      if (normalizedUsername && (label.includes(normalizedUsername) || path.toLocaleLowerCase().includes(normalizedUsername))) score += 8;
      if (platform === "TikTok" && /^\/@[^/]+$/u.test(path)) score += 8;
      if (platform === "Instagram" && /^\/[A-Za-z0-9._]+$/u.test(path)) score += 6;
      if (platform === "Facebook" && (/^\/profile\.php$/u.test(path) || /^\/[^/]+$/u.test(path))) score += 5;
      if (/\/(?:p|reel|reels|posts|videos|watch|photo|explore|comments?)(?:\/|$)/iu.test(path)) score -= 10;
      if (link.querySelector("time") || link.closest("time")) score -= 6;
      return { href: url.href, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score);
    return scored[0]?.score > 0 ? scored[0].href : "";
  }

  function normalizeProfileUrl(value) {
    const clean = String(value || "").trim();
    if (!clean) return "";
    try {
      const url = new URL(clean, location.href);
      return /^https?:$/.test(url.protocol) ? url.href : "";
    } catch {
      return "";
    }
  }

  function detectPlatform(hostname) {
    const host = String(hostname || "").toLocaleLowerCase();
    if (hostMatchesDomain(host, "instagram.com")) return "Instagram";
    if (hostMatchesDomain(host, "facebook.com")) return "Facebook";
    if (hostMatchesDomain(host, "tiktok.com")) return "TikTok";
    return "";
  }

  function hostMatchesDomain(host, domain) {
    return host === domain || host.endsWith(`.${domain}`);
  }

  function isAssistantElement(element) {
    return Boolean(element?.closest?.("#kba-hud, #kba-confirm-dialog, #kba-toast"));
  }

  function showToast(message, isError = false) {
    document.querySelector("#kba-toast")?.remove();
    const toast = document.createElement("div");
    toast.id = "kba-toast";
    toast.textContent = message;
    if (isError) toast.style.setProperty("background", "#982f36", "important");
    document.documentElement.appendChild(toast);
    window.setTimeout(() => toast.remove(), 7000);
  }

  function cleanup() {
    hovered?.classList.remove("kba-hover-target");
    document.querySelector("#kba-hud")?.remove();
    document.querySelector("#kba-confirm-dialog")?.remove();
    finishListeners();
  }

  function finishListeners() {
    document.removeEventListener("mousemove", onMouseMove, true);
    document.removeEventListener("click", onClick, true);
    document.removeEventListener("keydown", onKeyDown, true);
    selectionActive = false;
    window.__kbaSelectorActive = false;
  }

  function cleanText(value) {
    return String(value).replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  }

  function afterNextPaint() {
    return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
})();
