PHÂN CÔNG – KHÁ (TRƯỞNG NHÓM)

A. Chức năng trực tiếp phụ trách
- Hồ sơ cá nhân: js/views/profileView.js
- Cấu hình đợt đăng ký và quản lý trạng thái đề tài: js/views/adminPeriodsView.js
- Tổng hợp và xác nhận danh sách giao đề tài chính thức (Admin): js/views/adminAssignView.js
- Gợi ý đề tài và giảng viên phù hợp bằng AI: js/views/aiSuggestView.js
- Duyệt đề tài và rà soát trùng lặp (Admin/Giáo vụ khoa): js/views/adminReviewView.js

B. Phụ trách nền tảng dùng chung và tích hợp
- Toàn bộ css/ và assets/
- js/core/ (auth, router, utils, seed, store)
- js/components/ (layout, modal, toast, charts)
- Toàn bộ js/services/ (các dịch vụ nghiệp vụ đang được nhiều màn hình sử dụng)
- index.html, js/main.js, .vscode/, start-server.ps1, README.md
- Nhận code từ Thiên, Ngân, Kiệt; tích hợp route, kiểm tra import/đường dẫn và chạy thử toàn hệ thống.

Lưu ý: Các file nền tảng nằm trong ZIP của Khá là bản dùng chung duy nhất. Thành viên khác không tự tạo bản sao hoặc tự ý sửa các file này; đề xuất thay đổi cho Khá để tránh xung đột.