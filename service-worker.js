const CASES_KEY = "evidenceCases";
const ACTIVE_CASE_KEY = "activeCaseId";
const DEFAULT_PLATFORM = "Soziales Netzwerk";
const LEGACY_DEFAULT_PLATFORM = "\u0421\u043e\u0446\u0438\u0430\u043b\u044c\u043d\u0430\u044f \u0441\u0435\u0442\u044c";

chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeBackgroundColor({ color: "#8d2131" });
  chrome.storage.local.remove("aiBridgeToken");
  restrictStorageAccess();
});

chrome.runtime.onStartup.addListener(restrictStorageAccess);
restrictStorageAccess();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "SAVE_COMMENT") {
    saveComment(message.payload, sender.tab)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message?.type === "CAPTURE_PROFILE") {
    captureProfile(message.caseId, message.tab)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message?.type === "GET_SUMMARY") {
    getSummary()
      .then((summary) => sendResponse({ ok: true, ...summary }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

  if (message?.type === "SET_ACTIVE_CASE") {
    chrome.storage.local.set({ [ACTIVE_CASE_KEY]: message.caseId })
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: error.message }));
    return true;
  }

});

async function saveComment(payload, tab) {
  if (!tab?.windowId) throw new Error("Der aktive Tab wurde nicht gefunden.");
  await assertTabIsActive(tab);
  await removeAssistantOverlays(tab.id);
  const beforeCapture = await getActiveTabSnapshot(tab.windowId);
  if (beforeCapture.id !== tab.id) {
    throw new Error("Der aktive Tab hat sich geändert. Wiederholen Sie die Sicherung auf der Seite mit dem Kommentar.");
  }
  const expectedCommentUrl = String(tab.url || payload.pageUrl || "");
  if (expectedCommentUrl && beforeCapture.url !== expectedCommentUrl) {
    throw new Error("Die Seitenadresse hat sich vor der Aufnahme geändert. Kehren Sie zum Kommentar zurück und wiederholen Sie die Sicherung.");
  }

  const screenshotDataUrl = await chrome.tabs.captureVisibleTab(beforeCapture.windowId, {
    format: "png"
  });
  const afterCapture = await getActiveTabSnapshot(beforeCapture.windowId);
  assertUnchangedCaptureTarget(beforeCapture, afterCapture);
  const capturedAt = new Date().toISOString();
  const screenshotHash = await sha256DataUrl(screenshotDataUrl);
  const croppedScreenshotDataUrl = await cropSelectedArea(screenshotDataUrl, payload.selectionBox).catch(() => null);
  const croppedScreenshotHash = croppedScreenshotDataUrl
    ? await sha256DataUrl(croppedScreenshotDataUrl)
    : null;
  const caseId = makeCaseId(capturedAt);
  const platform = detectPlatform(beforeCapture.url || payload.pageUrl || "");

  const evidenceCase = {
    id: caseId,
    createdAt: capturedAt,
    updatedAt: capturedAt,
    platform,
    pageTitle: beforeCapture.title || payload.pageTitle || "",
    postUrl: beforeCapture.url || payload.pageUrl || "",
    profileUrlCandidate: normalizeHttpUrl(payload.profileUrl || ""),
    commentText: cleanText(payload.commentText || ""),
    username: cleanText(payload.username || ""),
    contextNote: "",
    contextTopics: [],
    includeRabbiIntro: true,
    contextPlatform: ["Instagram", "Facebook", "TikTok"].includes(platform) ? platform : "Instagram",
    directedAtReporter: false,
    requestPublicProfileResearch: true,
    legalSignals: [],
    reviewStatus: "unreviewed",
    commentEvidence: {
      type: "comment_view",
      capturedAt,
      sourceUrl: beforeCapture.url || payload.pageUrl || "",
      screenshotDataUrl,
      sha256: screenshotHash,
      croppedScreenshotDataUrl,
      croppedSha256: croppedScreenshotHash,
      cropStatus: croppedScreenshotDataUrl ? "created" : "failed",
      selectionBox: payload.selectionBox || null
    },
    profileEvidence: null
  };

  const stored = await chrome.storage.local.get([CASES_KEY]);
  const cases = Array.isArray(stored[CASES_KEY]) ? stored[CASES_KEY] : [];
  evidenceCase.caseNumber = Math.max(cases.length, ...cases.map((item) => Number(item.caseNumber) || 0)) + 1;
  cases.unshift(evidenceCase);
  await chrome.storage.local.set({
    [CASES_KEY]: cases,
    [ACTIVE_CASE_KEY]: caseId
  });
  await updateBadge(cases.length);
  return { caseId, cropCreated: Boolean(croppedScreenshotDataUrl) };
}

