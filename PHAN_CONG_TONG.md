# PHÂN CÔNG TỔNG THỂ DỰ ÁN QNU

Khá là trưởng nhóm, quản lý mã nguồn nền tảng và tích hợp. Các ZIP của Thiên, Ngân, Kiệt chỉ chứa đúng các file view được giao; các file dùng chung tập trung trong ZIP của Khá.

## Phân công màn hình
- Khá: profileView.js, adminPeriodsView.js, adminAssignView.js, aiSuggestView.js, adminReviewView.js.
- Thiên: homeView.js, progressView.js, lecturerThesesView.js.
- Ngân: thesisBankView.js, thesisDetailView.js, adminStatsView.js.
- Kiệt: loginView.js, registrationView.js, adjustmentView.js.

## Tài nguyên dùng chung do Khá quản lý
- css/; assets/; js/core/; js/components/; js/services/; index.html; js/main.js; .vscode/; start-server.ps1; README.md.

## Lưu ý tích hợp
1. Giữ nguyên cấu trúc thư mục và tên file.
2. Thành viên chỉ chỉnh sửa các view được giao.
3. Tất cả service hiện tại tập trung ở gói Khá vì được nhiều màn hình của các thành viên cùng import.
4. Khá ghép 9 file view còn lại vào `js/views/`, kiểm tra các export/import trong `js/main.js`, sau đó chạy kiểm thử toàn bộ.
