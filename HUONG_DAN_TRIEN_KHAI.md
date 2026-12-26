# Hướng Dẫn Triển Khai E-TECH HUB PRO

## 1. Cấu trúc Google Sheets (`1sKX-TiWNQV1RQ71Zj18pxa8YyxQ0-7Q_TdyBez7haMo`)
Chạy hàm **`setupSheets()`** 1 lần trong `Code.gs` để tự động tạo đủ 4 tab chuẩn:

1. **`Users`**: `Username` | `PasswordHash` | `FullName` | `Phone` | `Role` (`Free`/`VIP`/`Admin`) | `ExpiryDate` | `Status` (`Pending`/`Active`/`Warning`/`Banned`) | `ViolationCount` | `PendingWarning` | `CreatedAt`
2. **`ActiveSessions`**: `Username` | `SessionToken` | `IP` | `City` | `Country` | `Latitude` | `Longitude` | `DeviceInfo` | `LoginTime` | `LastHeartbeat`
3. **`SecurityAlerts`**: `Timestamp` | `Username` | `IP_1` | `Location_1` | `IP_2` | `Location_2` | `Distance_KM` | `ActionTaken` | `Note`
4. **`SiteSettings`**: `Key` | `Value` | `UpdatedAt` (lưu cấu hình tên web, ngân hàng, STK, giá VIP, thanh toán tự động, Zalo, danh sách chuyên mục hiển thị / học thử)

---

## 2. Triển khai Backend (`Code.gs`)
1. Mở [script.google.com](https://script.google.com) -> dán toàn bộ nội dung [Code.gs](file:///E:/Dự%20Án%20Khóa%20Học%20Điện/Code.gs).
2. Chạy hàm **`setupSheets`** 1 lần (nếu trước đó đã tạo 3 tab thì nó sẽ tự thêm tab thứ 4 `SiteSettings`).
3. Chọn **Deploy → Manage deployments → Edit → New version** để Web App nhận bản cập nhật mới nhất.

---

## 3. Lưu ý sử dụng cho Quản trị viên
- Không có bất kỳ nút quản trị nào hiển thị cho người dùng thường.
- Để mở Bảng Quản Trị: bấm nút **Đăng nhập** trên giao diện chính, bỏ trống (hoặc nhập tùy ý) ô Tên đăng nhập và nhập đúng mật khẩu quản trị vào ô **Mật khẩu** rồi bấm **Đăng nhập**.
- Bên trong Quản trị có đủ 5 khu vực: **Tài khoản & Tên hiển thị** (sửa trực tiếp tên hiển thị, gói, gia hạn, khóa/xóa, thêm mới), **Chờ duyệt**, **Nội dung & Thanh toán** (ngân hàng, STK, giá, thanh toán tự động, số/link Zalo, chọn chuyên mục hiện/ẩn & học thử), **Vi phạm & Cảnh báo**, và **Phiên hoạt động**.
