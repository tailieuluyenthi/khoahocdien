(function () {
  "use strict";

  // ==================== CẤU HÌNH MẶC ĐỊNH ====================
  const CONFIG = {
    WEB_APP_URL: "https://script.google.com/macros/s/AKfycbxB0TUl81kkwQS6oK6MXsQj6r2sFYzGD24hIaJVGTsZXE5wC3e46Dqt5gRobm9NT8rCuw/exec",
    HEARTBEAT_MS: 45000,
    ENABLE_ANTI_COPY: true
  };

  const DEFAULT_SETTINGS = {
    siteName: "E-TECH HUB",
    heroTitle: "Kho Khóa Học & Tài Liệu Kỹ Thuật Điện – Tự Động Hóa",
    heroDesc: "Tổng hợp bài bản 20 chuyên đề thực chiến: PLC, Điện công nghiệp, AutoCAD, Revit M&E, BIM nhà xưởng & Video sửa chữa thực tế.",
    bankCode: "MB",
    bankName: "MB Bank",
    accountNo: "0799457172",
    accountName: "E-TECH HUB",
    vipPrice: 499000,
    vipOriginalPrice: 1500000,
    paymentSyntax: "VIP ETECH",
    autoPayEnabled: false,
    autoPayApiUrl: "",
    autoPayApiToken: "",
    zaloPhone: "0799457172",
    zaloLink: "https://zalo.me/0799457172",
    hotline: "0799457172",
    freeModuleIds: [
      "1hv3aFUdJQTfDJrqxvtdOPyfLcXt8AvC1",
      "1gWi7vv4DaezxCJcciUpPBfaWzFcQCJSC"
    ],
    hiddenModuleIds: []
  };

  const VIETQR_BANKS = [
    { code: "MB", name: "MB Bank" },
    { code: "VCB", name: "Vietcombank" },
    { code: "TCB", name: "Techcombank" },
    { code: "BIDV", name: "BIDV" },
    { code: "ICB", name: "VietinBank" },
    { code: "ACB", name: "ACB" },
    { code: "VPB", name: "VPBank" },
    { code: "TPB", name: "TPBank" },
    { code: "STB", name: "Sacombank" },
    { code: "VIB", name: "VIB" },
    { code: "SHB", name: "SHB" },
    { code: "MSB", name: "MSB" },
    { code: "OCB", name: "OCB" },
    { code: "HDB", name: "HDBank" }
  ];

  // Hash SHA-256 kiểm tra phân luồng đăng nhập phía client
  const ADMIN_HASH = "d29b2527a22521739c372d76a304154373a3845d4073be5206350afeb87f0f37";

  // Khóa localStorage
  const STORAGE_COMPLETED = "course_completed_files_v1";
  const STORAGE_LAST_FILE = "course_last_file_v1";
  const STORAGE_THEME = "course_theme_v2";
  const STORAGE_RECENT = "course_recent_files_v1";
  const STORAGE_SESSION = "course_session_v1";
  const STORAGE_NOTIFS = "course_notifs_v1";
  const STORAGE_SETTINGS = "ethub_site_settings_v1";
  const GEO_CACHE_KEY = "ethub_geo_cache_v1";

  const CAT_BITS = { pdf: 1, video: 2, doc: 4, image: 8, other: 16 };
  const MAX_SEARCH_TREE_NODES = 200;

  const state = {
    settings: Object.assign({}, DEFAULT_SETTINGS, safeJsonParse(localStorage.getItem(STORAGE_SETTINGS), {})),
    tree: null,
    stats: null,
    flatItems: [],
    itemById: new Map(),
    folderById: new Map(),
    expandedIds: new Set(),
    activeItemId: null,
    activeFolderId: null,
    viewerSourceIdx: 0,
    viewerSources: [],
    activeBlobUrl: null,
    searchQuery: "",
    typeFilter: "all",
    moduleCategory: "all",
    onlyBookmarks: false,
    completedIds: new Set(safeJsonParse(localStorage.getItem(STORAGE_COMPLETED), [])),
    recentIds: safeJsonParse(localStorage.getItem(STORAGE_RECENT), []),
    notifs: safeJsonParse(localStorage.getItem(STORAGE_NOTIFS), []),
    user: null,
    token: null,
    clientGeo: { ip: "127.0.0.1", city: "Việt Nam", country: "VN", lat: 0, lng: 0 },
    heartbeatTimer: null,
    adminPasswordCache: "",
    adminTab: "accounts",
    adminMemberSearch: "",
    adminData: { users: [], sessions: [], alerts: [], syncedAt: "" }
  };

  function safeJsonParse(raw, fallback) {
    try {
      const parsed = JSON.parse(raw || "null");
      return parsed !== null ? parsed : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function escapeHtml(str) {
    return String(str || "").replace(/[&<>"']/g, (m) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[m]));
  }

  function formatVnd(num) {
    const n = parseInt(num, 10) || 0;
    return n.toLocaleString("vi-VN") + "đ";
  }

  const el = {
    brandNameText: document.getElementById("brandNameText"),
    headerBreadcrumb: document.getElementById("headerBreadcrumb"),
    headerStatsText: document.getElementById("headerStatsText"),
    headerMiniRing: document.getElementById("headerMiniRing"),
    searchInput: document.getElementById("searchInput"),
    kbdHint: document.getElementById("kbdHint"),
    clearSearchBtn: document.getElementById("clearSearchBtn"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    notifBtn: document.getElementById("notifBtn"),
    notifBadge: document.getElementById("notifBadge"),
    notifPopover: document.getElementById("notifPopover"),
    notifList: document.getElementById("notifList"),
    clearNotifBtn: document.getElementById("clearNotifBtn"),
    vipModalBtn: document.getElementById("vipModalBtn"),
    headerAuthBtn: document.getElementById("headerAuthBtn"),
    headerAuthText: document.getElementById("headerAuthText"),
    homeBtn: document.getElementById("homeBtn"),
    mobileRailBtn: document.getElementById("mobileRailBtn"),
    iconRail: document.getElementById("iconRail"),
    railOverlay: document.getElementById("railOverlay"),
    railLogoBtn: document.getElementById("railLogoBtn"),
    railUserBtn: document.getElementById("railUserBtn"),
    railAvatar: document.getElementById("railAvatar"),
    railPlanTag: document.getElementById("railPlanTag"),
    explorerDrawer: document.getElementById("explorerDrawer"),
    drawerOverlay: document.getElementById("drawerOverlay"),
    closeDrawerBtn: document.getElementById("closeDrawerBtn"),
    drawerSubCount: document.getElementById("drawerSubCount"),
    expandAllBtn: document.getElementById("expandAllBtn"),
    collapseAllBtn: document.getElementById("collapseAllBtn"),
    filterChips: document.getElementById("filterChips"),
    treeContainer: document.getElementById("treeContainer"),
    dashboardView: document.getElementById("dashboardView"),
    heroTitle: document.getElementById("heroTitle"),
    heroDescText: document.getElementById("heroDescText"),
    heroStats: document.getElementById("heroStats"),
    exploreBtn: document.getElementById("exploreBtn"),
    freeTrialBtn: document.getElementById("freeTrialBtn"),
    continueLearningBox: document.getElementById("continueLearningBox"),
    continueIcon: document.getElementById("continueFileIcon"),
    continueName: document.getElementById("continueFileName"),
    continueBtn: document.getElementById("continueBtn"),
    modulesSection: document.getElementById("modulesSection"),
    moduleCountLabel: document.getElementById("moduleCountLabel"),
    categoryBar: document.getElementById("categoryBar"),
    modulesGrid: document.getElementById("modulesGrid"),
    folderView: document.getElementById("folderView"),
    folderBreadcrumbs: document.getElementById("folderBreadcrumbs"),
    folderViewTitle: document.getElementById("folderViewTitle"),
    folderViewCount: document.getElementById("folderViewCount"),
    folderTableWrap: document.getElementById("folderTableWrap"),
    viewerView: document.getElementById("viewerView"),
    breadcrumbs: document.getElementById("breadcrumbs"),
    viewerTypeBadge: document.getElementById("viewerTypeBadge"),
    viewerTitle: document.getElementById("viewerFileName"),
    viewerSize: document.getElementById("viewerFileSize"),
    switchServerBtn: document.getElementById("switchServerBtn"),
    serverLabel: document.getElementById("serverLabel"),
    popupPlayerBtn: document.getElementById("popupPlayerBtn"),
    reloadViewerBtn: document.getElementById("reloadViewerBtn"),
    markCompleteBtn: document.getElementById("markCompleteBtn"),
    prevLessonBtn: document.getElementById("prevLessonBtn"),
    nextLessonBtn: document.getElementById("nextLessonBtn"),
    fullscreenBtn: document.getElementById("fullscreenBtn"),
    viewerFrameWrap: document.getElementById("viewerFrameWrap"),
    viewerLoader: document.getElementById("viewerLoader"),
    docFrame: document.getElementById("docFrame"),
    nativeMediaStage: document.getElementById("nativeMediaStage"),
    viewerHelpBar: document.getElementById("viewerHelpBar"),
    viewerWatermark: document.getElementById("viewerWatermark"),
    rightProgressRing: document.getElementById("rightProgressRing"),
    rightProgressPct: document.getElementById("rightProgressPct"),
    rightProgressCount: document.getElementById("rightProgressCount"),
    rightUserPlanInfo: document.getElementById("rightUserPlanInfo"),
    recentList: document.getElementById("recentFilesList"),
    roadmapList: document.getElementById("roadmapList"),
    hotlineBtn: document.getElementById("hotlineBtn"),
    zaloExpertBtn: document.getElementById("zaloExpertBtn"),
    authModal: document.getElementById("authModal"),
    closeAuthModalBtn: document.getElementById("closeAuthModalBtn"),
    loginForm: document.getElementById("loginForm"),
    registerForm: document.getElementById("registerForm"),
    loginUsername: document.getElementById("loginUsername"),
    loginPassword: document.getElementById("loginPassword"),
    loginSubmitBtn: document.getElementById("loginSubmitBtn"),
    loginErrorBox: document.getElementById("loginErrorBox"),
    regFullName: document.getElementById("regFullName"),
    regUsername: document.getElementById("regUsername"),
    regPhone: document.getElementById("regPhone"),
    regPassword: document.getElementById("regPassword"),
    regPassword2: document.getElementById("regPassword2"),
    registerSubmitBtn: document.getElementById("registerSubmitBtn"),
    regMessageBox: document.getElementById("regMessageBox"),
    vipModal: document.getElementById("vipModal"),
    closeVipModalBtn: document.getElementById("closeVipModalBtn"),
    vipModalDesc: document.getElementById("vipModalDesc"),
    vipQrImg: document.getElementById("vipQrImg"),
    bankMetaBox: document.getElementById("bankMetaBox"),
    vipPriceVal: document.getElementById("vipPriceVal"),
    vipOrigPriceVal: document.getElementById("vipOrigPriceVal"),
    vipZaloBtn: document.getElementById("vipZaloBtn"),
    vipOpenLoginBtn: document.getElementById("vipOpenLoginBtn"),
    copyBankBtn: document.getElementById("copyBankBtn"),
    autoPayBox: document.getElementById("autoPayBox"),
    autoPayCheckBtn: document.getElementById("autoPayCheckBtn"),
    autoPayStatusBox: document.getElementById("autoPayStatusBox"),
    settingsModal: document.getElementById("settingsModal"),
    closeSettingsBtn: document.getElementById("closeSettingsBtn"),
    settingsThemeBtn: document.getElementById("settingsThemeBtn"),
    settingsUserSummary: document.getElementById("settingsUserSummary"),
    settingsAuthActionBtn: document.getElementById("settingsAuthActionBtn"),
    adminModal: document.getElementById("adminModal"),
    closeAdminModalBtn: document.getElementById("closeAdminModalBtn"),
    adminSyncBtn: document.getElementById("adminSyncBtn"),
    adminLogoutBtn: document.getElementById("adminLogoutBtn"),
    adminSyncMeta: document.getElementById("adminSyncMeta"),
    adminKpis: document.getElementById("adminKpis"),
    adminTabs: document.getElementById("adminTabs"),
    adminTabBody: document.getElementById("adminTabBody"),
    securityAlertModal: document.getElementById("securityAlertModal"),
    secModalTitle: document.getElementById("secModalTitle"),
    secModalDesc: document.getElementById("secModalDesc"),
    secModalDetails: document.getElementById("secModalDetails"),
    secModalOkBtn: document.getElementById("secModalOkBtn"),
    toastContainer: document.getElementById("toastContainer")
  };

  const ICONS = {
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="9 18 15 12 9 6"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2z"/></svg>',
    pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15h6"/></svg>',
    video: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85"><rect x="2" y="4" width="20" height="16" rx="2.5"/><polygon points="10 9 16 12 10 15 10 9" fill="currentColor"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>',
    other: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>',
    module: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>'
  };

  function showToast(msg) {
    const t = document.createElement("div");
    t.className = "toast";
    t.textContent = msg;
    el.toastContainer.appendChild(t);
    setTimeout(() => t.remove(), 3000);
  }

  async function sha256Hex(str) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  function formatSize(bytes) {
    const n = Number(bytes);
    if (!n || Number.isNaN(n)) return "—";
    if (n < 1024) return n + " B";
    if (n < 1048576) return (n / 1024).toFixed(1) + " KB";
    if (n < 1073741824) return (n / 1048576).toFixed(1) + " MB";
    return (n / 1073741824).toFixed(2) + " GB";
  }

  function getItemCategory(node) {
    const mime = (node.mimeType || "").toLowerCase();
    const name = node._nameLower || (node.name || "").toLowerCase();
    if (mime.includes("pdf") || name.endsWith(".pdf")) return "pdf";
    if (mime.startsWith("video/") || /\.(mp4|mkv|avi|mov|wmv|flv|webm)$/.test(name)) return "video";
    if (mime.startsWith("image/") || /\.(png|jpg|jpeg|gif|webp|bmp|svg)$/.test(name)) return "image";
    if (
      mime.includes("word") || mime.includes("document") ||
      mime.includes("spreadsheet") || mime.includes("excel") ||
      mime.includes("presentation") || mime.includes("powerpoint") ||
      mime.startsWith("text/") || /\.(doc|docx|xls|xlsx|csv|ppt|pptx|txt|md|rtf)$/.test(name)
    ) return "doc";
    return "other";
  }

  function getItemLabel(node) {
    const mime = (node.mimeType || "").toLowerCase();
    const name = node._nameLower || (node.name || "").toLowerCase();
    const m = name.match(/\.([a-z0-9]{2,5})$/);
    if (m) return m[1].toUpperCase();
    if (mime.includes("document")) return "DOC";
    if (mime.includes("spreadsheet")) return "SHEET";
    if (mime.includes("presentation")) return "SLIDE";
    if (mime.includes("pdf")) return "PDF";
    if (mime.startsWith("video/")) return "VIDEO";
    if (mime.startsWith("image/")) return "IMG";
    return "TÀI LIỆU";
  }

  function getIconClass(cat, node) {
    if (cat === "pdf") return "icon-pdf";
    if (cat === "video") return "icon-video";
    if (cat === "image") return "icon-image";
    if (cat === "doc") {
      const n = node._nameLower || (node.name || "").toLowerCase();
      const m = (node.mimeType || "").toLowerCase();
      if (m.includes("sheet") || m.includes("excel") || /\.(xls|xlsx|csv)$/.test(n)) return "icon-sheet";
      if (m.includes("presentation") || m.includes("powerpoint") || /\.(ppt|pptx)$/.test(n)) return "icon-slide";
      return "icon-doc";
    }
    return "icon-other";
  }

  function matchModuleCategory(modName, cat) {
    if (cat === "all") return true;
    const n = (modName || "").toLowerCase();
    if (cat === "plc") return /plc|tự động|điều khiển/.test(n);
    if (cat === "cad") return /cad|revit|bim|m&e|thiết kế/.test(n);
    if (cat === "industrial") return /công nghiệp|nhà máy|điện lực|sửa chữa|nâng cao|mở rộng/.test(n);
    if (cat === "electronics") return /điện tử|điện lạnh/.test(n);
    if (cat === "pdf") return /sách|giáo trình|cẩm nang|pdf/.test(n);
    return true;
  }

  // ==================== ÁP DỤNG CẤU HÌNH HIỂN THỊ & THANH TOÁN ====================
  function applySiteSettings(newSettings) {
    if (newSettings) {
      state.settings = Object.assign({}, DEFAULT_SETTINGS, newSettings);
      localStorage.setItem(STORAGE_SETTINGS, JSON.stringify(state.settings));
    }
    const s = state.settings;
    el.brandNameText.textContent = s.siteName || DEFAULT_SETTINGS.siteName;
    document.title = `${s.siteName || "E-TECH HUB"} // Nền Tảng Tài Liệu & Khóa Học Kỹ Thuật Điện`;
    el.heroTitle.textContent = s.heroTitle || DEFAULT_SETTINGS.heroTitle;
    el.heroDescText.textContent = s.heroDesc || DEFAULT_SETTINGS.heroDesc;

    const cleanHotline = String(s.hotline || s.zaloPhone || "0799457172").replace(/[^0-9+]/g, "");
    const zaloUrl = s.zaloLink || ("https://zalo.me/" + (s.zaloPhone || "0799457172"));
    el.hotlineBtn.textContent = "Hotline 24/7";
    el.hotlineBtn.onclick = () => { window.location.href = "tel:" + cleanHotline; };
    el.zaloExpertBtn.textContent = "Zalo";
    el.zaloExpertBtn.onclick = () => { window.open(zaloUrl, "_blank", "noopener,noreferrer"); };
    el.vipZaloBtn.textContent = "Zalo";
    el.vipZaloBtn.onclick = () => { window.open(zaloUrl, "_blank", "noopener,noreferrer"); };

    if (state.tree) {
      renderDashboard();
      renderTree();
    }
  }

  async function refreshPublicSettings() {
    try {
      const res = await ApiService.call({ action: "getPublicSettings" });
      if (res && res.success && res.settings) {
        applySiteSettings(res.settings);
      }
    } catch (_) {}
  }

  // ==================== PHÂN QUYỀN & BẢO MẬT ====================
  function isHiddenModuleId(modId) {
    return (state.settings.hiddenModuleIds || []).includes(modId);
  }

  function isFreeModuleId(modId) {
    return (state.settings.freeModuleIds || []).includes(modId);
  }

  function isVipUser() {
    if (!state.user) return false;
    const role = String(state.user.role || "").toUpperCase();
    return role === "VIP" || role === "ADMIN";
  }

  function canAccessFolder(folderEntry) {
    if (isVipUser()) return true;
    const rootMod = folderEntry.path.length >= 2 ? folderEntry.path[1] : folderEntry.node;
    return isFreeModuleId(rootMod.id);
  }

  function canAccessItem(item) {
    if (isVipUser()) return true;
    return item._rootModId ? isFreeModuleId(item._rootModId) : false;
  }

  async function fetchClientGeo(force = false) {
    if (!force) {
      const cached = safeJsonParse(sessionStorage.getItem(GEO_CACHE_KEY), null);
      if (cached && cached.ts && (Date.now() - cached.ts) < 1800000 && cached.data) {
        state.clientGeo = cached.data;
        return state.clientGeo;
      }
    }
    try {
      const ctrl = new AbortController();
      const tid = setTimeout(() => ctrl.abort(), 2200);
      const res = await fetch("https://ipapi.co/json/", { signal: ctrl.signal });
      clearTimeout(tid);
      if (!res.ok) throw new Error("geo");
      const d = await res.json();
      state.clientGeo = {
        ip: d.ip || "127.0.0.1",
        city: d.city || d.region || "Việt Nam",
        country: d.country_name || d.country_code || "VN",
        lat: parseFloat(d.latitude) || 0,
        lng: parseFloat(d.longitude) || 0
      };
      sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: state.clientGeo }));
    } catch (_) {
      try {
        const ctrl2 = new AbortController();
        const tid2 = setTimeout(() => ctrl2.abort(), 1800);
        const r2 = await fetch("https://api.ipify.org?format=json", { signal: ctrl2.signal });
        clearTimeout(tid2);
        const d2 = await r2.json();
        state.clientGeo.ip = d2.ip || "127.0.0.1";
      } catch (__) {}
    }
    return state.clientGeo;
  }

  const ApiService = {
    async call(payload) {
      const res = await fetch(CONFIG.WEB_APP_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    }
  };

  // ==================== INDEXING CÂY TÀI LIỆU O(N) ====================
  function indexTree(node, path = [], rootModId = null) {
    node._nameLower = (node.name || "").toLowerCase();
    if (node.type === "folder") {
      state.folderById.set(node.id, { node, path });
      const nextRootMod = path.length === 1 ? node.id : rootModId;
      let count = 0;
      let catsMask = 0;
      const catCounts = { pdf: 0, video: 0, doc: 0, image: 0, other: 0 };

      for (const child of node.children || []) {
        const res = indexTree(child, [...path, node], nextRootMod);
        count += res.count;
        catsMask |= res.catsMask;
        catCounts.pdf += res.catCounts.pdf;
        catCounts.video += res.catCounts.video;
        catCounts.doc += res.catCounts.doc;
        catCounts.image += res.catCounts.image;
        catCounts.other += res.catCounts.other;
      }
      node._itemCount = count;
      node._catsMask = catsMask;
      node._catCounts = catCounts;
      return { count, catsMask, catCounts };
    } else {
      const cat = getItemCategory(node);
      node._category = cat;
      node._catBit = CAT_BITS[cat] || 16;
      node._path = path;
      node._rootModId = rootModId;
      node._flatIndex = state.flatItems.length;
      state.flatItems.push(node);
      state.itemById.set(node.id, node);
      const catCounts = { pdf: 0, video: 0, doc: 0, image: 0, other: 0 };
      catCounts[cat] = 1;
      return { count: 1, catsMask: node._catBit, catCounts };
    }
  }

  function computeModuleDoneMap() {
    const map = new Map();
    for (const id of state.completedIds) {
      const item = state.itemById.get(id);
      if (item && item._rootModId) {
        map.set(item._rootModId, (map.get(item._rootModId) || 0) + 1);
      }
    }
    return map;
  }

  function summarizeModuleFormats(mod) {
    const c = mod._catCounts || {};
    const parts = [];
    if (c.video) parts.push("Video");
    if (c.pdf) parts.push("PDF");
    if (c.doc) parts.push("Docs");
    if (c.other) parts.push("CAD");
    if (c.image) parts.push("Ảnh");
    return parts.slice(0, 2).join(" & ") || "Tài liệu";
  }

  // ==================== EXPLORER DRAWER & LAZY TREE ====================
  function openExplorerDrawer() {
    el.explorerDrawer.classList.add("open");
    el.drawerOverlay.classList.remove("hidden");
  }

  function closeExplorerDrawer() {
    el.explorerDrawer.classList.remove("open");
    el.drawerOverlay.classList.add("hidden");
  }

  function matchesFilter(node, query, catBit) {
    if (node.type !== "folder") {
      if (state.onlyBookmarks && !state.completedIds.has(node.id)) return false;
      if (catBit && (node._catBit & catBit) === 0) return false;
      return !query || node._nameLower.includes(query);
    }
    if (catBit && (node._catsMask & catBit) === 0) return false;
    if (!state.onlyBookmarks && query && !catBit && node._nameLower.includes(query)) return true;
    for (const child of node.children || []) {
      if (matchesFilter(child, query, catBit)) return true;
    }
    return false;
  }

  function renderTree() {
    const query = state.searchQuery.trim().toLowerCase();
    const catBit = state.typeFilter === "all" ? 0 : (CAT_BITS[state.typeFilter] || 0);
    const isFiltering = Boolean(query || catBit || state.onlyBookmarks);

    if (!state.tree || !state.tree.children || state.tree.children.length === 0) {
      el.treeContainer.innerHTML = '<div class="tree-empty mono">NO_DATA_AVAILABLE</div>';
      return;
    }

    const frag = document.createDocumentFragment();
    const rootList = document.createElement("ul");
    rootList.className = "tree-list";
    const budget = { left: isFiltering ? MAX_SEARCH_TREE_NODES : 9999, truncated: false };

    let rendered = 0;
    for (const child of state.tree.children) {
      if (isHiddenModuleId(child.id)) continue;
      if (budget.left <= 0) { budget.truncated = true; break; }
      if (isFiltering && !matchesFilter(child, query, catBit)) continue;
      rootList.appendChild(createTreeNode(child, query, catBit, isFiltering, budget));
      rendered++;
    }

    el.treeContainer.innerHTML = "";
    if (rendered === 0) {
      el.treeContainer.innerHTML = '<div class="tree-empty"><span>Không tìm thấy tài liệu phù hợp.</span></div>';
      return;
    }
    frag.appendChild(rootList);
    if (budget.truncated) {
      const note = document.createElement("div");
      note.className = "tree-empty";
      note.style.padding = "12px";
      note.style.fontSize = "11.5px";
      note.textContent = "Đang hiển thị 200 kết quả đầu tiên. Hãy nhập từ khóa cụ thể hơn.";
      frag.appendChild(note);
    }
    el.treeContainer.appendChild(frag);
  }

  function createTreeNode(node, query, catBit, isFiltering, budget) {
    budget.left--;
    const li = document.createElement("li");
    const row = document.createElement("div");
    row.className = "tree-row";

    if (node.type === "folder") {
      const isExpanded = isFiltering || state.expandedIds.has(node.id);
      if (state.activeFolderId === node.id && !state.activeItemId) row.classList.add("active");

      const chevron = document.createElement("span");
      chevron.className = "tree-chevron" + (isExpanded ? " open" : "");
      chevron.innerHTML = ICONS.chevron;

      const icon = document.createElement("span");
      icon.className = "node-icon icon-folder";
      icon.innerHTML = ICONS.folder;

      const label = document.createElement("span");
      label.className = "tree-label";
      label.textContent = node.name;
      label.title = node.name;

      const count = document.createElement("span");
      count.className = "tree-count";
      count.textContent = node._itemCount || 0;

      row.append(chevron, icon, label, count);
      row.addEventListener("click", () => {
        if (state.expandedIds.has(node.id)) state.expandedIds.delete(node.id);
        else state.expandedIds.add(node.id);
        openFolder(node.id);
      });
      li.appendChild(row);

      if (isExpanded && node.children && node.children.length > 0 && budget.left > 0) {
        const ul = document.createElement("ul");
        ul.className = "tree-children";
        const folderNameMatched = !state.onlyBookmarks && query && !catBit && node._nameLower.includes(query);
        for (const child of node.children) {
          if (budget.left <= 0) { budget.truncated = true; break; }
          if (isFiltering && !folderNameMatched && !matchesFilter(child, query, catBit)) continue;
          ul.appendChild(createTreeNode(child, folderNameMatched ? "" : query, catBit, isFiltering && !folderNameMatched, budget));
        }
        if (ul.children.length > 0) li.appendChild(ul);
      }
    } else {
      const isActive = state.activeItemId === node.id;
      const isDone = state.completedIds.has(node.id);
      if (isActive) row.classList.add("active");
      if (isDone) row.classList.add("completed");

      const spacer = document.createElement("span");
      spacer.className = "tree-chevron spacer";

      const icon = document.createElement("span");
      icon.className = "node-icon " + getIconClass(node._category, node);
      icon.innerHTML = ICONS[node._category] || ICONS.other;

      const label = document.createElement("span");
      label.className = "tree-label";
      label.textContent = node.name;
      label.title = node.name;

      row.append(spacer, icon, label);
      if (isDone) {
        const check = document.createElement("span");
        check.className = "done-check";
        check.innerHTML = ICONS.check;
        row.appendChild(check);
      }

      row.addEventListener("click", () => {
        openItem(node.id);
        closeExplorerDrawer();
      });
      li.appendChild(row);
    }
    return li;
  }

  // ==================== DASHBOARD, FOLDER & VIEWER ====================
  function renderBreadcrumbs(container, pathFolders) {
    container.innerHTML = "";
    const homeCrumb = document.createElement("button");
    homeCrumb.className = "crumb-btn";
    homeCrumb.textContent = "Dashboard";
    homeCrumb.addEventListener("click", showDashboard);
    container.appendChild(homeCrumb);

    for (const folder of pathFolders) {
      const sep = document.createElement("span");
      sep.textContent = "/";
      const btn = document.createElement("button");
      btn.className = "crumb-btn";
      btn.textContent = folder.name;
      btn.addEventListener("click", () => {
        state.expandedIds.add(folder.id);
        openFolder(folder.id);
      });
      container.append(sep, btn);
    }
  }

  function openFolder(folderId) {
    const entry = state.folderById.get(folderId);
    if (!entry) return;

    if (!canAccessFolder(entry)) {
      openVipModal("Chuyên mục này thuộc gói VIP. Đăng nhập tài khoản VIP hoặc kích hoạt để truy cập toàn bộ.");
      return;
    }

    const { node, path } = entry;
    state.activeItemId = null;
    state.activeFolderId = folderId;
    clearViewerStage();
    el.viewerHelpBar.classList.add("hidden");
    el.dashboardView.classList.add("hidden");
    el.viewerView.classList.add("hidden");
    el.folderView.classList.remove("hidden");
    el.headerBreadcrumb.textContent = "Thư mục / " + node.name;

    renderBreadcrumbs(el.folderBreadcrumbs, path.slice(1));
    el.folderViewTitle.textContent = node.name;
    const children = node.children || [];
    el.folderViewCount.textContent = `${children.length} mục (${node._itemCount || 0} tài liệu)`;

    if (children.length === 0) {
      el.folderTableWrap.innerHTML = '<div class="tree-empty">Thư mục trống.</div>';
    } else {
      const table = document.createElement("table");
      table.className = "folder-table";
      table.innerHTML = `
        <thead>
          <tr>
            <th>Tên thư mục / tài liệu</th>
            <th style="width:105px">Loại</th>
            <th style="width:120px">Dung lượng</th>
          </tr>
        </thead>
        <tbody></tbody>
      `;
      const tbody = table.querySelector("tbody");
      const frag = document.createDocumentFragment();
      for (const child of children) {
        const tr = document.createElement("tr");
        const isDir = child.type === "folder";
        const iconHtml = isDir ? ICONS.folder : (ICONS[child._category] || ICONS.other);
        const iconCls = isDir ? "icon-folder" : getIconClass(child._category, child);
        const typeText = isDir ? "THƯ MỤC" : getItemLabel(child);
        const sizeText = isDir ? `${child._itemCount || 0} tài liệu` : formatSize(child.size);

        tr.innerHTML = `
          <td><div class="tbl-name"><span class="node-icon ${iconCls}">${iconHtml}</span><span></span></div></td>
          <td class="mono" style="font-size:11.5px;color:var(--primary-light)">${typeText}</td>
          <td class="mono" style="font-size:11.5px;color:var(--text-muted)">${sizeText}</td>
        `;
        tr.querySelector(".tbl-name span:last-child").textContent = child.name;
        tr.addEventListener("click", () => {
          if (isDir) {
            state.expandedIds.add(child.id);
            openFolder(child.id);
          } else {
            openItem(child.id);
          }
        });
        frag.appendChild(tr);
      }
      tbody.appendChild(frag);
      el.folderTableWrap.innerHTML = "";
      el.folderTableWrap.appendChild(table);
    }
    renderTree();
  }

  function clearViewerStage() {
    if (state.activeBlobUrl) {
      try { URL.revokeObjectURL(state.activeBlobUrl); } catch (_) {}
      state.activeBlobUrl = null;
    }
    el.nativeMediaStage.innerHTML = "";
    el.nativeMediaStage.classList.add("hidden");
    el.docFrame.classList.remove("hidden");
    el.docFrame.src = "about:blank";
  }

  function buildViewerSources(item) {
    const id = encodeURIComponent(item.id);
    const list = [
      { label: "Máy chủ 1", kind: "iframe", url: `https://drive.google.com/file/d/${id}/preview` },
      { label: "Máy chủ 2", kind: "iframe", url: `https://docs.google.com/file/d/${id}/preview` }
    ];
    if (item._category === "pdf" || item._category === "doc") {
      list.push({
        label: "Máy chủ 3",
        kind: "iframe",
        url: `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent("https://drive.google.com/uc?id=" + item.id)}`
      });
    }
    list.push({ label: "Máy chủ App", kind: "backend", item });
    return list;
  }

  async function loadViewerSource(idx) {
    if (!state.viewerSources.length) return;
    state.viewerSourceIdx = idx % state.viewerSources.length;
    const src = state.viewerSources[state.viewerSourceIdx];
    el.serverLabel.textContent = src.label;
    el.viewerHelpBar.classList.remove("hidden");

    if (state.activeBlobUrl) {
      try { URL.revokeObjectURL(state.activeBlobUrl); } catch (_) {}
      state.activeBlobUrl = null;
    }

    if (src.kind === "iframe") {
      el.nativeMediaStage.innerHTML = "";
      el.nativeMediaStage.classList.add("hidden");
      el.docFrame.classList.remove("hidden");
      el.viewerLoader.classList.remove("hidden");
      el.docFrame.src = src.url;
      return;
    }

    // Máy chủ App (chạy qua tài khoản chủ web trên Code.gs)
    el.docFrame.src = "about:blank";
    el.docFrame.classList.add("hidden");
    el.nativeMediaStage.classList.remove("hidden");
    el.viewerLoader.classList.remove("hidden");

    try {
      const isFree = isFreeModuleId(src.item._rootModId);
      const res = await ApiService.call({
        action: "getPlayableSource",
        fileId: src.item.id,
        isFree,
        username: state.user ? state.user.username : "",
        token: state.token || ""
      });

      if (res && res.success && res.mode === "stream" && res.streamUrl) {
        el.viewerLoader.classList.add("hidden");
        el.nativeMediaStage.innerHTML = `<video src="${escapeHtml(res.streamUrl)}" controls controlsList="nodownload" disablePictureInPicture autoplay playsinline></video>`;
        return;
      }

      if (res && res.success && res.mode === "base64" && res.base64) {
        const bin = atob(res.base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: res.mimeType || "application/octet-stream" });
        const blobUrl = URL.createObjectURL(blob);
        state.activeBlobUrl = blobUrl;
        el.viewerLoader.classList.add("hidden");
        if ((res.mimeType || "").startsWith("video/")) {
          el.nativeMediaStage.innerHTML = `<video src="${blobUrl}" controls controlsList="nodownload" disablePictureInPicture autoplay playsinline></video>`;
        } else if ((res.mimeType || "").startsWith("image/")) {
          el.nativeMediaStage.innerHTML = `<img src="${blobUrl}" alt="Tài liệu" />`;
        } else {
          el.nativeMediaStage.innerHTML = `<iframe src="${blobUrl}"></iframe>`;
        }
        return;
      }

      // Nếu chủ gốc khóa canDownload=false -> tự chuyển tiếp sang Máy chủ 2 (docs.google.com/preview)
      el.viewerLoader.classList.add("hidden");
      showToast((res && res.message) || "Đã chuyển sang máy chủ dự phòng.");
      loadViewerSource(1);
    } catch (err) {
      el.viewerLoader.classList.add("hidden");
      showToast("Không tải được từ Máy chủ App, đang chuyển dự phòng.");
      loadViewerSource(1);
    }
  }

  function openItem(itemId) {
    const item = state.itemById.get(itemId);
    if (!item) return;

    if (!canAccessItem(item)) {
      openVipModal("Tài liệu này thuộc gói thành viên VIP. Vui lòng đăng nhập tài khoản VIP hoặc nâng cấp để xem ngay.");
      return;
    }

    state.activeItemId = itemId;
    state.activeFolderId = null;
    localStorage.setItem(STORAGE_LAST_FILE, itemId);

    state.recentIds = [itemId, ...state.recentIds.filter((id) => id !== itemId)].slice(0, 5);
    localStorage.setItem(STORAGE_RECENT, JSON.stringify(state.recentIds));
    renderRecentList();

    window.location.hash = "item=" + encodeURIComponent(itemId);
    for (const folder of item._path) {
      if (folder.id !== state.tree.id) state.expandedIds.add(folder.id);
    }

    el.dashboardView.classList.add("hidden");
    el.folderView.classList.add("hidden");
    el.viewerView.classList.remove("hidden");
    el.headerBreadcrumb.textContent = "Trình xem / " + item.name;

    renderBreadcrumbs(el.breadcrumbs, item._path.slice(1));
    el.viewerTypeBadge.textContent = getItemLabel(item);
    el.viewerTitle.textContent = item.name;
    el.viewerSize.textContent = formatSize(item.size);

    updateCompleteButton();
    el.prevLessonBtn.disabled = item._flatIndex <= 0;
    el.nextLessonBtn.disabled = item._flatIndex >= state.flatItems.length - 1;

    if (state.user) {
      el.viewerWatermark.textContent = `${state.user.username} • ${state.clientGeo.ip}`;
      el.viewerWatermark.classList.remove("hidden");
    } else {
      el.viewerWatermark.classList.add("hidden");
    }

    state.viewerSources = buildViewerSources(item);
    const isVideo = item._category === "video";
    el.popupPlayerBtn.classList.toggle("hidden", !isVideo);
    el.viewerHelpBar.textContent = isVideo
      ? "Video lỗi do trình duyệt chặn cookie? Bấm 'Cửa sổ phát' ở trên hoặc 'Đổi máy chủ' →"
      : "Không tải được? Bấm để đổi sang máy chủ phát dự phòng →";
    loadViewerSource(0);

    renderTree();
  }

  function showDashboard() {
    state.activeItemId = null;
    state.activeFolderId = null;
    clearViewerStage();
    el.viewerHelpBar.classList.add("hidden");
    el.viewerView.classList.add("hidden");
    el.folderView.classList.add("hidden");
    el.dashboardView.classList.remove("hidden");
    el.headerBreadcrumb.textContent = "Dashboard / Tổng quan";
    setActiveRail("dashboard");
    history.replaceState(null, "", window.location.pathname + window.location.search);
    updateContinueBox();
    renderModulesGrid();
    renderTree();
  }

  function updateCompleteButton() {
    if (!state.activeItemId) return;
    const done = state.completedIds.has(state.activeItemId);
    el.markCompleteBtn.classList.toggle("completed", done);
    el.markCompleteBtn.querySelector("span").textContent = done ? "Đã hoàn thành" : "Đánh dấu đã học";
  }

  function updateProgressUI() {
    const total = state.flatItems.length;
    let done = 0;
    for (const id of state.completedIds) {
      if (state.itemById.has(id)) done++;
    }
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    el.headerMiniRing.style.strokeDashoffset = 56.55 - (56.55 * pct) / 100;
    el.rightProgressRing.style.strokeDashoffset = 226.19 - (226.19 * pct) / 100;
    el.rightProgressPct.textContent = `${pct}%`;
    el.rightProgressCount.textContent = `${done.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} Bài học`;
  }

  function updateContinueBox() {
    const lastId = localStorage.getItem(STORAGE_LAST_FILE);
    const lastItem = lastId ? state.itemById.get(lastId) : null;
    if (lastItem && !isHiddenModuleId(lastItem._rootModId)) {
      el.continueIcon.innerHTML = ICONS[lastItem._category] || ICONS.other;
      el.continueName.textContent = lastItem.name;
      el.continueLearningBox.classList.remove("hidden");
      el.continueBtn.onclick = () => openItem(lastItem.id);
    } else {
      el.continueLearningBox.classList.add("hidden");
    }
  }

  function getVisibleModules() {
    return (state.tree.children || []).filter((m) => !isHiddenModuleId(m.id));
  }

  function renderModulesGrid() {
    const visibleModules = getVisibleModules();
    const filtered = visibleModules.filter((m) => matchModuleCategory(m.name, state.moduleCategory));

    el.moduleCountLabel.textContent = `${filtered.length} / ${visibleModules.length} CHUYÊN MỤC`;
    if (filtered.length === 0) {
      el.modulesGrid.innerHTML = '<div class="tree-empty" style="grid-column:1/-1"><span>Chưa có chuyên mục nào trong nhóm này.</span></div>';
      return;
    }

    const doneMap = computeModuleDoneMap();
    const vipUnlocked = isVipUser();
    const frag = document.createDocumentFragment();

    filtered.forEach((mod) => {
      const total = mod._itemCount || 0;
      const done = doneMap.get(mod.id) || 0;
      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
      const isFree = isFreeModuleId(mod.id);
      const fmtLabel = summarizeModuleFormats(mod);

      const card = document.createElement("button");
      card.className = "module-card";
      card.innerHTML = `
        <div>
          <div class="module-card-top">
            <span class="module-icon-box">${ICONS.module}</span>
            <div class="module-badges">
              <span class="access-pill ${isFree ? "free" : "vip"}">${isFree ? "Học thử" : (vipUnlocked ? "VIP" : "🔒 VIP")}</span>
            </div>
          </div>
          <div class="module-title"></div>
          <div class="module-meta">${total.toLocaleString("vi-VN")} tài liệu • ${fmtLabel}</div>
        </div>
        <div class="module-progress-wrap">
          <div class="module-progress-row">
            <span>Tiến độ (${done}/${total})</span>
            <strong>${pct}%</strong>
          </div>
          <div class="module-progress-track">
            <div class="module-progress-fill" style="width:${pct}%"></div>
          </div>
        </div>
      `;
      card.querySelector(".module-title").textContent = mod.name;
      card.addEventListener("click", () => {
        state.expandedIds.add(mod.id);
        openFolder(mod.id);
      });
      frag.appendChild(card);
    });
    el.modulesGrid.innerHTML = "";
    el.modulesGrid.appendChild(frag);
  }

  function renderRecentList() {
    const validRecent = state.recentIds.map((id) => state.itemById.get(id)).filter((f) => f && !isHiddenModuleId(f._rootModId));
    if (validRecent.length === 0) {
      el.recentList.innerHTML = '<div class="widget-empty">Chưa có bài học nào được mở gần đây.</div>';
      return;
    }
    const frag = document.createDocumentFragment();
    validRecent.forEach((f) => {
      const btn = document.createElement("button");
      btn.className = "recent-item";
      btn.innerHTML = `
        <span class="node-icon ${getIconClass(f._category, f)}">${ICONS[f._category] || ICONS.other}</span>
        <span class="recent-name"></span>
      `;
      btn.querySelector(".recent-name").textContent = f.name;
      btn.addEventListener("click", () => openItem(f.id));
      frag.appendChild(btn);
    });
    el.recentList.innerHTML = "";
    el.recentList.appendChild(frag);
  }

  function renderRightPanel() {
    if (!state.user) {
      el.rightUserPlanInfo.textContent = "Chưa đăng nhập • Chế độ xem thử";
    } else {
      el.rightUserPlanInfo.textContent = `${state.user.fullName} • Gói ${state.user.role} (HSD: ${state.user.expiryDate || "Không giới hạn"})`;
    }

    renderRecentList();

    const modules = getVisibleModules();
    const pick = [
      modules.find((m) => /plc|tự động/i.test(m.name)),
      modules.find((m) => /revit|autocad|bim/i.test(m.name)),
      modules.find((m) => /công nghiệp/i.test(m.name))
    ].filter(Boolean).slice(0, 3);

    const doneMap = computeModuleDoneMap();
    const frag = document.createDocumentFragment();
    pick.forEach((mod) => {
      const done = doneMap.get(mod.id) || 0;
      const tot = mod._itemCount || 0;
      const pct = tot > 0 ? Math.round((done / tot) * 100) : 0;
      const btn = document.createElement("button");
      btn.className = "roadmap-item";
      btn.innerHTML = `
        <div class="roadmap-top">
          <span class="recent-name"></span>
          <span>${done}/${tot}</span>
        </div>
        <div class="module-progress-track">
          <div class="module-progress-fill" style="width:${pct}%"></div>
        </div>
      `;
      btn.querySelector(".recent-name").textContent = mod.name;
      btn.addEventListener("click", () => openFolder(mod.id));
      frag.appendChild(btn);
    });
    el.roadmapList.innerHTML = "";
    el.roadmapList.appendChild(frag);
  }

  function renderDashboard() {
    const modules = getVisibleModules();
    el.headerStatsText.textContent = `${state.flatItems.length.toLocaleString("vi-VN")} Tài liệu • ${modules.length} Chuyên mục`;
    el.drawerSubCount.textContent = `${modules.length} chuyên mục • ${state.flatItems.length.toLocaleString("vi-VN")} tài liệu`;

    const counts = { pdf: 0, video: 0 };
    for (const f of state.flatItems) {
      if (isHiddenModuleId(f._rootModId)) continue;
      if (f._category === "pdf") counts.pdf++;
      else if (f._category === "video") counts.video++;
    }

    el.heroStats.innerHTML = `
      <div class="metric-chip"><span class="metric-val">${modules.length}</span><span class="metric-lbl">Chuyên mục</span></div>
      <div class="metric-chip"><span class="metric-val">${state.flatItems.length.toLocaleString("vi-VN")}</span><span class="metric-lbl">Tổng tài liệu</span></div>
      <div class="metric-chip"><span class="metric-val">${counts.pdf.toLocaleString("vi-VN")}</span><span class="metric-lbl">Giáo trình PDF</span></div>
      <div class="metric-chip"><span class="metric-val">${counts.video.toLocaleString("vi-VN")}</span><span class="metric-lbl">Video thực hành</span></div>
    `;

    renderModulesGrid();
    updateContinueBox();
    renderRightPanel();
  }

  // ==================== AUTH, NOTIFICATIONS & VIP ====================
  function renderAuthUI() {
    if (!state.user) {
      el.headerAuthText.textContent = "Đăng nhập";
      el.railAvatar.textContent = "KH";
      el.railPlanTag.textContent = "GUEST";
      el.railPlanTag.className = "rail-plan-tag mono";
      el.settingsUserSummary.textContent = "Chưa đăng nhập";
      el.settingsAuthActionBtn.textContent = "Đăng nhập";
    } else {
      const role = String(state.user.role || "Free").toUpperCase();
      const initials = (state.user.fullName || state.user.username).slice(0, 2).toUpperCase();
      el.headerAuthText.textContent = state.user.fullName || state.user.username;
      el.railAvatar.textContent = initials;
      el.railPlanTag.textContent = role;
      el.railPlanTag.className = "rail-plan-tag mono " + (role === "VIP" || role === "ADMIN" ? "vip" : "free");
      el.settingsUserSummary.textContent = `${state.user.fullName} (${role})`;
      el.settingsAuthActionBtn.textContent = "Đăng xuất";
    }
    renderRightPanel();
    renderModulesGrid();
  }

  function addNotification(msg, isWarn = false) {
    state.notifs.unshift({ msg, isWarn, time: new Date().toLocaleTimeString("vi-VN") });
    state.notifs = state.notifs.slice(0, 15);
    localStorage.setItem(STORAGE_NOTIFS, JSON.stringify(state.notifs));
    renderNotifications();
  }

  function renderNotifications() {
    const count = state.notifs.length;
    el.notifBadge.textContent = count;
    el.notifBadge.classList.toggle("hidden", count === 0);

    if (count === 0) {
      el.notifList.innerHTML = '<div class="notif-empty">Chưa có thông báo mới.</div>';
      return;
    }
    el.notifList.innerHTML = state.notifs.map((n) => `
      <div class="notif-item ${n.isWarn ? "warn" : ""}">
        <div>${escapeHtml(n.msg)}</div>
        <span class="notif-item-time mono">${escapeHtml(n.time)}</span>
      </div>
    `).join("");
  }

  function openAuthModal(tab = "login") {
    el.loginErrorBox.classList.add("hidden");
    el.regMessageBox.classList.add("hidden");
    switchAuthTab(tab);
    el.authModal.classList.remove("hidden");
  }

  function switchAuthTab(tab) {
    document.querySelectorAll(".auth-tab").forEach((b) => b.classList.toggle("active", b.dataset.authTab === tab));
    el.loginForm.classList.toggle("hidden", tab !== "login");
    el.registerForm.classList.toggle("hidden", tab !== "register");
  }

  function getActiveTransferSyntax() {
    const base = state.settings.paymentSyntax || "VIP ETECH";
    if (state.settings.autoPayEnabled && state.user) {
      return `${base} ${state.user.username}`.toUpperCase();
    }
    return base;
  }

  function openVipModal(customDesc) {
    if (customDesc) el.vipModalDesc.textContent = customDesc;
    const s = state.settings;
    const syntax = getActiveTransferSyntax();
    const amount = parseInt(s.vipPrice, 10) || 499000;

    el.vipPriceVal.textContent = formatVnd(amount);
    el.vipOrigPriceVal.textContent = formatVnd(s.vipOriginalPrice || 1500000);
    el.vipQrImg.src = `https://img.vietqr.io/image/${encodeURIComponent(s.bankCode || "MB")}-${encodeURIComponent(s.accountNo || "0799457172")}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(syntax)}&accountName=${encodeURIComponent(s.accountName || "E-TECH HUB")}`;
    el.bankMetaBox.innerHTML = `
      <div><span>Ngân hàng:</span><strong>${escapeHtml(s.bankName || "MB Bank")}</strong></div>
      <div><span>Số TK:</span><strong>${escapeHtml(s.accountNo || "")}</strong></div>
      <div><span>Chủ TK:</span><strong>${escapeHtml(s.accountName || "")}</strong></div>
      <div><span>Nội dung:</span><strong>${escapeHtml(syntax)}</strong></div>
    `;
    const zaloUrl = s.zaloLink || ("https://zalo.me/" + (s.zaloPhone || "0799457172"));
    el.vipZaloBtn.textContent = "Zalo";
    el.vipZaloBtn.onclick = () => { window.open(zaloUrl, "_blank", "noopener,noreferrer"); };

    el.autoPayBox.classList.toggle("hidden", !s.autoPayEnabled);
    el.autoPayStatusBox.classList.add("hidden");
    el.vipModal.classList.remove("hidden");
  }

  function showSecurityAlert(title, message, alertInfo) {
    el.secModalTitle.textContent = title;
    el.secModalDesc.textContent = message;
    if (alertInfo) {
      const lines = [];
      if (alertInfo.previousIP) lines.push(`Thiết bị đang online: ${alertInfo.previousIP} (${alertInfo.previousLocation || ""})`);
      if (alertInfo.newIP) lines.push(`Thiết bị mới: ${alertInfo.newIP} (${alertInfo.newLocation || ""})`);
      if (alertInfo.distanceKm) lines.push(`Khoảng cách ước tính: ~${alertInfo.distanceKm} km`);
      if (alertInfo.violationCount) lines.push(`Số lần vi phạm: ${alertInfo.violationCount}/${alertInfo.maxViolations || 5}`);
      el.secModalDetails.textContent = lines.join("\n");
      el.secModalDetails.style.whiteSpace = "pre-line";
      el.secModalDetails.classList.remove("hidden");
    } else {
      el.secModalDetails.classList.add("hidden");
    }
    el.securityAlertModal.classList.remove("hidden");
  }

  function handleIncomingWarning(warningText) {
    if (!warningText) return;
    addNotification("CẢNH BÁO TỪ QUẢN TRỊ: " + warningText, true);
    showSecurityAlert("Cảnh báo từ Quản trị viên", warningText, null);
    ApiService.call({ action: "ackWarning", username: state.user.username, token: state.token }).catch(() => {});
  }

  async function runHeartbeatCheck() {
    if (!state.user || !state.token) return;
    try {
      const res = await ApiService.call({ action: "heartbeat", username: state.user.username, token: state.token });
      if (res && res.valid === false) {
        clearInterval(state.heartbeatTimer);
        localStorage.removeItem(STORAGE_SESSION);
        state.user = null;
        state.token = null;
        renderAuthUI();
        showDashboard();
        showSecurityAlert("Phiên đăng nhập kết thúc", res.message || "Vui lòng đăng nhập lại.", null);
      } else if (res && res.valid) {
        state.user = res.user;
        localStorage.setItem(STORAGE_SESSION, JSON.stringify({ user: state.user, token: state.token }));
        renderAuthUI();
        if (res.pendingWarning) handleIncomingWarning(res.pendingWarning);
      }
    } catch (_) {}
  }

  function startHeartbeat() {
    if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
    if (!state.user || !state.token) return;
    state.heartbeatTimer = setInterval(runHeartbeatCheck, CONFIG.HEARTBEAT_MS);
  }

  async function logoutUser() {
    if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
    if (state.user && state.token) {
      await ApiService.call({ action: "logout", username: state.user.username, token: state.token }).catch(() => {});
    }
    state.user = null;
    state.token = null;
    localStorage.removeItem(STORAGE_SESSION);
    renderAuthUI();
    showDashboard();
    showToast("Đã đăng xuất tài khoản.");
  }

  // ==================== ADMIN CONSOLE LOGIC ====================
  async function syncAdminData(silent = false) {
    el.adminSyncBtn.disabled = true;
    try {
      const res = await ApiService.call({ action: "adminSync", adminPassword: state.adminPasswordCache });
      if (!res.success) throw new Error(res.message || "Không thể tải dữ liệu mới.");
      state.adminData = {
        users: res.users || [],
        sessions: res.sessions || [],
        alerts: res.alerts || [],
        syncedAt: res.syncedAt || new Date().toISOString()
      };
      if (res.settings) applySiteSettings(res.settings);
      el.adminSyncMeta.textContent = "Cập nhật lúc " + new Date(state.adminData.syncedAt).toLocaleTimeString("vi-VN");
      renderAdminConsole();
      if (!silent) showToast("Đã cập nhật dữ liệu mới nhất!");
    } catch (err) {
      showToast("Lỗi tải dữ liệu: " + err.message);
    } finally {
      el.adminSyncBtn.disabled = false;
    }
  }

  function renderAdminConsole() {
    const { users, sessions, alerts } = state.adminData;
    const pendingList = users.filter((u) => u.status === "Pending");
    const vipCount = users.filter((u) => String(u.role).toUpperCase() === "VIP" && u.status === "Active").length;
    const violationUsers = users.filter((u) => u.violationCount > 0 || u.status === "Warning" || u.status === "Banned");

    document.getElementById("tabCountAccounts").textContent = users.length;
    document.getElementById("tabCountPending").textContent = pendingList.length;
    document.getElementById("tabCountViolations").textContent = violationUsers.length;
    document.getElementById("tabCountSessions").textContent = sessions.length;

    el.adminKpis.innerHTML = `
      <div class="admin-kpi"><span>Tổng tài khoản</span><strong>${users.length}</strong></div>
      <div class="admin-kpi"><span>Chờ duyệt</span><strong style="color:var(--primary-light)">${pendingList.length}</strong></div>
      <div class="admin-kpi"><span>Thành viên VIP</span><strong style="color:var(--amber)">${vipCount}</strong></div>
      <div class="admin-kpi"><span>Vi phạm / Cảnh báo</span><strong style="color:var(--danger)">${violationUsers.length}</strong></div>
    `;

    document.querySelectorAll(".admin-tab").forEach((b) => b.classList.toggle("active", b.dataset.adminTab === state.adminTab));
    const body = el.adminTabBody;

    // TAB 1: KHU VỰC QUẢN LÝ TÀI KHOẢN & TÊN HIỂN THỊ
    if (state.adminTab === "accounts") {
      const q = state.adminMemberSearch.trim().toLowerCase();
      const filtered = users.filter((u) => !q || u.username.toLowerCase().includes(q) || u.fullName.toLowerCase().includes(q) || (u.phone || "").includes(q));

      body.innerHTML = `
        <form id="admCreateForm" class="admin-create-bar">
          <input id="admNewUser" required placeholder="Tên đăng nhập mới..." />
          <input id="admNewPass" required placeholder="Mật khẩu..." value="123456" />
          <input id="admNewName" required placeholder="Tên hiển thị..." />
          <select id="admNewRole"><option value="VIP">VIP</option><option value="Free">Free</option></select>
          <button type="submit" class="btn btn-primary btn-sm">+ Thêm tài khoản</button>
        </form>
        <div class="admin-toolbar">
          <input id="admMemberSearch" class="admin-search" value="${escapeHtml(state.adminMemberSearch)}" placeholder="Tìm theo username, tên hiển thị, SĐT..." />
          <span class="mono muted">${filtered.length} tài khoản</span>
        </div>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead><tr><th>Tài khoản</th><th>Tên hiển thị (Sửa trực tiếp)</th><th>Gói</th><th>Hết hạn</th><th>Trạng thái</th><th>Quản lý</th></tr></thead>
            <tbody>
              ${filtered.map((u) => `
                <tr>
                  <td>
                    <div class="mono"><strong>${escapeHtml(u.username)}</strong></div>
                    <div class="mono muted" style="font-size:11px">${escapeHtml(u.phone || "")}</div>
                  </td>
                  <td>
                    <div style="display:flex;gap:5px;align-items:center">
                      <input class="admin-inline-input adm-name-inp" data-u="${escapeHtml(u.username)}" value="${escapeHtml(u.fullName)}" />
                      <button type="button" class="btn btn-secondary btn-xs adm-save-name" data-u="${escapeHtml(u.username)}">Lưu</button>
                    </div>
                  </td>
                  <td><span class="access-pill ${u.role === "VIP" ? "vip" : "free"}">${escapeHtml(u.role)}</span></td>
                  <td class="mono">${escapeHtml(u.expiryDate || "—")}</td>
                  <td><span class="status-pill ${escapeHtml(u.status)}">${escapeHtml(u.status)}</span></td>
                  <td>
                    <div class="admin-actions-cell">
                      <button class="btn btn-secondary btn-xs adm-toggle-role" data-u="${escapeHtml(u.username)}" data-role="${u.role === "VIP" ? "Free" : "VIP"}">${u.role === "VIP" ? "Hạ Free" : "Lên VIP"}</button>
                      <button class="btn btn-secondary btn-xs adm-extend" data-u="${escapeHtml(u.username)}" data-exp="${escapeHtml(u.expiryDate)}">+1 Năm</button>
                      <button class="btn ${u.status === "Banned" ? "btn-success" : "btn-danger"} btn-xs adm-ban" data-u="${escapeHtml(u.username)}" data-status="${u.status}">${u.status === "Banned" ? "Mở khóa" : "Khóa"}</button>
                      <button class="btn btn-ghost btn-xs adm-del" data-u="${escapeHtml(u.username)}">Xóa</button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;

      document.getElementById("admMemberSearch").oninput = (e) => {
        state.adminMemberSearch = e.target.value;
        renderAdminConsole();
        const inp = document.getElementById("admMemberSearch");
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      };

      document.getElementById("admCreateForm").onsubmit = async (e) => {
        e.preventDefault();
        const r = await ApiService.call({
          action: "adminCreateUser",
          adminPassword: state.adminPasswordCache,
          username: document.getElementById("admNewUser").value.trim(),
          password: document.getElementById("admNewPass").value,
          fullName: document.getElementById("admNewName").value.trim(),
          role: document.getElementById("admNewRole").value
        });
        showToast(r.message || "Hoàn tất");
        await syncAdminData(true);
      };

      body.querySelectorAll(".adm-save-name").forEach((b) => {
        b.onclick = async () => {
          const uname = b.dataset.u;
          const inp = body.querySelector(`.adm-name-inp[data-u="${CSS.escape(uname)}"]`);
          if (!inp) return;
          b.disabled = true;
          await ApiService.call({ action: "adminUpdateUser", adminPassword: state.adminPasswordCache, username: uname, fullName: inp.value.trim() });
          showToast(`Đã lưu tên hiển thị mới cho ${uname}`);
          await syncAdminData(true);
        };
      });

      body.querySelectorAll(".adm-toggle-role").forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          await ApiService.call({ action: "adminUpdateUser", adminPassword: state.adminPasswordCache, username: b.dataset.u, role: b.dataset.role });
          showToast(`Đã chuyển ${b.dataset.u} sang ${b.dataset.role}`);
          await syncAdminData(true);
        };
      });

      body.querySelectorAll(".adm-extend").forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          const base = b.dataset.exp ? new Date(b.dataset.exp) : new Date();
          const d = isNaN(base.getTime()) ? new Date() : base;
          d.setFullYear(d.getFullYear() + 1);
          const nextExp = d.toISOString().slice(0, 10);
          await ApiService.call({ action: "adminUpdateUser", adminPassword: state.adminPasswordCache, username: b.dataset.u, expiryDate: nextExp });
          showToast(`Gia hạn ${b.dataset.u} tới ${nextExp}`);
          await syncAdminData(true);
        };
      });

      body.querySelectorAll(".adm-ban").forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          const next = b.dataset.status === "Banned" ? "Active" : "Banned";
          await ApiService.call({ action: "adminUpdateUser", adminPassword: state.adminPasswordCache, username: b.dataset.u, status: next });
          showToast(`Đã chuyển ${b.dataset.u} sang ${next}`);
          await syncAdminData(true);
        };
      });

      body.querySelectorAll(".adm-del").forEach((b) => {
        b.onclick = async () => {
          if (!confirm(`Xóa vĩnh viễn tài khoản ${b.dataset.u}?`)) return;
          b.disabled = true;
          await ApiService.call({ action: "adminDeleteUser", adminPassword: state.adminPasswordCache, username: b.dataset.u });
          showToast(`Đã xóa ${b.dataset.u}`);
          await syncAdminData(true);
        };
      });
      return;
    }

    // TAB 2: CHỜ DUYỆT
    if (state.adminTab === "pending") {
      if (pendingList.length === 0) {
        body.innerHTML = '<div class="tree-empty">Hiện không có tài khoản nào đang chờ duyệt.</div>';
        return;
      }
      body.innerHTML = `
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead><tr><th>Username</th><th>Tên hiển thị</th><th>SĐT / Zalo</th><th>Ngày đăng ký</th><th>Thao tác duyệt</th></tr></thead>
            <tbody>
              ${pendingList.map((u) => `
                <tr>
                  <td class="mono"><strong>${escapeHtml(u.username)}</strong></td>
                  <td>${escapeHtml(u.fullName)}</td>
                  <td class="mono">${escapeHtml(u.phone || "—")}</td>
                  <td class="mono">${u.createdAt ? new Date(u.createdAt).toLocaleDateString("vi-VN") : "—"}</td>
                  <td>
                    <div class="admin-actions-cell">
                      <button class="btn btn-success btn-xs adm-approve" data-u="${escapeHtml(u.username)}" data-role="Free">Duyệt Free</button>
                      <button class="btn btn-primary btn-xs adm-approve" data-u="${escapeHtml(u.username)}" data-role="VIP">Duyệt VIP</button>
                      <button class="btn btn-danger btn-xs adm-reject" data-u="${escapeHtml(u.username)}">Từ chối</button>
                    </div>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `;
      body.querySelectorAll(".adm-approve").forEach((btn) => {
        btn.onclick = async () => {
          btn.disabled = true;
          const r = await ApiService.call({ action: "adminApproveUser", adminPassword: state.adminPasswordCache, username: btn.dataset.u, role: btn.dataset.role, approve: true });
          showToast(r.message || "Đã duyệt");
          await syncAdminData(true);
        };
      });
      body.querySelectorAll(".adm-reject").forEach((btn) => {
        btn.onclick = async () => {
          btn.disabled = true;
          const r = await ApiService.call({ action: "adminApproveUser", adminPassword: state.adminPasswordCache, username: btn.dataset.u, approve: false });
          showToast(r.message || "Đã từ chối");
          await syncAdminData(true);
        };
      });
      return;
    }

    // TAB 3: NỘI DUNG HIỂN THỊ, NGÂN HÀNG, THANH TOÁN TỰ ĐỘNG & ZALO
    if (state.adminTab === "settings") {
      const s = state.settings;
      const allMods = (state.tree && state.tree.children) || [];
      body.innerHTML = `
        <form id="admSettingsForm" class="admin-settings-grid">
          <div class="admin-settings-card">
            <h3>Ngân hàng &amp; Thanh toán VIP</h3>
            <div class="field">
              <label>Ngân hàng (VietQR)</label>
              <select id="cfgBankCode">
                ${VIETQR_BANKS.map((b) => `<option value="${b.code}" ${s.bankCode === b.code ? "selected" : ""}>${b.name} (${b.code})</option>`).join("")}
              </select>
            </div>
            <div class="field">
              <label>Tên ngân hàng hiển thị</label>
              <input id="cfgBankName" value="${escapeHtml(s.bankName)}" required />
            </div>
            <div class="field-row">
              <div class="field">
                <label>Số tài khoản (STK)</label>
                <input id="cfgAccountNo" value="${escapeHtml(s.accountNo)}" required />
              </div>
              <div class="field">
                <label>Tên chủ tài khoản</label>
                <input id="cfgAccountName" value="${escapeHtml(s.accountName)}" required />
              </div>
            </div>
            <div class="field-row">
              <div class="field">
                <label>Giá VIP (VNĐ)</label>
                <input id="cfgVipPrice" type="number" value="${parseInt(s.vipPrice, 10) || 499000}" required />
              </div>
              <div class="field">
                <label>Giá gốc (VNĐ)</label>
                <input id="cfgVipOrigPrice" type="number" value="${parseInt(s.vipOriginalPrice, 10) || 1500000}" required />
              </div>
            </div>
            <div class="field">
              <label>Nội dung chuyển khoản mặc định</label>
              <input id="cfgPaySyntax" value="${escapeHtml(s.paymentSyntax)}" required />
            </div>
          </div>

          <div class="admin-settings-card">
            <h3>Hỗ trợ Zalo, Hiển thị &amp; Thanh toán tự động</h3>
            <div class="field-row">
              <div class="field">
                <label>Số Zalo hỗ trợ</label>
                <input id="cfgZaloPhone" value="${escapeHtml(s.zaloPhone)}" required />
              </div>
              <div class="field">
                <label>Số Hotline</label>
                <input id="cfgHotline" value="${escapeHtml(s.hotline)}" required />
              </div>
            </div>
            <div class="field">
              <label>Đường dẫn Zalo hỗ trợ</label>
              <input id="cfgZaloLink" value="${escapeHtml(s.zaloLink)}" required />
            </div>
            <div class="field">
              <label>Tên hiển thị thương hiệu</label>
              <input id="cfgSiteName" value="${escapeHtml(s.siteName)}" required />
            </div>
            <label class="toggle-row">
              <span><strong>Bật thanh toán tự động</strong> (tự kích hoạt VIP khi khớp nội dung CK)</span>
              <input id="cfgAutoPayEnabled" type="checkbox" ${s.autoPayEnabled ? "checked" : ""} />
            </label>
            <div class="field">
              <label>API Endpoint kiểm tra giao dịch (SePay / Casso / JSON)</label>
              <input id="cfgAutoPayUrl" value="${escapeHtml(s.autoPayApiUrl || "")}" placeholder="https://..." />
            </div>
            <div class="field">
              <label>API Token (nếu có)</label>
              <input id="cfgAutoPayToken" type="password" value="${escapeHtml(s.autoPayApiToken || "")}" placeholder="Bearer token..." />
            </div>
          </div>

          <div class="admin-settings-card full">
            <h3>Nội dung trang chủ</h3>
            <div class="field">
              <label>Tiêu đề chính (Hero)</label>
              <input id="cfgHeroTitle" value="${escapeHtml(s.heroTitle)}" required />
            </div>
            <div class="field">
              <label>Mô tả ngắn (Hero)</label>
              <input id="cfgHeroDesc" value="${escapeHtml(s.heroDesc)}" required />
            </div>
          </div>

          <div class="admin-settings-card full">
            <h3>Chọn chuyên mục hiển thị &amp; Học thử miễn phí (${allMods.length} chuyên mục)</h3>
            <div class="module-perm-list">
              ${allMods.map((m) => `
                <div class="module-perm-item">
                  <span class="module-perm-name" title="${escapeHtml(m.name)}">${escapeHtml(m.name)}</span>
                  <div class="module-perm-checks">
                    <label><input type="checkbox" class="cfg-mod-show" value="${escapeHtml(m.id)}" ${!isHiddenModuleId(m.id) ? "checked" : ""} /> Hiện</label>
                    <label><input type="checkbox" class="cfg-mod-free" value="${escapeHtml(m.id)}" ${isFreeModuleId(m.id) ? "checked" : ""} /> Học thử</label>
                  </div>
                </div>
              `).join("")}
            </div>
            <div class="modal-actions">
              <button type="submit" id="cfgSaveBtn" class="btn btn-primary">Lưu cấu hình &amp; Áp dụng ngay</button>
            </div>
          </div>
        </form>
      `;

      document.getElementById("cfgBankCode").onchange = (e) => {
        const found = VIETQR_BANKS.find((b) => b.code === e.target.value);
        if (found) document.getElementById("cfgBankName").value = found.name;
      };

      document.getElementById("admSettingsForm").onsubmit = async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById("cfgSaveBtn");
        saveBtn.disabled = true;
        saveBtn.textContent = "Đang lưu...";

        const freeModuleIds = Array.from(body.querySelectorAll(".cfg-mod-free:checked")).map((c) => c.value);
        const hiddenModuleIds = Array.from(body.querySelectorAll(".cfg-mod-show:not(:checked)")).map((c) => c.value);

        const nextSettings = {
          siteName: document.getElementById("cfgSiteName").value.trim(),
          heroTitle: document.getElementById("cfgHeroTitle").value.trim(),
          heroDesc: document.getElementById("cfgHeroDesc").value.trim(),
          bankCode: document.getElementById("cfgBankCode").value,
          bankName: document.getElementById("cfgBankName").value.trim(),
          accountNo: document.getElementById("cfgAccountNo").value.trim(),
          accountName: document.getElementById("cfgAccountName").value.trim(),
          vipPrice: parseInt(document.getElementById("cfgVipPrice").value, 10) || 499000,
          vipOriginalPrice: parseInt(document.getElementById("cfgVipOrigPrice").value, 10) || 1500000,
          paymentSyntax: document.getElementById("cfgPaySyntax").value.trim(),
          autoPayEnabled: document.getElementById("cfgAutoPayEnabled").checked,
          autoPayApiUrl: document.getElementById("cfgAutoPayUrl").value.trim(),
          autoPayApiToken: document.getElementById("cfgAutoPayToken").value.trim(),
          zaloPhone: document.getElementById("cfgZaloPhone").value.trim(),
          zaloLink: document.getElementById("cfgZaloLink").value.trim(),
          hotline: document.getElementById("cfgHotline").value.trim(),
          freeModuleIds,
          hiddenModuleIds
        };

        try {
          const r = await ApiService.call({
            action: "adminSaveSettings",
            adminPassword: state.adminPasswordCache,
            settings: nextSettings
          });
          if (!r.success) throw new Error(r.message || "Không lưu được.");
          applySiteSettings(r.settings || nextSettings);
          showToast("Đã lưu và áp dụng cấu hình lên toàn trang!");
        } catch (err) {
          showToast("Lỗi lưu cấu hình: " + err.message);
        } finally {
          saveBtn.disabled = false;
          saveBtn.textContent = "Lưu cấu hình & Áp dụng ngay";
        }
      };
      return;
    }

    // TAB 4: VI PHẠM & CẢNH BÁO
    if (state.adminTab === "violations") {
      body.innerHTML = `
        <h3 style="font-size:13px;margin-bottom:8px;color:var(--text-bright)">Tài khoản có dấu hiệu vi phạm (${violationUsers.length})</h3>
        <div class="admin-table-wrap" style="margin-bottom:16px">
          <table class="admin-table">
            <thead><tr><th>Username</th><th>Tên hiển thị</th><th>Trạng thái</th><th>Số lần vi phạm</th><th>Hành động</th></tr></thead>
            <tbody>
              ${violationUsers.length === 0 ? '<tr><td colspan="5" class="muted" style="text-align:center">Không có tài khoản vi phạm.</td></tr>' :
                violationUsers.map((u) => `
                  <tr>
                    <td class="mono"><strong>${escapeHtml(u.username)}</strong></td>
                    <td>${escapeHtml(u.fullName)}</td>
                    <td><span class="status-pill ${escapeHtml(u.status)}">${escapeHtml(u.status)}</span></td>
                    <td class="mono">${u.violationCount || 0} / 5</td>
                    <td>
                      <div class="admin-actions-cell">
                        <button class="btn btn-primary btn-xs adm-warn" data-u="${escapeHtml(u.username)}">Gửi cảnh báo</button>
                        <button class="btn btn-secondary btn-xs adm-reset-v" data-u="${escapeHtml(u.username)}">Reset vi phạm</button>
                        <button class="btn btn-danger btn-xs adm-ban-v" data-u="${escapeHtml(u.username)}">Khóa</button>
                      </div>
                    </td>
                  </tr>
                `).join("")}
            </tbody>
          </table>
        </div>

        <h3 style="font-size:13px;margin-bottom:8px;color:var(--text-bright)">Nhật ký bảo mật (${alerts.length})</h3>
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead><tr><th>Thời gian</th><th>Username</th><th>Thiết bị 1</th><th>Thiết bị 2</th><th>Khoảng cách</th><th>Ghi chú</th></tr></thead>
            <tbody>
              ${alerts.length === 0 ? '<tr><td colspan="6" class="muted" style="text-align:center">Chưa có cảnh báo nào.</td></tr>' :
                alerts.slice(0, 40).map((a) => `
                  <tr>
                    <td class="mono" style="font-size:11px">${a.timestamp ? new Date(a.timestamp).toLocaleString("vi-VN") : "—"}</td>
                    <td class="mono"><strong>${escapeHtml(a.username)}</strong></td>
                    <td class="mono" style="font-size:11px">${escapeHtml(a.ip1)}<br><span class="muted">${escapeHtml(a.loc1)}</span></td>
                    <td class="mono" style="font-size:11px">${escapeHtml(a.ip2)}<br><span class="muted">${escapeHtml(a.loc2)}</span></td>
                    <td class="mono">${a.distanceKm ? a.distanceKm + " km" : "—"}</td>
                    <td style="font-size:11.5px">${escapeHtml(a.note)}</td>
                  </tr>
                `).join("")}
            </tbody>
          </table>
        </div>
      `;

      body.querySelectorAll(".adm-warn").forEach((b) => {
        b.onclick = async () => {
          const msg = prompt(`Nhập nội dung cảnh báo gửi tới ${b.dataset.u}:`, "Cảnh báo từ Quản trị viên: Phát hiện đăng nhập bất thường từ IP xa. Vui lòng không chia sẻ tài khoản.");
          if (!msg) return;
          b.disabled = true;
          const r = await ApiService.call({ action: "adminSendWarning", adminPassword: state.adminPasswordCache, username: b.dataset.u, message: msg });
          showToast(r.message || "Đã gửi cảnh báo");
          await syncAdminData(true);
        };
      });

      body.querySelectorAll(".adm-reset-v").forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          await ApiService.call({ action: "adminUpdateUser", adminPassword: state.adminPasswordCache, username: b.dataset.u, status: "Active", violationCount: 0 });
          showToast(`Đã xóa vi phạm cho ${b.dataset.u}`);
          await syncAdminData(true);
        };
      });

      body.querySelectorAll(".adm-ban-v").forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          await ApiService.call({ action: "adminUpdateUser", adminPassword: state.adminPasswordCache, username: b.dataset.u, status: "Banned" });
          showToast(`Đã khóa ${b.dataset.u}`);
          await syncAdminData(true);
        };
      });
      return;
    }

    // TAB 5: PHIÊN HOẠT ĐỘNG
    if (state.adminTab === "sessions") {
      body.innerHTML = `
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead><tr><th>Username</th><th>IP</th><th>Vị trí</th><th>Thiết bị</th><th>Hoạt động cuối</th><th>Hành động</th></tr></thead>
            <tbody>
              ${sessions.length === 0 ? '<tr><td colspan="6" class="muted" style="text-align:center">Không có phiên nào đang hoạt động.</td></tr>' :
                sessions.map((s) => `
                  <tr>
                    <td class="mono"><strong>${escapeHtml(s.username)}</strong></td>
                    <td class="mono">${escapeHtml(s.ip)}</td>
                    <td>${escapeHtml(s.city)}${s.country ? ", " + escapeHtml(s.country) : ""}</td>
                    <td style="font-size:11px;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(s.deviceInfo)}</td>
                    <td class="mono" style="font-size:11px">${s.lastHeartbeat ? new Date(s.lastHeartbeat).toLocaleTimeString("vi-VN") : "—"}</td>
                    <td><button class="btn btn-danger btn-xs adm-kick" data-u="${escapeHtml(s.username)}" data-t="${escapeHtml(s.token)}">Ngắt phiên</button></td>
                  </tr>
                `).join("")}
            </tbody>
          </table>
        </div>
      `;
      body.querySelectorAll(".adm-kick").forEach((b) => {
        b.onclick = async () => {
          b.disabled = true;
          await ApiService.call({ action: "adminKickSession", adminPassword: state.adminPasswordCache, username: b.dataset.u, token: b.dataset.t });
          showToast("Đã ngắt phiên thiết bị.");
          await syncAdminData(true);
        };
      });
    }
  }

  // ==================== RAIL & EVENTS ====================
  function setActiveRail(key) {
    document.querySelectorAll(".rail-item").forEach((b) => b.classList.toggle("active", b.dataset.rail === key));
  }

  function closeMobileRail() {
    el.iconRail.classList.remove("open");
    el.railOverlay.classList.add("hidden");
  }

  function initAntiCopy() {
    if (!CONFIG.ENABLE_ANTI_COPY) return;

    const isEditable = (target) => target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

    // Khóa chuột phải toàn trang
    document.addEventListener("contextmenu", (e) => {
      e.preventDefault();
    });

    // Khóa chọn chữ, sao chép, cắt, kéo thả ngoài ô nhập liệu
    ["copy", "cut", "selectstart", "dragstart"].forEach((evt) => {
      document.addEventListener(evt, (e) => {
        if (!isEditable(e.target)) e.preventDefault();
      });
    });

    // Khóa tổ hợp phím xem nguồn (Ctrl+U), tải/lưu trang (Ctrl+S), in (Ctrl+P), DevTools (F12, Ctrl+Shift+I/J/C/K)
    window.addEventListener("keydown", (e) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (e.key === "F12") {
        e.preventDefault();
        return;
      }
      if (mod && (k === "u" || k === "s" || k === "p")) {
        e.preventDefault();
        return;
      }
      if (mod && e.shiftKey && (k === "i" || k === "j" || k === "c" || k === "k")) {
        e.preventDefault();
        return;
      }
      if (e.metaKey && e.altKey && (k === "i" || k === "j" || k === "u" || k === "c")) {
        e.preventDefault();
        return;
      }
      if (mod && (k === "c" || k === "x" || k === "a") && !isEditable(e.target)) {
        e.preventDefault();
      }
    }, true);
  }

  function initEvents() {
    el.docFrame.addEventListener("load", () => el.viewerLoader.classList.add("hidden"));
    el.homeBtn.addEventListener("click", showDashboard);
    el.railLogoBtn.addEventListener("click", showDashboard);

    el.exploreBtn.addEventListener("click", () => el.modulesSection.scrollIntoView({ behavior: "smooth", block: "start" }));
    el.freeTrialBtn.addEventListener("click", () => {
      const firstFree = getVisibleModules().find((m) => isFreeModuleId(m.id));
      if (firstFree) openFolder(firstFree.id);
      else showToast("Hiện chưa có chuyên mục học thử.");
    });

    document.querySelectorAll(".rail-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.rail;
        setActiveRail(key);
        closeMobileRail();

        if (key === "dashboard") {
          showDashboard();
        } else if (key === "library") {
          state.onlyBookmarks = false;
          renderTree();
          openExplorerDrawer();
        } else if (key === "courses") {
          showDashboard();
          el.modulesSection.scrollIntoView({ behavior: "smooth" });
        } else if (key === "videos") {
          state.onlyBookmarks = false;
          state.typeFilter = "video";
          el.filterChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === "video"));
          renderTree();
          openExplorerDrawer();
        } else if (key === "cad") {
          showDashboard();
          state.moduleCategory = "cad";
          el.categoryBar.querySelectorAll(".cat-chip").forEach((c) => c.classList.toggle("active", c.dataset.cat === "cad"));
          renderModulesGrid();
          el.modulesSection.scrollIntoView({ behavior: "smooth" });
        } else if (key === "bookmarks") {
          state.onlyBookmarks = true;
          state.typeFilter = "all";
          el.filterChips.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c.dataset.filter === "all"));
          renderTree();
          openExplorerDrawer();
        } else if (key === "settings") {
          el.settingsModal.classList.remove("hidden");
        }
      });
    });

    el.mobileRailBtn.addEventListener("click", () => {
      el.iconRail.classList.toggle("open");
      el.railOverlay.classList.toggle("hidden", !el.iconRail.classList.contains("open"));
    });
    el.railOverlay.addEventListener("click", closeMobileRail);
    el.closeDrawerBtn.addEventListener("click", closeExplorerDrawer);
    el.drawerOverlay.addEventListener("click", closeExplorerDrawer);

    let searchTimer = null;
    el.searchInput.addEventListener("input", () => {
      const val = el.searchInput.value;
      el.clearSearchBtn.classList.toggle("hidden", !val);
      el.kbdHint.classList.toggle("hidden", Boolean(val));
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.searchQuery = val;
        state.onlyBookmarks = false;
        renderTree();
        if (val.trim().length > 0) openExplorerDrawer();
      }, 140);
    });
    el.clearSearchBtn.addEventListener("click", () => {
      el.searchInput.value = "";
      el.clearSearchBtn.classList.add("hidden");
      el.kbdHint.classList.remove("hidden");
      state.searchQuery = "";
      renderTree();
    });

    el.categoryBar.addEventListener("click", (e) => {
      const btn = e.target.closest(".cat-chip");
      if (!btn) return;
      el.categoryBar.querySelectorAll(".cat-chip").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      state.moduleCategory = btn.dataset.cat;
      renderModulesGrid();
    });

    el.filterChips.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      el.filterChips.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
      btn.classList.add("active");
      state.typeFilter = btn.dataset.filter;
      state.onlyBookmarks = false;
      renderTree();
    });

    el.expandAllBtn.addEventListener("click", () => {
      for (const child of getVisibleModules()) {
        if (child.type === "folder") state.expandedIds.add(child.id);
      }
      renderTree();
    });
    el.collapseAllBtn.addEventListener("click", () => {
      state.expandedIds.clear();
      renderTree();
    });

    el.markCompleteBtn.addEventListener("click", () => {
      if (!state.activeItemId) return;
      const isNowDone = !state.completedIds.has(state.activeItemId);
      if (isNowDone) state.completedIds.add(state.activeItemId);
      else state.completedIds.delete(state.activeItemId);
      localStorage.setItem(STORAGE_COMPLETED, JSON.stringify([...state.completedIds]));
      updateCompleteButton();
      updateProgressUI();
      renderRightPanel();
      renderModulesGrid();
      renderTree();
      showToast(isNowDone ? "Đã đánh dấu hoàn thành bài học" : "Đã bỏ đánh dấu hoàn thành");
    });

    el.prevLessonBtn.addEventListener("click", () => {
      const curr = state.itemById.get(state.activeItemId);
      if (curr && curr._flatIndex > 0) openItem(state.flatItems[curr._flatIndex - 1].id);
    });
    el.nextLessonBtn.addEventListener("click", () => {
      const curr = state.itemById.get(state.activeItemId);
      if (curr && curr._flatIndex < state.flatItems.length - 1) openItem(state.flatItems[curr._flatIndex + 1].id);
    });
    el.fullscreenBtn.addEventListener("click", () => {
      if (!document.fullscreenElement) el.viewerFrameWrap.requestFullscreen?.();
      else document.exitFullscreen?.();
    });
    const cycleServer = () => {
      if (!state.viewerSources.length) return;
      const nextIdx = (state.viewerSourceIdx + 1) % state.viewerSources.length;
      loadViewerSource(nextIdx);
      showToast("Đã chuyển sang " + state.viewerSources[nextIdx].label);
    };
    el.switchServerBtn.addEventListener("click", cycleServer);
    el.viewerHelpBar.addEventListener("click", cycleServer);
    el.reloadViewerBtn.addEventListener("click", () => {
      if (state.viewerSources.length) {
        loadViewerSource(state.viewerSourceIdx);
        showToast("Đang tải lại...");
      }
    });
    el.popupPlayerBtn.addEventListener("click", () => {
      if (!state.activeItemId) return;
      const url = `https://drive.google.com/file/d/${encodeURIComponent(state.activeItemId)}/preview`;
      const w = Math.min(1040, Math.round(window.screen.availWidth * 0.82));
      const h = Math.min(640, Math.round(window.screen.availHeight * 0.78));
      const left = Math.round((window.screen.availWidth - w) / 2);
      const top = Math.round((window.screen.availHeight - h) / 2);
      window.open(url, "ethub_video_player", `width=${w},height=${h},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no,resizable=yes`);
    });

    const savedTheme = localStorage.getItem(STORAGE_THEME) || "dark";
    document.documentElement.setAttribute("data-theme", savedTheme);
    const toggleTheme = () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem(STORAGE_THEME, next);
      showToast(next === "dark" ? "Đã chuyển sang giao diện Tối" : "Đã chuyển sang giao diện Sáng");
    };
    el.themeToggleBtn.addEventListener("click", toggleTheme);
    el.settingsThemeBtn.addEventListener("click", toggleTheme);

    el.notifBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      el.notifPopover.classList.toggle("hidden");
    });
    el.clearNotifBtn.addEventListener("click", () => {
      state.notifs = [];
      localStorage.setItem(STORAGE_NOTIFS, "[]");
      renderNotifications();
    });
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".notif-wrap")) el.notifPopover.classList.add("hidden");
    });

    el.vipModalBtn.addEventListener("click", () => openVipModal());
    el.closeVipModalBtn.addEventListener("click", () => el.vipModal.classList.add("hidden"));
    el.vipOpenLoginBtn.addEventListener("click", () => {
      el.vipModal.classList.add("hidden");
      openAuthModal("login");
    });
    el.copyBankBtn.addEventListener("click", () => {
      const s = state.settings;
      const syntax = getActiveTransferSyntax();
      navigator.clipboard.writeText(`${s.bankName} - STK: ${s.accountNo} - ${s.accountName} - ${formatVnd(s.vipPrice)} - ${syntax}`)
        .then(() => showToast("Đã sao chép thông tin chuyển khoản!"));
    });

    el.autoPayCheckBtn.addEventListener("click", async () => {
      if (!state.user || !state.token) {
        el.vipModal.classList.add("hidden");
        openAuthModal("login");
        showToast("Vui lòng đăng nhập tài khoản trước khi kiểm tra thanh toán.");
        return;
      }
      el.autoPayCheckBtn.disabled = true;
      el.autoPayCheckBtn.textContent = "Đang kiểm tra giao dịch...";
      el.autoPayStatusBox.classList.add("hidden");
      try {
        const res = await ApiService.call({
          action: "checkAutoPayment",
          username: state.user.username,
          token: state.token
        });
        el.autoPayStatusBox.textContent = res.message || "Hoàn tất kiểm tra.";
        el.autoPayStatusBox.className = "form-alert " + (res.upgraded ? "success" : "error");
        if (res.upgraded && res.user) {
          state.user = res.user;
          localStorage.setItem(STORAGE_SESSION, JSON.stringify({ user: state.user, token: state.token }));
          renderAuthUI();
          showToast("Tài khoản đã được nâng cấp VIP!");
        }
      } catch (err) {
        el.autoPayStatusBox.textContent = "Lỗi kiểm tra: " + err.message;
        el.autoPayStatusBox.className = "form-alert error";
      } finally {
        el.autoPayCheckBtn.disabled = false;
        el.autoPayCheckBtn.textContent = "Tôi đã chuyển khoản — Kiểm tra tự động";
      }
    });

    el.headerAuthBtn.addEventListener("click", () => {
      if (state.user) el.settingsModal.classList.remove("hidden");
      else openAuthModal("login");
    });
    el.railUserBtn.addEventListener("click", () => {
      if (state.user) el.settingsModal.classList.remove("hidden");
      else openAuthModal("login");
    });
    el.closeAuthModalBtn.addEventListener("click", () => el.authModal.classList.add("hidden"));
    document.querySelectorAll(".auth-tab").forEach((b) => {
      b.addEventListener("click", () => switchAuthTab(b.dataset.authTab));
    });

    // ĐĂNG NHẬP CHUNG: TỰ NHẬN DIỆN MẬT KHẨU ADMIN NGAY TẠI Ô MẬT KHẨU
    el.loginForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      el.loginErrorBox.classList.add("hidden");
      const rawUsername = el.loginUsername.value.trim();
      const rawPassword = el.loginPassword.value;

      el.loginSubmitBtn.disabled = true;
      el.loginSubmitBtn.textContent = "Đang xác thực...";

      try {
        // Kiểm tra hash mật khẩu Admin (chỉ cần nhập đúng mật khẩu ở ô mật khẩu là tự vào Admin)
        const pwHash = await sha256Hex(rawPassword);
        if (pwHash === ADMIN_HASH) {
          const res = await ApiService.call({ action: "adminLogin", adminPassword: rawPassword });
          if (!res.success) {
            el.loginErrorBox.textContent = res.message || "Không hợp lệ.";
            el.loginErrorBox.classList.remove("hidden");
            return;
          }
          state.adminPasswordCache = rawPassword;
          state.adminData = {
            users: res.users || [],
            sessions: res.sessions || [],
            alerts: res.alerts || [],
            syncedAt: res.syncedAt || new Date().toISOString()
          };
          if (res.settings) applySiteSettings(res.settings);
          el.authModal.classList.add("hidden");
          el.loginPassword.value = "";
          el.adminSyncMeta.textContent = "Cập nhật lúc " + new Date(state.adminData.syncedAt).toLocaleTimeString("vi-VN");
          renderAdminConsole();
          el.adminModal.classList.remove("hidden");
          return;
        }

        if (!rawUsername) {
          el.loginErrorBox.textContent = "Vui lòng nhập tên đăng nhập.";
          el.loginErrorBox.classList.remove("hidden");
          return;
        }

        await fetchClientGeo();
        const res = await ApiService.call({
          action: "login",
          username: rawUsername,
          password: rawPassword,
          ip: state.clientGeo.ip,
          city: state.clientGeo.city,
          country: state.clientGeo.country,
          lat: state.clientGeo.lat,
          lng: state.clientGeo.lng,
          userAgent: navigator.userAgent
        });
        if (!res.success) {
          if (res.error === "DISTANT_SESSION_ACTIVE" || res.error === "ACCOUNT_BANNED") {
            el.authModal.classList.add("hidden");
            showSecurityAlert("Cảnh báo đăng nhập từ IP xa", res.message, res.alertInfo || null);
            return;
          }
          el.loginErrorBox.textContent = res.message || "Đăng nhập thất bại.";
          el.loginErrorBox.classList.remove("hidden");
          return;
        }
        state.user = res.user;
        state.token = res.token;
        localStorage.setItem(STORAGE_SESSION, JSON.stringify({ user: state.user, token: state.token }));
        el.authModal.classList.add("hidden");
        renderAuthUI();
        startHeartbeat();
        showToast("Đăng nhập thành công!");
        if (res.pendingWarning) handleIncomingWarning(res.pendingWarning);
      } catch (err) {
        el.loginErrorBox.textContent = "Lỗi kết nối máy chủ: " + err.message;
        el.loginErrorBox.classList.remove("hidden");
      } finally {
        el.loginSubmitBtn.disabled = false;
        el.loginSubmitBtn.textContent = "Đăng nhập";
      }
    });

    el.registerForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      el.regMessageBox.classList.add("hidden");
      if (el.regPassword.value !== el.regPassword2.value) {
        el.regMessageBox.textContent = "Mật khẩu nhập lại không khớp.";
        el.regMessageBox.className = "form-alert error";
        return;
      }
      el.registerSubmitBtn.disabled = true;
      el.registerSubmitBtn.textContent = "Đang gửi...";
      try {
        const res = await ApiService.call({
          action: "register",
          fullName: el.regFullName.value.trim(),
          username: el.regUsername.value.trim(),
          phone: el.regPhone.value.trim(),
          password: el.regPassword.value
        });
        el.regMessageBox.textContent = res.message;
        el.regMessageBox.className = "form-alert " + (res.success ? "success" : "error");
        if (res.success) el.registerForm.reset();
      } catch (err) {
        el.regMessageBox.textContent = "Lỗi kết nối máy chủ: " + err.message;
        el.regMessageBox.className = "form-alert error";
      } finally {
        el.registerSubmitBtn.disabled = false;
        el.registerSubmitBtn.textContent = "Gửi đăng ký tài khoản";
      }
    });

    el.closeSettingsBtn.addEventListener("click", () => el.settingsModal.classList.add("hidden"));
    el.settingsAuthActionBtn.addEventListener("click", () => {
      el.settingsModal.classList.add("hidden");
      if (state.user) logoutUser();
      else openAuthModal("login");
    });

    el.closeAdminModalBtn.addEventListener("click", () => el.adminModal.classList.add("hidden"));
    el.adminLogoutBtn.addEventListener("click", () => {
      state.adminPasswordCache = "";
      el.adminModal.classList.add("hidden");
    });
    el.adminSyncBtn.addEventListener("click", () => syncAdminData(false));
    el.adminTabs.addEventListener("click", (e) => {
      const b = e.target.closest(".admin-tab");
      if (!b) return;
      state.adminTab = b.dataset.adminTab;
      renderAdminConsole();
    });

    el.secModalOkBtn.addEventListener("click", () => el.securityAlertModal.classList.add("hidden"));

    window.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        el.searchInput.focus();
      } else if (e.key === "Escape") {
        closeExplorerDrawer();
        closeMobileRail();
        el.authModal.classList.add("hidden");
        el.vipModal.classList.add("hidden");
        el.settingsModal.classList.add("hidden");
        el.securityAlertModal.classList.add("hidden");
      } else if (e.altKey && e.key === "ArrowLeft" && !el.prevLessonBtn.disabled) {
        el.prevLessonBtn.click();
      } else if (e.altKey && e.key === "ArrowRight" && !el.nextLessonBtn.disabled) {
        el.nextLessonBtn.click();
      }
    });
  }

  function init() {
    if (!window.COURSE_DATA || !window.COURSE_DATA.tree) {
      el.treeContainer.innerHTML = '<div class="tree-empty">Đang tải dữ liệu khóa học...</div>';
      return;
    }
    state.tree = window.COURSE_DATA.tree;
    state.stats = window.COURSE_DATA.stats;

    const savedSession = safeJsonParse(localStorage.getItem(STORAGE_SESSION), null);
    if (savedSession && savedSession.user && savedSession.token) {
      state.user = savedSession.user;
      state.token = savedSession.token;
    }

    indexTree(state.tree);
    applySiteSettings();
    updateProgressUI();
    renderTree();
    renderNotifications();
    renderAuthUI();
    initAntiCopy();
    initEvents();
    fetchClientGeo();
    refreshPublicSettings();

    if (state.user && state.token) {
      runHeartbeatCheck();
      startHeartbeat();
    }

    if (window.location.protocol === "file:") {
      setTimeout(() => {
        showToast("Mẹo: Đưa web lên HTTPS (Cloudflare/GitHub Pages) để trình phát video hoạt động ổn định trên mọi trình duyệt.");
      }, 1200);
    }

    const hash = window.location.hash;
    if (hash.startsWith("#item=") || hash.startsWith("#file=")) {
      const id = decodeURIComponent(hash.split("=")[1] || "");
      if (state.itemById.has(id)) openItem(id);
    }
  }

  init();
})();
