const selectCommentButton = document.querySelector("#select-comment");
const captureProfileButton = document.querySelector("#capture-profile");
const dashboardButton = document.querySelector("#open-dashboard");
const caseSelect = document.querySelector("#case-select");
const platformLabel = document.querySelector("#platform");
const statusLabel = document.querySelector("#status");

let activeTab = null;

init().catch((error) => setStatus(error.message, true));

async function init() {
  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const platform = detectPlatform(activeTab?.url || "");
  platformLabel.textContent = platform
    ? `${platform}: ${shorten(activeTab.title || activeTab.url || "", 48)}`
    : "Öffnen Sie Instagram, Facebook oder TikTok.";
  selectCommentButton.disabled = !platform;

  const response = await chrome.runtime.sendMessage({ type: "GET_SUMMARY" });
  if (!response.ok) throw new Error(response.error);
  renderCases(response.cases, response.activeCaseId);
}

selectCommentButton.addEventListener("click", async () => {
  if (!activeTab?.id) return;
  setStatus("Klicken Sie auf der Seite auf den gewünschten Kommentar.");
  try {
    await chrome.scripting.insertCSS({ target: { tabId: activeTab.id }, files: ["selector.css"] });
    await chrome.scripting.executeScript({ target: { tabId: activeTab.id }, files: ["selector.js"] });
    window.close();
  } catch (error) {
    setStatus(`Die Auswahl konnte nicht gestartet werden: ${error.message}`, true);
  }
});

captureProfileButton.addEventListener("click", async () => {
  const caseId = caseSelect.value;
  if (!caseId) return setStatus("Sichern Sie zuerst einen Kommentar.", true);
  setStatus("Die sichtbare Profilseite wird fotografiert…");
  const response = await chrome.runtime.sendMessage({
    type: "CAPTURE_PROFILE",
    caseId,
    tab: { id: activeTab.id, windowId: activeTab.windowId, url: activeTab.url, title: activeTab.title }
  });
  if (!response.ok) return setStatus(response.error, true);
  setStatus("Die Profilseite wurde dem Dossier hinzugefügt.");
  await init();
});

caseSelect.addEventListener("change", async () => {
  await chrome.runtime.sendMessage({ type: "SET_ACTIVE_CASE", caseId: caseSelect.value });
});

dashboardButton.addEventListener("click", () => chrome.runtime.openOptionsPage());

function renderCases(cases, activeCaseId) {
  caseSelect.replaceChildren();
  if (!cases.length) {
    const option = new Option("Zuerst einen Kommentar sichern", "");
    caseSelect.add(option);
    captureProfileButton.disabled = true;
    return;
  }

  for (const item of cases) {
    const who = item.username || shorten(item.commentText, 28) || item.id;
    const marker = item.hasProfile ? "✓" : "○";
    const option = new Option(`${marker} ${item.platform}: ${who}`, item.id);
    option.selected = item.id === activeCaseId;
    caseSelect.add(option);
  }
  captureProfileButton.disabled = false;
}

function detectPlatform(url) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (hostMatchesDomain(host, "instagram.com")) return "Instagram";
    if (hostMatchesDomain(host, "facebook.com")) return "Facebook";
    if (hostMatchesDomain(host, "tiktok.com")) return "TikTok";
  } catch {
    return "";
  }
  return "";
}

function hostMatchesDomain(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function shorten(value, max) {
  const clean = String(value || "").replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function setStatus(message, isError = false) {
  statusLabel.textContent = message;
  statusLabel.style.color = isError ? "#a12b2b" : "#3e614d";
}
