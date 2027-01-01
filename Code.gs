/**
 * ============================================================================
 * E-TECH HUB PRO - BACKEND GOOGLE APPS SCRIPT WEB APP
 * ============================================================================
 * TÍNH NĂNG:
 * 1. Đăng ký tài khoản mới (Pending chờ duyệt) & Đăng nhập qua Sheet Users.
 * 2. Chống chia sẻ tài khoản theo khoảng cách IP (Haversine):
 *    - IP gần nhau (<= 50 km): ĐƯỢC PHÉP đăng nhập đồng thời trên nhiều thiết bị.
 *    - IP xa nhau (> 50 km) trong cùng cửa sổ hoạt động: CHẶN đăng nhập thứ 2,
 *      ghi log vào SecurityAlerts và tăng ViolationCount (+1). Đạt >= 5 lần tự Banned.
 * 3. Quản trị (Admin) bảo mật:
 *    - Quản lý tài khoản, duyệt tài khoản, chỉnh tên hiển thị (FullName), gói VIP/Free.
 *    - Quản lý cấu hình hiển thị & thanh toán (SiteSettings): Tên web, ngân hàng,
 *      STK, chủ TK, giá VIP, thanh toán tự động, số Zalo, đường dẫn Zalo, danh mục Free/ẩn.
 *    - Theo dõi vi phạm & gửi cảnh báo trực tiếp tới học viên.
 * ============================================================================
 */

const CONFIG = {
  SHEET_ID: '1sKX-TiWNQV1RQ71Zj18pxa8YyxQ0-7Q_TdyBez7haMo',
  ADMIN_PASSWORD: 'matkhaudung0.0.1',

  SHEET_USERS: 'Users',
  SHEET_SESSIONS: 'ActiveSessions',
  SHEET_ALERTS: 'SecurityAlerts',
  SHEET_SETTINGS: 'SiteSettings',

  HASH_PASSWORDS: false,
  SESSION_ACTIVE_WINDOW_MIN: 10,
  DISTANCE_THRESHOLD_KM: 50,
  MAX_VIOLATIONS: 5,
  DEFAULT_REGISTER_STATUS: 'Pending',
  ZALO_CONTACT: 'https://zalo.me/0799457172',

  // (Tùy chọn) URL Cloudflare Worker / Stream Proxy cho video dung lượng lớn do bạn sở hữu
  VIDEO_PROXY_URL: '',
  MAX_INLINE_MB: 12
};

const DEFAULT_SITE_SETTINGS = {
  siteName: 'E-TECH HUB',
  heroTitle: 'Kho Khóa Học & Tài Liệu Kỹ Thuật Điện – Tự Động Hóa',
  heroDesc: 'Tổng hợp bài bản 20 chuyên đề thực chiến: PLC, Điện công nghiệp, AutoCAD, Revit M&E, BIM nhà xưởng & Video sửa chữa thực tế.',
  bankCode: 'MB',
  bankName: 'MB Bank',
  accountNo: '0799457172',
  accountName: 'E-TECH HUB',
  vipPrice: 499000,
  vipOriginalPrice: 1500000,
  paymentSyntax: 'VIP ETECH',
  autoPayEnabled: false,
  autoPayApiUrl: '',
  autoPayApiToken: '',
  zaloPhone: '0799457172',
  zaloLink: 'https://zalo.me/0799457172',
  hotline: '0799457172',
  freeModuleIds: [
    '1hv3aFUdJQTfDJrqxvtdOPyfLcXt8AvC1',
    '1gWi7vv4DaezxCJcciUpPBfaWzFcQCJSC'
  ],
  hiddenModuleIds: []
};

// ==================== ĐIỂM VÀO WEB APP (CORS-FRIENDLY) ====================
function doGet(e) {
  return handleRequest_(e, {});
}

function doPost(e) {
  let body = {};
  try {
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
  } catch (err) {
    return jsonResponse_({ success: false, error: 'INVALID_JSON', message: 'Dữ liệu JSON không hợp lệ.' });
  }
  return handleRequest_(e, body);
}

