# QNU THESIS MANAGEMENT — Hệ thống Quản lý Đề tài Khóa luận & Kết nối Giảng viên – Sinh viên (ĐH Quy Nhơn)

Ứng dụng Web Frontend thuần (**HTML5 + CSS3 + Vanilla JavaScript ES6+ Modules**, không sử dụng framework/thư viện ngoài) xây dựng bám sát tài liệu phân tích thiết kế hệ thống **QNU Thesis Management** (14 nhóm màn hình, 3 vai trò: Sinh viên, Giảng viên, Admin – Giáo vụ Khoa).

---

## Giao diện & nhận diện QNU

Phiên bản này bổ sung giao diện tinh chỉnh theo tông xanh dương – đỏ gợi nhớ bộ nhận diện QNU, cùng biểu trưng SVG nội bộ tại `assets/images/qnu-mark.svg`. Biểu trưng là bản dựng tối giản lấy cảm hứng từ mô tả nhận diện thương hiệu do QNU công bố, không phải file logo vector nguyên bản. Tham khảo: [QNU – Công bố bộ nhận diện thương hiệu](https://www.qnu.edu.vn/vi/su-kien-noi-bat/truong-dai-hoc-quy-nhon-cong-bo-bo-nhan-dien-thuong-hieu).

## 1. Hướng dẫn cài đặt và chạy dự án

Vì ứng dụng sử dụng chuẩn **ES Modules (`type="module"`)**, trình duyệt yêu cầu chạy qua giao thức HTTP (`http://localhost:...`) thay vì mở trực tiếp bằng `file://`.

### Cách 1: Chạy bằng PowerShell có sẵn trên Windows (Không cần cài thêm phần mềm)

Mở PowerShell tại thư mục gốc dự án (`THLVN2`) và chạy:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-server.ps1 -Port 8080
```

Sau đó mở trình duyệt (Chrome, Edge, Safari) truy cập: `http://localhost:8080`

### Cách 2: Chạy bằng VS Code Live Server hoặc bất kỳ Static Server nào

- Mở thư mục `THLVN2` bằng VS Code, bấm **Go Live** (extension Live Server) tại `index.html`.
- Hoặc dùng `npx serve .` / `python -m http.server 8080` (nếu máy có Node.js hoặc Python).

---

## 2. Tài khoản Demo kiểm thử (Mật khẩu chung: `123456`)

| Vai trò | Email đăng nhập | Trạng thái / Kịch bản kiểm thử |
| --- | --- | --- |
| **Admin (Giáo vụ Khoa)** | `giaovu.cntt@qnu.edu.vn` | Duyệt đề tài, cấu hình đợt, giao đề tài chính thức, xử lý điều chỉnh, thống kê & CSV, quản lý tài khoản |
| **Giảng viên (4/5 đề tài)** | `nguyenvanan@qnu.edu.vn` | TS. Nguyễn Văn An — Tạo đề tài thứ 5, kiểm tra trùng lặp, khóa ở 5/5, xét duyệt SV, chấm điểm |
| **Giảng viên (Đủ 5/5 đề tài)** | `tranthibinh@qnu.edu.vn` | ThS. Trần Thị Bình — Đã đủ hạn mức 5 đề tài (khóa tạo mới), quản lý tiến độ nhóm `DT-006` |
| **Sinh viên (Chưa có đề tài)** | `4651050001@student.qnu.edu.vn` | Phạm Gia Kiệt (GPA 3.48, đủ kỹ năng) — Tra cứu ngân hàng, AI gợi ý, gửi nguyện vọng |
| **Sinh viên (Đã giao chính thức)** | `4651050002@student.qnu.edu.vn` | Nguyễn Thị Minh Anh (`QĐ-128/QĐ-KCNTT`) — Nộp báo cáo v1/v2/v3, trả lời GV, yêu cầu điều chỉnh |
| **Sinh viên (Thiếu kỹ năng & GPA trống)** | `4651050003@student.qnu.edu.vn` | Trần Quốc Bảo (GPA `"Chưa có dữ liệu"`, chưa có kỹ năng -> bị chặn đăng ký tới khi cập nhật kỹ năng) |
| **Tài khoản bị khóa** | `4651050099@student.qnu.edu.vn` | Kiểm thử chặn đăng nhập khi tài khoản bị khóa |

> Có nút **Khôi phục Demo** trên thanh tiêu đề để đặt lại toàn bộ dữ liệu LocalStorage về trạng thái mẫu ban đầu bất kỳ lúc nào.

---

## 3. Cấu trúc thư mục mã nguồn

```text
THLVN2/
├── index.html                    # Khung HTML5 chính
├── start-server.ps1              # Script chạy máy chủ HTTP cục bộ không phụ thuộc thư viện ngoài
├── README.md                     # Tài liệu hướng dẫn và ranh giới mô phỏng
├── css/
│   ├── tokens.css                # Biến màu (#6366F1 Deep Indigo), spacing, typography, shadow
│   ├── base.css                  # Reset CSS, hệ thống grid responsive
│   ├── layout.css                # App shell (sidebar, topbar, main, footer, mobile drawer)
│   └── components.css            # Card, badge, table, modal, toast, timeline, form
└── js/
    ├── main.js                   # Khởi tạo router, bảo vệ phân quyền (RBAC), bootstrap ứng dụng
    ├── core/
    │   ├── auth.js               # Xác thực email QNU, kiểm tra trạng thái tài khoản, phân quyền theo danh sách Admin
    │   ├── router.js             # Điều hướng hash SPA và kiểm tra quyền truy cập route
    │   ├── seed.js               # Bộ dữ liệu mẫu liên kết chặt bằng ID
    │   ├── store.js              # Quản lý trạng thái trung tâm với LocalStorage & SessionStorage
    │   └── utils.js              # Chuẩn hóa tiếng Việt không dấu, tính điểm tương đồng, File API, xuất CSV
    ├── services/
    │   ├── adjustmentService.js  # Quy trình điều chỉnh tên đề tài / GVHD sau phân công & Audit Timeline
    │   ├── aiMatcherService.js   # Thuật toán đối chiếu mô phỏng gợi ý đề tài & giảng viên
    │   ├── progressService.js    # Mốc báo cáo, nộp bài đa phiên bản không ghi đè, chấm điểm & trao đổi
    │   ├── registrationService.js# Đăng ký nguyện vọng, xét duyệt sơ bộ, đối soát bất thường, giao chính thức
    │   ├── statsService.js       # Tổng hợp số liệu thống kê và xuất báo cáo CSV tương thích Excel
    │   └── thesisService.js      # Đề xuất đề tài, giới hạn 5 đề tài/đợt, kiểm tra trùng lặp 2 lớp, trạng thái mở/đóng
    ├── components/
    │   ├── charts.js             # Biểu đồ SVG thuần (Donut & Horizontal Bar)
    │   ├── layout.js             # Sidebar động theo vai trò, thông báo, đăng xuất, khôi phục demo
    │   ├── modal.js              # Hộp thoại xác nhận và biểu mẫu modal
    │   └── toast.js              # Thông báo nổi (Toast)
    └── views/                    # 14 nhóm màn hình nghiệp vụ đầy đủ
        ├── homeView.js           # 1. Trang chủ & Dashboard theo vai trò
        ├── loginView.js          # 2. Đăng nhập & Quản lý tài khoản/phân quyền (Admin)
        ├── profileView.js        # 3. Hồ sơ cá nhân Sinh viên & Giảng viên
        ├── thesisBankView.js     # 4. Ngân hàng đề tài
        ├── thesisDetailView.js   # 5. Chi tiết đề tài
        ├── registrationView.js   # 6. Đăng ký & Xét duyệt đề tài
        ├── progressView.js       # 7. Theo dõi tiến độ & Phản hồi
        ├── adminStatsView.js     # 8. Thống kê & Xuất dữ liệu (Admin)
        ├── lecturerThesesView.js # 9. Đề xuất & Khởi tạo đề tài mới (Giảng viên)
        ├── adminReviewView.js    # 10. Duyệt đề tài & Rà soát trùng lặp (Admin)
        ├── adminPeriodsView.js   # 11. Cấu hình đợt đăng ký & Trạng thái đề tài
        ├── aiSuggestView.js      # 12. Gợi ý đề tài & Giảng viên bằng AI (mô phỏng)
        ├── adminAssignView.js    # 13. Tổng hợp & Xác nhận giao đề tài chính thức
        └── adjustmentView.js     # 14. Điều chỉnh đề tài & Giảng viên sau phân công
```

---

## 4. Ghi nhận giả định nghiệp vụ minh bạch

1. **Khung số sinh viên tối đa mỗi đề tài:** Tài liệu quy định số sinh viên tối đa do giảng viên thiết lập trong khung quy định của Khoa; phiên bản demo cấu hình mặc định khung cho phép từ `1` đến `3` sinh viên/đề tài.
2. **Tính hạn mức 5 đề tài còn hiệu lực:** Bao gồm các đề tài trong đợt hiện tại có trạng thái `Chờ Khoa duyệt`, `Yêu cầu chỉnh sửa` và `Đã công nhận` (không tính `Bản nháp` và đề tài đã `Bị từ chối`).
3. **Ngưỡng cảnh báo trùng lặp Lớp 1:** Trùng hoàn toàn tên đề tài (không phân biệt hoa/thường và dấu) trong cùng đợt sẽ bị chặn gửi; các đề tài có độ tương đồng `>= 45%` hoặc trùng đề tài khóa trước sẽ hiển thị bảng cảnh báo và yêu cầu giảng viên nhập giải trình điểm khác biệt.
4. **Xuất báo cáo Excel bằng JavaScript thuần:** Vì không sử dụng thư viện ngoài, hệ thống kết xuất tệp **CSV chuẩn UTF-8 BOM (`.csv`)** mở trực tiếp với tiếng Việt có dấu trên Microsoft Excel, đầy đủ các cột theo yêu cầu (`Tên sinh viên`, `Mã sinh viên`, `Tên đề tài`, `Giảng viên hướng dẫn`, `Điểm quá trình`) và hiển thị `"Chưa có"` cho dữ liệu trống.

---

## 5. Ranh giới mô phỏng Frontend & Các hạng mục cần Backend khi triển khai chính thức

Phiên bản hiện tại là **Frontend Demo thuần** sử dụng `LocalStorage` và `SessionStorage`. Hệ thống **không** tự tuyên bố đáp ứng các yêu cầu vận hành cấp máy chủ sau đây cho đến khi tích hợp Backend thực tế:

- **Xác thực & Phân quyền phía máy chủ:** Trong bản demo, `passwordDemo` và kiểm tra vai trò chạy trên trình duyệt. Khi triển khai chính thức tại ĐH Quy Nhơn, cần xác thực qua SSO/OAuth2 hoặc API máy chủ với mật khẩu băm (Argon2/bcrypt), JWT/HttpOnly Cookie và kiểm soát phân quyền RBAC trên từng API endpoint.
- **Chịu tải đồng thời 500–1000 người dùng & Thời gian phản hồi:** Cần kiến trúc Backend (API phân tầng, Connection Pooling, Redis caching, Reverse Proxy) và thực hiện kiểm thử tải thực tế (Load Testing).
- **Bảo mật dữ liệu, mã hóa & sao lưu hàng ngày:** Cần CSDL quan hệ (PostgreSQL/SQL Server), truyền tải HTTPS/TLS, mã hóa dữ liệu nhạy cảm và cơ chế backup tự động định kỳ hàng ngày ở phía máy chủ.
- **Lưu trữ tệp & Quét mã độc:** Bản demo dùng File API kiểm tra phần mở rộng (`.doc`, `.docx`, `.pdf`, `.zip`) và lưu metadata/preview nhỏ trong LocalStorage. Bản chính thức cần lưu trữ đối tượng (S3/MinIO hoặc máy chủ file bảo mật), kiểm tra MIME/chữ ký tệp thực tế và phân quyền tải xuống bằng Signed URL.
- **AI Gợi ý đề tài:** Module `aiMatcherService.js` thực hiện đối chiếu thuật toán cục bộ bằng JavaScript (trọng số kỹ năng, định hướng, chuyên ngành, GPA) và hiển thị thông báo minh bạch đây là chức năng mô phỏng, chỉ mang tính tham khảo.