async function captureProfile(caseId, tabInfo) {
  const [activeTab] = tabInfo?.id
    ? [tabInfo]
    : await chrome.tabs.query({ active: true, currentWindow: true });
  if (!activeTab?.windowId) throw new Error("Öffnen Sie das Profil im aktiven Tab.");
  await assertTabIsActive(activeTab);
  const stored = await chrome.storage.local.get([CASES_KEY, ACTIVE_CASE_KEY]);
  const cases = Array.isArray(stored[CASES_KEY]) ? stored[CASES_KEY] : [];
  const targetId = caseId || stored[ACTIVE_CASE_KEY];
  const caseIndex = cases.findIndex((item) => item.id === targetId);
  if (caseIndex < 0) throw new Error("Sichern Sie zuerst einen Kommentar.");

  await removeAssistantOverlays(activeTab.id);
  const beforeCapture = await getActiveTabSnapshot(activeTab.windowId);
  if (beforeCapture.id !== activeTab.id) {
    throw new Error("Der aktive Tab hat sich geändert. Öffnen Sie das Profil erneut und wiederholen Sie die Sicherung.");
  }
  const expectedProfileUrl = String(activeTab.url || "");
  if (expectedProfileUrl && beforeCapture.url !== expectedProfileUrl) {
    throw new Error("Die Profiladresse hat sich vor der Aufnahme geändert. Wiederholen Sie die Sicherung auf der richtigen Profilseite.");
  }
  if (!urlMatchesPlatform(beforeCapture.url, cases[caseIndex].platform)) {
    throw new Error(`Die geöffnete Seite gehört nicht zu ${normalizePlatformName(cases[caseIndex].platform)}. Öffnen Sie das Profil auf derselben Plattform und versuchen Sie es erneut.`);
  }
  if (sameDocumentUrl(beforeCapture.url, cases[caseIndex].postUrl)) {
    throw new Error("Geöffnet ist noch die Veröffentlichung. Öffnen Sie zuerst das Profil des Verfassers und starten Sie die Profilaufnahme dort erneut.");
  }
  const screenshotDataUrl = await chrome.tabs.captureVisibleTab(beforeCapture.windowId, {
    format: "png"
  });
  const afterCapture = await getActiveTabSnapshot(beforeCapture.windowId);
  assertUnchangedCaptureTarget(beforeCapture, afterCapture);
  const capturedAt = new Date().toISOString();
  const screenshotHash = await sha256DataUrl(screenshotDataUrl);
  const previousCase = cases[caseIndex];
  const profileChangedAfterAssessment = Boolean(previousCase.manualAssessment) && (
    !previousCase.profileEvidence
    || previousCase.profileEvidence.sourceUrl !== beforeCapture.url
    || previousCase.profileEvidence.sha256 !== screenshotHash
  );

  cases[caseIndex] = {
    ...previousCase,
    updatedAt: capturedAt,
    profileUrlCandidate: beforeCapture.url || previousCase.profileUrlCandidate || "",
    profileEvidence: {
      type: "public_profile_view",
      capturedAt,
      sourceUrl: beforeCapture.url || "",
      pageTitle: beforeCapture.title || "",
      screenshotDataUrl,
      sha256: screenshotHash
    },
    ...(profileChangedAfterAssessment
      ? { manualAssessment: null, finalDraft: "", workflowStep: 2 }
      : {})
  };

  await chrome.storage.local.set({ [CASES_KEY]: cases });
  return { caseId: targetId };
}

async function getSummary() {
  const stored = await chrome.storage.local.get([CASES_KEY, ACTIVE_CASE_KEY]);
  const cases = Array.isArray(stored[CASES_KEY]) ? stored[CASES_KEY] : [];
  return {
    cases: cases.map((item) => ({
      id: item.id,
      createdAt: item.createdAt,
      platform: normalizePlatformName(item.platform),
      username: item.username,
      commentText: item.commentText,
      hasProfile: Boolean(item.profileEvidence)
    })),
    activeCaseId: stored[ACTIVE_CASE_KEY] || cases[0]?.id || null
  };
}

async function updateBadge(count) {
  await chrome.action.setBadgeText({ text: count ? String(Math.min(count, 99)) : "" });
}

function detectPlatform(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (hostMatchesDomain(host, "instagram.com")) return "Instagram";
    if (hostMatchesDomain(host, "facebook.com")) return "Facebook";
    if (hostMatchesDomain(host, "tiktok.com")) return "TikTok";
  } catch {
    // The dashboard keeps unknown sources usable.
  }
  return DEFAULT_PLATFORM;
}

function cleanText(value) {
  return String(value).replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
}

function normalizeHttpUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    return /^https?:$/.test(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function sameDocumentUrl(first, second) {
  try {
    const left = new URL(first);
    const right = new URL(second);
    left.hash = "";
    right.hash = "";
    return left.href === right.href;
  } catch {
    return Boolean(first && second && first === second);
  }
}

function urlMatchesPlatform(value, platform) {
  try {
    const host = new URL(value).hostname.toLowerCase();
    const normalized = normalizePlatformName(platform);
    if (normalized === "Instagram") return host === "instagram.com" || host.endsWith(".instagram.com");
    if (normalized === "Facebook") return host === "facebook.com" || host.endsWith(".facebook.com");
    if (normalized === "TikTok") return host === "tiktok.com" || host.endsWith(".tiktok.com");
    return /^https?:$/u.test(new URL(value).protocol);
  } catch {
    return false;
  }
}

function makeCaseId(isoDate) {
  const stamp = isoDate.replace(/[-:.TZ]/g, "").slice(0, 14);
  const random = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0");
  return `fall-${stamp}-${random}`;
}

async function sha256DataUrl(dataUrl) {
  const base64 = dataUrl.split(",")[1] || "";
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function cropSelectedArea(dataUrl, box) {
  if (!box || typeof OffscreenCanvas === "undefined" || typeof createImageBitmap === "undefined") return null;
  const numericBox = {
    x: Number(box.x),
    y: Number(box.y),
    width: Number(box.width),
    height: Number(box.height),
    viewportWidth: Number(box.viewportWidth),
    viewportHeight: Number(box.viewportHeight)
  };
  if (!Object.values(numericBox).every(Number.isFinite)) return null;
  if (numericBox.viewportWidth < 1 || numericBox.viewportHeight < 1 || numericBox.width < 1 || numericBox.height < 1) return null;

  const sourceBytes = dataUrlToBytes(dataUrl);
  const bitmap = await createImageBitmap(new Blob([sourceBytes], { type: "image/png" }));
  const scaleX = bitmap.width / numericBox.viewportWidth;
  const scaleY = bitmap.height / numericBox.viewportHeight;
  const paddingCssPixels = 28;
  const left = Math.max(0, numericBox.x - paddingCssPixels);
  const top = Math.max(0, numericBox.y - paddingCssPixels);
  const right = Math.min(numericBox.viewportWidth, numericBox.x + numericBox.width + paddingCssPixels);
  const bottom = Math.min(numericBox.viewportHeight, numericBox.y + numericBox.height + paddingCssPixels);
  if (right <= left || bottom <= top) {
    bitmap.close();
    return null;
  }
  const sourceX = Math.max(0, Math.floor(left * scaleX));
  const sourceY = Math.max(0, Math.floor(top * scaleY));
  const sourceRight = Math.min(bitmap.width, Math.ceil(right * scaleX));
  const sourceBottom = Math.min(bitmap.height, Math.ceil(bottom * scaleY));
  const sourceWidth = sourceRight - sourceX;
  const sourceHeight = sourceBottom - sourceY;
  if (sourceWidth < 1 || sourceHeight < 1) {
    bitmap.close();
    return null;
  }

  const canvas = new OffscreenCanvas(sourceWidth, sourceHeight);
  const context = canvas.getContext("2d", { alpha: false });
  context.drawImage(
    bitmap,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    sourceWidth,
    sourceHeight
  );
  bitmap.close();
  const croppedBlob = await canvas.convertToBlob({ type: "image/png" });
  const croppedBytes = new Uint8Array(await croppedBlob.arrayBuffer());
  return `data:image/png;base64,${bytesToBase64(croppedBytes)}`;
}

function dataUrlToBytes(dataUrl) {
  const binary = atob(String(dataUrl).split(",")[1] || "");
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function bytesToBase64(bytes) {
  const chunkSize = 0x8000;
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + chunkSize));
  }
  return btoa(binary);
}

async function assertTabIsActive(tab) {
  const activeTabs = await chrome.tabs.query({ active: true, windowId: tab.windowId });
  if (!activeTabs.some((candidate) => candidate.id === tab.id)) {
    throw new Error("Der aktive Tab hat sich geändert. Wiederholen Sie die Sicherung auf der Seite mit dem Kommentar.");
  }
}

async function getActiveTabSnapshot(windowId) {
  const [activeTab] = await chrome.tabs.query({ active: true, windowId });
  if (!activeTab?.id || !activeTab.windowId) {
    throw new Error("Der aktive Tab wurde nicht gefunden.");
  }
  return {
    id: activeTab.id,
    windowId: activeTab.windowId,
    url: activeTab.url || "",
    title: activeTab.title || ""
  };
}

function assertUnchangedCaptureTarget(beforeCapture, afterCapture) {
  if (beforeCapture.id !== afterCapture.id || beforeCapture.url !== afterCapture.url) {
    throw new Error("Der Tab oder die Seitenadresse hat sich während der Aufnahme geändert. Die Aufnahme wurde verworfen; wiederholen Sie die Sicherung.");
  }
}

async function removeAssistantOverlays(tabId) {
  if (!tabId) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        document.querySelectorAll("#kba-hud, #kba-confirm-dialog, #kba-toast").forEach((node) => node.remove());
        document.querySelectorAll(".kba-hover-target").forEach((node) => node.classList.remove("kba-hover-target"));
      }
    });
    await new Promise((resolve) => setTimeout(resolve, 80));
  } catch {
    // A profile can still be captured when injection is unavailable.
  }
}

async function restrictStorageAccess() {
  try {
    await chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
  } catch {
    // Older Chromium versions do not expose this hardening method.
  }
}

function normalizePlatformName(value) {
  const name = String(value || "").trim();
  return !name || name === LEGACY_DEFAULT_PLATFORM ? DEFAULT_PLATFORM : name;
}

function hostMatchesDomain(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}