function handleRequest_(e, body) {
  try {
    const params = (e && e.parameter) ? e.parameter : {};
    const action = String(body.action || params.action || 'ping').trim();

    switch (action) {
      case 'ping':
        return jsonResponse_({ success: true, message: 'E-TECH HUB Backend Online', timestamp: new Date().toISOString() });

      case 'getPublicSettings':
        return jsonResponse_({ success: true, settings: readSiteSettings_() });

      case 'getPlayableSource':
        return jsonResponse_(getPlayableSource_(body));

      case 'register':
        return jsonResponse_(registerUser_(body));
      case 'login':
        return jsonResponse_(loginUser_(body));
      case 'heartbeat':
        return jsonResponse_(heartbeat_(body));
      case 'logout':
        return jsonResponse_(logoutUser_(body));
      case 'ackWarning':
        return jsonResponse_(ackWarning_(body));
      case 'checkAutoPayment':
        return jsonResponse_(checkAutoPayment_(body));

      case 'adminLogin':
        return jsonResponse_(adminLogin_(body));
      case 'adminSync':
        return jsonResponse_(adminSync_(body));
      case 'adminSaveSettings':
        return jsonResponse_(adminSaveSettings_(body));
      case 'adminApproveUser':
        return jsonResponse_(adminApproveUser_(body));
      case 'adminUpdateUser':
        return jsonResponse_(adminUpdateUser_(body));
      case 'adminCreateUser':
        return jsonResponse_(adminCreateUser_(body));
      case 'adminDeleteUser':
        return jsonResponse_(adminDeleteUser_(body));
      case 'adminSendWarning':
        return jsonResponse_(adminSendWarning_(body));
      case 'adminKickSession':
        return jsonResponse_(adminKickSession_(body));

      default:
        return jsonResponse_({ success: false, error: 'UNKNOWN_ACTION', message: 'Action không hợp lệ: ' + action });
    }
  } catch (err) {
    Logger.log('handleRequest_ error: ' + err.stack);
    return jsonResponse_({ success: false, error: 'SERVER_ERROR', message: err.message || String(err) });
  }
}

function jsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

// ==================== KHỞI TẠO GOOGLE SHEETS ====================
function setupSheets() {
  const ss = getSpreadsheet_();

  const schema = [
    {
      name: CONFIG.SHEET_USERS,
      headers: ['Username', 'PasswordHash', 'FullName', 'Phone', 'Role', 'ExpiryDate', 'Status', 'ViolationCount', 'PendingWarning', 'CreatedAt'],
      sampleRows: [
        ['hocvienvip', preparePassword_('123456'), 'Kỹ sư Nguyễn Minh Tuấn', '0799457172', 'VIP', '2027-12-31', 'Active', 0, '', new Date().toISOString()],
        ['hocvienfree', preparePassword_('123456'), 'Học viên Dùng thử', '0909876543', 'Free', '2028-12-31', 'Active', 0, '', new Date().toISOString()],
        ['hocviencho', preparePassword_('123456'), 'Trần Văn Nam', '0912345678', 'Free', '2027-12-31', 'Pending', 0, '', new Date().toISOString()]
      ]
    },
    {
      name: CONFIG.SHEET_SESSIONS,
      headers: ['Username', 'SessionToken', 'IP', 'City', 'Country', 'Latitude', 'Longitude', 'DeviceInfo', 'LoginTime', 'LastHeartbeat'],
      sampleRows: []
    },
    {
      name: CONFIG.SHEET_ALERTS,
      headers: ['Timestamp', 'Username', 'IP_1', 'Location_1', 'IP_2', 'Location_2', 'Distance_KM', 'ActionTaken', 'Note'],
      sampleRows: []
    },
    {
      name: CONFIG.SHEET_SETTINGS,
      headers: ['Key', 'Value', 'UpdatedAt'],
      sampleRows: [
        ['site_config_json', JSON.stringify(DEFAULT_SITE_SETTINGS), new Date().toISOString()]
      ]
    }
  ];

  schema.forEach(function (cfg) {
    let sheet = ss.getSheetByName(cfg.name);
    if (!sheet) sheet = ss.insertSheet(cfg.name);
    if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, cfg.headers.length).setValues([cfg.headers]);
      sheet.getRange(1, 1, 1, cfg.headers.length).setFontWeight('bold').setBackground('#0b1120').setFontColor('#f8fafc');
      sheet.setFrozenRows(1);
      if (cfg.sampleRows.length > 0) {
        sheet.getRange(2, 1, cfg.sampleRows.length, cfg.headers.length).setValues(cfg.sampleRows);
      }
      sheet.autoResizeColumns(1, cfg.headers.length);
    }
  });

  Logger.log('setupSheets hoàn tất!');
}

function getSpreadsheet_() {
  return SpreadsheetApp.openById(CONFIG.SHEET_ID);
}

