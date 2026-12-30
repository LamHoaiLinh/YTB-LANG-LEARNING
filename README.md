# YTB Language Learning

Ứng dụng Next.js dựa trên realzhangshen/shadowing_space. Phần tra dịch MyMemory và lịch ôn Leitner được điều chỉnh từ FahdAmmar/YouTube-Dual-Subtitles (xem LICENSE và LICENSE-DUAL_SUB).

Dán URL YouTube có phụ đề, chọn bản phụ đề rồi mở bài luyện. Bôi chọn từ hoặc cụm từ trong lời thoại hoặc nhập vào ô Vocabulary. Bấm **Tra nghĩa**, kiểm tra và sửa nghĩa tiếng Việt rồi **Lưu từ**. Chỉ phần văn bản tra cùng cặp ngôn ngữ được gửi đến MyMemory khi bấm tra. Có thể tự nhập nghĩa nếu dịch vụ hết hạn mức.

Mở **Ôn SRS** trong bài. Xem nghĩa rồi chọn Quên (10 phút), Nhớ (tăng một bậc) hoặc Dễ (tăng hai bậc). Các bậc là 1, 3, 7, 14 và 30 ngày. Lịch và từ vựng lưu trên trình duyệt theo từng bản phụ đề. Xóa dữ liệu trang sẽ mất tiến độ.

## Chạy ứng dụng

Dùng Node.js 22, chạy npm ci, sao chép .env.example thành .env.local, đặt TRACK_TOKEN_SECRET ngẫu nhiên riêng và chạy npm run dev. Mở http://localhost:3000. Kiểm tra bằng npm test và npm run build.

Khi triển khai chọn Next.js trên Vercel, đặt TRACK_TOKEN_SECRET trong Environment Variables và NEXT_PUBLIC_SITE_URL thành địa chỉ triển khai. Không đưa khóa vào Git. Ứng dụng cần máy chủ để lấy phụ đề. YouTube có thể hạn chế truy cập từ máy chủ. Xem README-UPSTREAM.md để biết thêm về cấu hình gốc.