// ==================== LẤY NGUỒN PHÁT DỰ PHÒNG QUA TÀI KHOẢN CHỦ WEB ====================
function getPlayableSource_(payload) {
  const fileId = String(payload.fileId || '').trim();
  const isFree = payload.isFree === true;
  if (!fileId) return { success: false, message: 'Thiếu mã tài liệu.' };

  // Xác thực phiên người dùng nếu là bài VIP
  if (!isFree) {
    const hb = heartbeat_({ username: payload.username, token: payload.token });
    if (!hb.valid) {
      return { success: false, message: 'Vui lòng đăng nhập tài khoản VIP để truy cập tài liệu này.' };
    }
    const role = String(hb.user.role || '').toUpperCase();
    if (role !== 'VIP' && role !== 'ADMIN') {
      return { success: false, message: 'Nội dung chỉ dành cho thành viên VIP.' };
    }
  }

  // Nếu có proxy stream video riêng
  if (CONFIG.VIDEO_PROXY_URL) {
    return {
      success: true,
      mode: 'stream',
      streamUrl: CONFIG.VIDEO_PROXY_URL + encodeURIComponent(fileId)
    };
  }

  try {
    const file = DriveApp.getFileById(fileId);
    const mime = String(file.getMimeType() || '');
    const size = file.getSize();
    const maxBytes = CONFIG.MAX_INLINE_MB * 1024 * 1024;

    if (size > 0 && size <= maxBytes && (mime.indexOf('pdf') !== -1 || mime.indexOf('image/') === 0 || mime.indexOf('video/') === 0)) {
      const blob = file.getBlob();
      return {
        success: true,
        mode: 'base64',
        mimeType: mime,
        base64: Utilities.base64Encode(blob.getBytes())
      };
    }
  } catch (err) {
    // Chủ gốc của file có thể đã khóa canDownload=false -> trả fallback embed an toàn
    return {
      success: false,
      restrictedByOwner: true,
      message: 'Tài liệu gốc bị chủ sở hữu giới hạn tải trực tiếp, đang dùng trình phát dự phòng.',
      fallbackEmbeds: [
        'https://docs.google.com/file/d/' + encodeURIComponent(fileId) + '/preview',
        'https://drive.google.com/file/d/' + encodeURIComponent(fileId) + '/preview'
      ]
    };
  }

  return {
    success: false,
    fallbackEmbeds: [
      'https://docs.google.com/file/d/' + encodeURIComponent(fileId) + '/preview',
      'https://drive.google.com/file/d/' + encodeURIComponent(fileId) + '/preview'
    ]
  };
}

// ==================== SITE SETTINGS (LƯU & ĐỌC TỪ SHEET) ====================
function readSiteSettings_() {
  const cache = CacheService.getScriptCache();
  const cached = cache.get('ETHUB_SITE_SETTINGS');
  if (cached) {
    try {
      return Object.assign({}, DEFAULT_SITE_SETTINGS, JSON.parse(cached));
    } catch (e) {}
  }

  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(CONFIG.SHEET_SETTINGS);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_SETTINGS);
    sheet.getRange(1, 1, 1, 3).setValues([['Key', 'Value', 'UpdatedAt']]);
    sheet.getRange(2, 1, 1, 3).setValues([['site_config_json', JSON.stringify(DEFAULT_SITE_SETTINGS), new Date().toISOString()]]);
    return Object.assign({}, DEFAULT_SITE_SETTINGS);
  }

  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === 'site_config_json' && rows[i][1]) {
      try {
        const parsed = Object.assign({}, DEFAULT_SITE_SETTINGS, JSON.parse(String(rows[i][1])));
        cache.put('ETHUB_SITE_SETTINGS', JSON.stringify(parsed), 300);
        return parsed;
      } catch (e) {}
    }
  }
  return Object.assign({}, DEFAULT_SITE_SETTINGS);
}

function adminSaveSettings_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) {
    return { success: false, message: 'Không có quyền quản trị.' };
  }

  const incoming = payload.settings || {};
  const merged = Object.assign({}, DEFAULT_SITE_SETTINGS, readSiteSettings_(), incoming);
  merged.vipPrice = Math.max(0, parseInt(merged.vipPrice, 10) || 499000);
  merged.vipOriginalPrice = Math.max(merged.vipPrice, parseInt(merged.vipOriginalPrice, 10) || 1500000);
  merged.autoPayEnabled = Boolean(merged.autoPayEnabled);
  merged.freeModuleIds = Array.isArray(merged.freeModuleIds) ? merged.freeModuleIds : DEFAULT_SITE_SETTINGS.freeModuleIds;
  merged.hiddenModuleIds = Array.isArray(merged.hiddenModuleIds) ? merged.hiddenModuleIds : [];

  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(CONFIG.SHEET_SETTINGS);
  if (!sheet) {
    sheet = ss.insertSheet(CONFIG.SHEET_SETTINGS);
    sheet.getRange(1, 1, 1, 3).setValues([['Key', 'Value', 'UpdatedAt']]);
  }

  const rows = sheet.getDataRange().getValues();
  const nowIso = new Date().toISOString();
  let updated = false;
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0] || '').trim() === 'site_config_json') {
      sheet.getRange(i + 1, 2, 1, 2).setValues([[JSON.stringify(merged), nowIso]]);
      updated = true;
      break;
    }
  }
  if (!updated) {
    sheet.appendRow(['site_config_json', JSON.stringify(merged), nowIso]);
  }

  CacheService.getScriptCache().put('ETHUB_SITE_SETTINGS', JSON.stringify(merged), 300);
  return { success: true, message: 'Đã lưu cấu hình hiển thị & thanh toán!', settings: merged };
}

// ==================== KIỂM TRA THANH TOÁN TỰ ĐỘNG ====================
function checkAutoPayment_(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  const token = String(payload.token || '').trim();
  const settings = readSiteSettings_();

  if (!settings.autoPayEnabled) {
    return { success: false, message: 'Chức năng thanh toán tự động hiện chưa được bật.' };
  }
  if (!username || !token) {
    return { success: false, message: 'Vui lòng đăng nhập tài khoản trước khi kiểm tra thanh toán tự động.' };
  }

  const hb = heartbeat_({ username: username, token: token });
  if (!hb.valid) return { success: false, message: 'Phiên đăng nhập không hợp lệ.' };

  if (String(hb.user.role || '').toUpperCase() === 'VIP') {
    return { success: true, upgraded: true, user: hb.user, message: 'Tài khoản của bạn đã ở gói VIP!' };
  }

  if (!settings.autoPayApiUrl) {
    return { success: false, message: 'Chưa cấu hình API kiểm tra giao dịch ngân hàng. Vui lòng nhắn Zalo ' + (settings.zaloPhone || '0799457172') + ' để kích hoạt ngay.' };
  }

  try {
    const headers = {};
    if (settings.autoPayApiToken) headers['Authorization'] = 'Bearer ' + settings.autoPayApiToken;
    const resp = UrlFetchApp.fetch(settings.autoPayApiUrl, {
      method: 'get',
      headers: headers,
      muteHttpExceptions: true
    });
    const text = resp.getContentText();
    const expectedNote = (String(settings.paymentSyntax || 'VIP ETECH') + ' ' + username).toLowerCase();
    const altNote = (String(settings.paymentSyntax || 'VIP ETECH') + username).toLowerCase();
    const json = JSON.parse(text);
    const list = Array.isArray(json) ? json : (json.transactions || json.data || json.records || []);
    const requiredAmount = parseInt(settings.vipPrice, 10) || 499000;

    const matched = list.find(function (tx) {
      const desc = String(tx.description || tx.content || tx.transaction_content || tx.addInfo || '').toLowerCase();
      const amt = parseFloat(tx.amount_in || tx.amount || tx.creditAmount || 0);
      return amt >= requiredAmount && (desc.indexOf(expectedNote) !== -1 || desc.indexOf(altNote) !== -1);
    });

    if (!matched) {
      return { success: false, upgraded: false, message: 'Chưa tìm thấy giao dịch khớp nội dung "' + settings.paymentSyntax + ' ' + username + '". Hệ thống sẽ tự kiểm tra lại sau ít giây.' };
    }

    const usersSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEET_USERS);
    const userRow = findUserRow_(usersSheet, username);
    if (userRow) {
      const nextExp = new Date();
      nextExp.setFullYear(nextExp.getFullYear() + 1);
      setCellByHeader_(usersSheet, userRow.rowIndex, 'Role', 'VIP');
      setCellByHeader_(usersSheet, userRow.rowIndex, 'Status', 'Active');
      setCellByHeader_(usersSheet, userRow.rowIndex, 'ExpiryDate', formatDate_(nextExp));
      const updatedUser = buildPublicUser_(userRow.data, 'Active', parseInt(userRow.data.ViolationCount, 10) || 0);
      updatedUser.role = 'VIP';
      updatedUser.expiryDate = formatDate_(nextExp);
      return { success: true, upgraded: true, user: updatedUser, message: 'Thanh toán thành công! Tài khoản đã được nâng cấp lên VIP tự động.' };
    }
    return { success: false, message: 'Không tìm thấy tài khoản.' };
  } catch (err) {
    return { success: false, message: 'Không thể kết nối cổng kiểm tra giao dịch: ' + err.message };
  }
}

// ==================== ĐĂNG KÝ & ĐĂNG NHẬP ====================
function registerUser_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const username = String(payload.username || '').trim().toLowerCase();
    const password = String(payload.password || '');
    const fullName = String(payload.fullName || '').trim();
    const phone = String(payload.phone || '').trim();

    if (!username || !password || !fullName) {
      return { success: false, message: 'Vui lòng điền đầy đủ Tên đăng nhập, Họ tên và Mật khẩu.' };
    }
    if (!/^[a-z0-9_.-]{3,30}$/.test(username)) {
      return { success: false, message: 'Tên đăng nhập dài 3–30 ký tự, chỉ gồm chữ thường, số hoặc dấu . _ -' };
    }
    if (password.length < 4) {
      return { success: false, message: 'Mật khẩu tối thiểu 4 ký tự.' };
    }

    const ss = getSpreadsheet_();
    const usersSheet = ss.getSheetByName(CONFIG.SHEET_USERS);
    if (findUserRow_(usersSheet, username)) {
      return { success: false, message: 'Tên đăng nhập đã tồn tại. Vui lòng chọn tên khác.' };
    }

    const defaultExpiry = new Date();
    defaultExpiry.setFullYear(defaultExpiry.getFullYear() + 1);

    usersSheet.appendRow([
      username,
      preparePassword_(password),
      fullName,
      phone,
      'Free',
      formatDate_(defaultExpiry),
      CONFIG.DEFAULT_REGISTER_STATUS,
      0,
      '',
      new Date().toISOString()
    ]);

    return {
      success: true,
      status: CONFIG.DEFAULT_REGISTER_STATUS,
      message: 'Đăng ký thành công! Tài khoản đang chờ Quản trị viên duyệt.'
    };
  } finally {
    lock.releaseLock();
  }
}

function loginUser_(payload) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const username = String(payload.username || '').trim().toLowerCase();
    const password = String(payload.password || '');
    if (!username || !password) {
      return { success: false, message: 'Vui lòng nhập tên đăng nhập và mật khẩu.' };
    }

    const ss = getSpreadsheet_();
    const usersSheet = ss.getSheetByName(CONFIG.SHEET_USERS);
    const sessionsSheet = ss.getSheetByName(CONFIG.SHEET_SESSIONS);
    const alertsSheet = ss.getSheetByName(CONFIG.SHEET_ALERTS);

    const userRow = findUserRow_(usersSheet, username);
    if (!userRow) {
      return { success: false, message: 'Sai tên đăng nhập hoặc mật khẩu.' };
    }

    const u = userRow.data;
    if (String(u.PasswordHash || '') !== preparePassword_(password)) {
      return { success: false, message: 'Sai tên đăng nhập hoặc mật khẩu.' };
    }

    const status = String(u.Status || 'Active').trim();
    if (status === 'Pending') {
      return { success: false, error: 'ACCOUNT_PENDING', message: 'Tài khoản đang chờ duyệt. Vui lòng liên hệ Zalo hỗ trợ.' };
    }
    if (status === 'Banned') {
      return { success: false, error: 'ACCOUNT_BANNED', message: 'Tài khoản đã bị khóa do vi phạm chính sách bảo mật.', contact: CONFIG.ZALO_CONTACT };
    }
    if (isExpired_(u.ExpiryDate)) {
      return { success: false, error: 'ACCOUNT_EXPIRED', message: 'Tài khoản đã hết hạn sử dụng. Vui lòng gia hạn.', contact: CONFIG.ZALO_CONTACT };
    }

    const clientIp = String(payload.ip || 'Unknown').trim();
    const clientCity = String(payload.city || 'Không xác định').trim();
    const clientCountry = String(payload.country || 'VN').trim();
    const clientLat = parseFloat(payload.lat) || 0;
    const clientLng = parseFloat(payload.lng) || 0;
    const clientDevice = String(payload.userAgent || 'Unknown Device').slice(0, 200);
    const now = new Date();
    const nowIso = now.toISOString();

    const activeSessions = cleanupAndGetActiveSessions_(sessionsSheet, username, now.getTime());
    let currentViolations = parseInt(u.ViolationCount, 10) || 0;
    let newStatus = status;

    for (let i = 0; i < activeSessions.length; i++) {
      const s = activeSessions[i].data;
      const prevIp = String(s.IP || 'Unknown').trim();
      if (prevIp === clientIp) continue;

      const prevLat = parseFloat(s.Latitude) || 0;
      const prevLng = parseFloat(s.Longitude) || 0;
      const prevCity = String(s.City || 'Không xác định').trim();
      const prevCountry = String(s.Country || '').trim();

      const hasCoords = (prevLat !== 0 || prevLng !== 0) && (clientLat !== 0 || clientLng !== 0);
      const distanceKm = hasCoords
        ? Math.round(calculateHaversineKm_(prevLat, prevLng, clientLat, clientLng) * 10) / 10
        : 0;

      const diffCity = prevCity.toLowerCase() !== clientCity.toLowerCase() &&
                       prevCity !== 'Không xác định' && clientCity !== 'Không xác định';

      const isDistant = hasCoords ? (distanceKm > CONFIG.DISTANCE_THRESHOLD_KM) : diffCity;

      if (isDistant) {
        currentViolations += 1;
        if (currentViolations >= CONFIG.MAX_VIOLATIONS) newStatus = 'Banned';
        else if (newStatus === 'Active') newStatus = 'Warning';

        const loc1 = prevCity + (prevCountry ? ', ' + prevCountry : '');
        const loc2 = clientCity + (clientCountry ? ', ' + clientCountry : '');
        const actionTaken = newStatus === 'Banned' ? 'BLOCK_AND_BAN' : 'BLOCK_DISTANT_LOGIN';
        const note = 'Chặn đăng nhập đồng thời từ IP xa (' + distanceKm + ' km). Đang online tại ' + loc1 + '.';

        alertsSheet.appendRow([nowIso, username, prevIp, loc1, clientIp, loc2, distanceKm, actionTaken, note]);
        setCellByHeader_(usersSheet, userRow.rowIndex, 'Status', newStatus);
        setCellByHeader_(usersSheet, userRow.rowIndex, 'ViolationCount', currentViolations);

        return {
          success: false,
          error: newStatus === 'Banned' ? 'ACCOUNT_BANNED' : 'DISTANT_SESSION_ACTIVE',
          message: newStatus === 'Banned'
            ? 'Tài khoản bị khóa tự động do phát hiện chia sẻ tài khoản từ nhiều nơi quá ' + CONFIG.MAX_VIOLATIONS + ' lần.'
            : 'Không thể đăng nhập cùng lúc trên 2 thiết bị ở xa nhau (> ' + CONFIG.DISTANCE_THRESHOLD_KM + ' km). Thiết bị kia đang hoạt động tại ' + loc1 + '.',
          alertInfo: {
            previousIP: prevIp,
            previousLocation: loc1,
            newIP: clientIp,
            newLocation: loc2,
            distanceKm: distanceKm,
            violationCount: currentViolations,
            maxViolations: CONFIG.MAX_VIOLATIONS,
            detectedAt: nowIso
          },
          contact: CONFIG.ZALO_CONTACT
        };
      }
    }

    const newToken = generateSessionToken_(username);
    const sameIpRow = activeSessions.find(function (item) { return String(item.data.IP || '').trim() === clientIp; });
    const rowValues = [username, newToken, clientIp, clientCity, clientCountry, clientLat, clientLng, clientDevice, nowIso, nowIso];

    if (sameIpRow) {
      sessionsSheet.getRange(sameIpRow.rowIndex, 1, 1, rowValues.length).setValues([rowValues]);
    } else {
      sessionsSheet.appendRow(rowValues);
    }

    return {
      success: true,
      token: newToken,
      pendingWarning: String(u.PendingWarning || ''),
      user: buildPublicUser_(u, newStatus, currentViolations)
    };
  } finally {
    lock.releaseLock();
  }
}

function heartbeat_(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  const token = String(payload.token || '').trim();
  if (!username || !token) return { valid: false, reason: 'MISSING_SESSION' };

  const ss = getSpreadsheet_();
  const usersSheet = ss.getSheetByName(CONFIG.SHEET_USERS);
  const sessionsSheet = ss.getSheetByName(CONFIG.SHEET_SESSIONS);

  const userRow = findUserRow_(usersSheet, username);
  if (!userRow) return { valid: false, reason: 'USER_NOT_FOUND' };

  const u = userRow.data;
  const status = String(u.Status || 'Active').trim();
  if (status === 'Banned') return { valid: false, reason: 'ACCOUNT_BANNED', message: 'Tài khoản đã bị khóa.' };
  if (status === 'Pending') return { valid: false, reason: 'ACCOUNT_PENDING', message: 'Tài khoản đang chờ duyệt.' };
  if (isExpired_(u.ExpiryDate)) return { valid: false, reason: 'ACCOUNT_EXPIRED', message: 'Tài khoản đã hết hạn sử dụng.' };

  const sessionRow = findSessionByToken_(sessionsSheet, username, token);
  if (!sessionRow) return { valid: false, reason: 'SESSION_EXPIRED', message: 'Phiên đăng nhập đã kết thúc.' };

  setCellByHeader_(sessionsSheet, sessionRow.rowIndex, 'LastHeartbeat', new Date().toISOString());

  return {
    valid: true,
    pendingWarning: String(u.PendingWarning || ''),
    user: buildPublicUser_(u, status, parseInt(u.ViolationCount, 10) || 0)
  };
}

function ackWarning_(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  const token = String(payload.token || '').trim();
  const hb = heartbeat_({ username: username, token: token });
  if (!hb.valid) return { success: false };

  const usersSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEET_USERS);
  const userRow = findUserRow_(usersSheet, username);
  if (userRow) setCellByHeader_(usersSheet, userRow.rowIndex, 'PendingWarning', '');
  return { success: true };
}

function logoutUser_(payload) {
  const username = String(payload.username || '').trim().toLowerCase();
  const token = String(payload.token || '').trim();
  if (!username || !token) return { success: true };

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const sessionsSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEET_SESSIONS);
    const sessionRow = findSessionByToken_(sessionsSheet, username, token);
    if (sessionRow) sessionsSheet.deleteRow(sessionRow.rowIndex);
    return { success: true };
  } finally {
    lock.releaseLock();
  }
}

// ==================== ADMIN APIS ====================
function verifyAdminPassword_(pw) {
  return String(pw || '') === CONFIG.ADMIN_PASSWORD;
}

function adminLogin_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) {
    return { success: false, message: 'Mật khẩu quản trị không chính xác.' };
  }
  return adminSync_(payload);
}

function adminSync_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) {
    return { success: false, error: 'ADMIN_UNAUTHORIZED', message: 'Không có quyền quản trị.' };
  }

  const ss = getSpreadsheet_();
  const users = sheetToObjects_(ss.getSheetByName(CONFIG.SHEET_USERS)).map(function (u) {
    return {
      username: String(u.Username || ''),
      fullName: String(u.FullName || ''),
      phone: String(u.Phone || ''),
      role: String(u.Role || 'Free'),
      expiryDate: formatDate_(u.ExpiryDate),
      status: String(u.Status || 'Active'),
      violationCount: parseInt(u.ViolationCount, 10) || 0,
      pendingWarning: String(u.PendingWarning || ''),
      createdAt: String(u.CreatedAt || '')
    };
  });

  const sessions = sheetToObjects_(ss.getSheetByName(CONFIG.SHEET_SESSIONS)).map(function (s) {
    return {
      username: String(s.Username || ''),
      token: String(s.SessionToken || ''),
      ip: String(s.IP || ''),
      city: String(s.City || ''),
      country: String(s.Country || ''),
      deviceInfo: String(s.DeviceInfo || ''),
      loginTime: String(s.LoginTime || ''),
      lastHeartbeat: String(s.LastHeartbeat || '')
    };
  });

  const alerts = sheetToObjects_(ss.getSheetByName(CONFIG.SHEET_ALERTS)).map(function (a) {
    return {
      timestamp: String(a.Timestamp || ''),
      username: String(a.Username || ''),
      ip1: String(a.IP_1 || ''),
      loc1: String(a.Location_1 || ''),
      ip2: String(a.IP_2 || ''),
      loc2: String(a.Location_2 || ''),
      distanceKm: a.Distance_KM,
      actionTaken: String(a.ActionTaken || ''),
      note: String(a.Note || '')
    };
  }).reverse();

  return {
    success: true,
    syncedAt: new Date().toISOString(),
    settings: readSiteSettings_(),
    users: users,
    sessions: sessions,
    alerts: alerts
  };
}

function adminApproveUser_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) return { success: false, message: 'Không có quyền Admin.' };
  const username = String(payload.username || '').trim().toLowerCase();
  const role = String(payload.role || 'Free');
  const approve = payload.approve !== false;

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const usersSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEET_USERS);
    const userRow = findUserRow_(usersSheet, username);
    if (!userRow) return { success: false, message: 'Không tìm thấy tài khoản.' };

    if (!approve) {
      usersSheet.deleteRow(userRow.rowIndex);
      return { success: true, message: 'Đã từ chối và xóa tài khoản ' + username };
    }
    setCellByHeader_(usersSheet, userRow.rowIndex, 'Role', role);
    setCellByHeader_(usersSheet, userRow.rowIndex, 'Status', 'Active');
    return { success: true, message: 'Đã duyệt ' + username + ' (' + role + ')' };
  } finally {
    lock.releaseLock();
  }
}

function adminUpdateUser_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) return { success: false, message: 'Không có quyền Admin.' };
  const username = String(payload.username || '').trim().toLowerCase();

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const usersSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEET_USERS);
    const userRow = findUserRow_(usersSheet, username);
    if (!userRow) return { success: false, message: 'Không tìm thấy tài khoản.' };

    if (payload.fullName !== undefined) setCellByHeader_(usersSheet, userRow.rowIndex, 'FullName', String(payload.fullName).trim());
    if (payload.phone !== undefined) setCellByHeader_(usersSheet, userRow.rowIndex, 'Phone', String(payload.phone).trim());
    if (payload.role !== undefined) setCellByHeader_(usersSheet, userRow.rowIndex, 'Role', String(payload.role));
    if (payload.status !== undefined) setCellByHeader_(usersSheet, userRow.rowIndex, 'Status', String(payload.status));
    if (payload.expiryDate !== undefined) setCellByHeader_(usersSheet, userRow.rowIndex, 'ExpiryDate', String(payload.expiryDate));
    if (payload.violationCount !== undefined) setCellByHeader_(usersSheet, userRow.rowIndex, 'ViolationCount', parseInt(payload.violationCount, 10) || 0);

    return { success: true, message: 'Đã cập nhật ' + username };
  } finally {
    lock.releaseLock();
  }
}

function adminCreateUser_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) return { success: false, message: 'Không có quyền Admin.' };
  const username = String(payload.username || '').trim().toLowerCase();
  const password = String(payload.password || '123456');
  const fullName = String(payload.fullName || username).trim();
  const phone = String(payload.phone || '').trim();
  const role = String(payload.role || 'VIP');
  const expiry = String(payload.expiryDate || '2027-12-31');

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const usersSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEET_USERS);
    if (findUserRow_(usersSheet, username)) return { success: false, message: 'Username đã tồn tại.' };
    usersSheet.appendRow([username, preparePassword_(password), fullName, phone, role, expiry, 'Active', 0, '', new Date().toISOString()]);
    return { success: true, message: 'Đã tạo tài khoản ' + username };
  } finally {
    lock.releaseLock();
  }
}

function adminDeleteUser_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) return { success: false, message: 'Không có quyền Admin.' };
  const username = String(payload.username || '').trim().toLowerCase();
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const usersSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEET_USERS);
    const userRow = findUserRow_(usersSheet, username);
    if (userRow) usersSheet.deleteRow(userRow.rowIndex);
    return { success: true, message: 'Đã xóa ' + username };
  } finally {
    lock.releaseLock();
  }
}

function adminSendWarning_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) return { success: false, message: 'Không có quyền Admin.' };
  const username = String(payload.username || '').trim().toLowerCase();
  const warningMsg = String(payload.message || 'Cảnh báo: Phát hiện dấu hiệu chia sẻ tài khoản. Vui lòng chỉ sử dụng cá nhân.').trim();

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const ss = getSpreadsheet_();
    const usersSheet = ss.getSheetByName(CONFIG.SHEET_USERS);
    const alertsSheet = ss.getSheetByName(CONFIG.SHEET_ALERTS);
    const userRow = findUserRow_(usersSheet, username);
    if (!userRow) return { success: false, message: 'Không tìm thấy tài khoản.' };

    const curStatus = String(userRow.data.Status || 'Active');
    if (curStatus === 'Active') setCellByHeader_(usersSheet, userRow.rowIndex, 'Status', 'Warning');
    setCellByHeader_(usersSheet, userRow.rowIndex, 'PendingWarning', warningMsg);

    alertsSheet.appendRow([new Date().toISOString(), username, '-', 'Quản trị', '-', '-', 0, 'ADMIN_WARNING', warningMsg]);
    return { success: true, message: 'Đã gửi cảnh báo tới ' + username };
  } finally {
    lock.releaseLock();
  }
}

function adminKickSession_(payload) {
  if (!verifyAdminPassword_(payload.adminPassword)) return { success: false, message: 'Không có quyền Admin.' };
  const username = String(payload.username || '').trim().toLowerCase();
  const token = String(payload.token || '').trim();
  const sessionsSheet = getSpreadsheet_().getSheetByName(CONFIG.SHEET_SESSIONS);
  const row = findSessionByToken_(sessionsSheet, username, token);
  if (row) sessionsSheet.deleteRow(row.rowIndex);
  return { success: true, message: 'Đã ngắt phiên thiết bị.' };
}

// ==================== TIỆN ÍCH NỘI BỘ ====================
function cleanupAndGetActiveSessions_(sessionsSheet, usernameLower, nowMs) {
  const values = sessionsSheet.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0];
  const windowMs = CONFIG.SESSION_ACTIVE_WINDOW_MIN * 60 * 1000;
  const active = [];
  const rowsToDelete = [];

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim().toLowerCase() !== usernameLower) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) obj[String(headers[c]).trim()] = values[i][c];
    const hbTime = new Date(obj.LastHeartbeat || obj.LoginTime || 0).getTime();
    if (isNaN(hbTime) || (nowMs - hbTime) > windowMs) rowsToDelete.push(i + 1);
    else active.push({ rowIndex: i + 1, data: obj });
  }

  for (let j = rowsToDelete.length - 1; j >= 0; j--) sessionsSheet.deleteRow(rowsToDelete[j]);
  return active;
}

function findSessionByToken_(sessionsSheet, usernameLower, token) {
  const values = sessionsSheet.getDataRange().getValues();
  if (values.length < 2) return null;
  const headers = values[0];
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim().toLowerCase() === usernameLower &&
        String(values[i][1] || '').trim() === token) {
      const obj = {};
      for (let c = 0; c < headers.length; c++) obj[String(headers[c]).trim()] = values[i][c];
      return { rowIndex: i + 1, data: obj };
    }
  }
  return null;
}

function findUserRow_(sheet, usernameLower) {
  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return null;
  const headers = values[0];
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim().toLowerCase() === usernameLower) {
      const obj = {};
      for (let c = 0; c < headers.length; c++) obj[String(headers[c]).trim()] = values[i][c];
      return { rowIndex: i + 1, data: obj };
    }
  }
  return null;
}

const _headerCache = {};
function setCellByHeader_(sheet, rowIndex, headerName, value) {
  const name = sheet.getName();
  if (!_headerCache[name]) {
    const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    const map = {};
    for (let c = 0; c < headers.length; c++) map[String(headers[c]).trim()] = c + 1;
    _headerCache[name] = map;
  }
  const col = _headerCache[name][headerName];
  if (col) sheet.getRange(rowIndex, col).setValue(value);
}

function sheetToObjects_(sheet) {
  if (!sheet || sheet.getLastRow() < 2) return [];
  const values = sheet.getDataRange().getValues();
  const headers = values[0];
  const out = [];
  for (let i = 1; i < values.length; i++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) obj[String(headers[c]).trim()] = values[i][c];
    out.push(obj);
  }
  return out;
}

function buildPublicUser_(u, status, violations) {
  return {
    username: String(u.Username || ''),
    fullName: String(u.FullName || u.Username || ''),
    phone: String(u.Phone || ''),
    role: String(u.Role || 'Free'),
    expiryDate: formatDate_(u.ExpiryDate),
    status: status,
    violationCount: violations
  };
}

function isExpired_(expiryVal) {
  if (!expiryVal) return false;
  const d = new Date(expiryVal);
  if (isNaN(d.getTime())) return false;
  const endOfDay = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59);
  return endOfDay.getTime() < Date.now();
}

function calculateHaversineKm_(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function preparePassword_(raw) {
  const s = String(raw || '');
  if (!CONFIG.HASH_PASSWORDS) return s;
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    const v = b < 0 ? b + 256 : b;
    return ('0' + v.toString(16)).slice(-2);
  }).join('');
}

function generateSessionToken_(username) {
  return 'ethub_' + Date.now().toString(36) + '_' + Utilities.getUuid().replace(/-/g, '').slice(0, 16) + '_' + username.slice(0, 4);
}

function formatDate_(val) {
  if (!val) return '';
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}
