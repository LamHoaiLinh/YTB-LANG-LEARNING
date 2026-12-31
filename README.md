# YTB Language Learning

Ứng dụng Next.js dựa trên realzhangshen/shadowing_space. Phần tra dịch MyMemory và lịch ôn Leitner được điều chỉnh từ FahdAmmar/YouTube-Dual-Subtitles (xem LICENSE và LICENSE-DUAL_SUB).

Dán URL YouTube có phụ đề, chọn bản phụ đề rồi mở bài luyện. Bôi chọn từ hoặc cụm từ trong lời thoại hoặc nhập vào ô Vocabulary. Bấm **Tra nghĩa**, kiểm tra và sửa nghĩa tiếng Việt rồi **Lưu từ**. Chỉ phần văn bản tra cùng cặp ngôn ngữ được gửi đến MyMemory khi bấm tra. Có thể tự nhập nghĩa nếu dịch vụ hết hạn mức.

Mở **Ôn SRS** trong bài. Xem nghĩa rồi chọn Quên (10 phút), Nhớ (tăng một bậc) hoặc Dễ (tăng hai bậc). Các bậc là 1, 3, 7, 14 và 30 ngày. Lịch và từ vựng lưu trên trình duyệt theo từng bản phụ đề. Xóa dữ liệu trang sẽ mất tiến độ.

## Chạy ứng dụng

Dùng Node.js 22, chạy npm ci, sao chép .env.example thành .env.local, đặt TRACK_TOKEN_SECRET ngẫu nhiên riêng và chạy npm run dev. Mở http://localhost:3000. Kiểm tra bằng npm test và npm run build.

Khi triển khai chọn Next.js trên Vercel, đặt TRACK_TOKEN_SECRET trong Environment Variables và NEXT_PUBLIC_SITE_URL thành địa chỉ triển khai. Không đưa khóa vào Git. Ứng dụng cần máy chủ để lấy phụ đề. YouTube có thể hạn chế truy cập từ máy chủ. Xem README-UPSTREAM.md để biết thêm về cấu hình gốc.

## Luyện tập và ôn chung

Trong bài học, chọn câu và chế độ luyện. Chọn số lần, khoảng nghỉ 0–60 giây rồi bấm Lặp câu. Dừng để hủy cả thời gian chờ. Chế độ nhìn nghĩa dùng bản dịch tự nhập hoặc nút Dịch câu (gửi câu đến MyMemory). Người học tự đối chiếu phần nói. Sửa nội dung và mốc giây trong Sửa phụ đề và thời gian. Nên mở lại bài trong lịch sử vì nhập lại cùng bản phụ đề có thể thay thế nội dung đã chỉnh.

Ngữ pháp và bài tập AI → Sao chép prompt → gửi cho trợ lý AI bạn chọn → dán JSON hoặc chọn tệp → Nhập bài. Mỗi câu có bộ bài riêng. Đáp án mở cần tự đối chiếu theo mẫu.

Bấm Đưa câu vào sổ từ hoặc chọn cụm từ, kiểm tra nghĩa rồi Lưu từ. Ôn tập chung ở đầu trang gom thẻ đến hạn. Mọi chế độ dùng chung lịch. Nghe mẫu dùng giọng trên thiết bị, liên kết câu gốc mở lại video. Từ đề xuất xếp theo tần suất trong phụ đề, bỏ từ đã lưu. Màu trên transcript dựa vào từng từ và bậc SRS.

## Cấu hình tùy chọn

Thêm các biến máy chủ vào .env.local và khởi động lại. Không commit tệp này.

- Playlist công khai cần bật YouTube Data API v3, đặt YOUTUBE_API_KEY ở máy chủ. Dán link có list= vào ô YouTube, nhập tên khóa rồi nhập playlist. Chọn từng bài để lấy phụ đề. Danh sách lưu tại trình duyệt.
- Ghép nhanh dựa vào nhịp nghỉ và dấu câu, tạo bản mới. Ghép ngữ nghĩa cần chạy Ollama trên cùng máy, cổng 11434. Ví dụ chạy ollama pull qwen2.5:3b rồi đặt LOCAL_GROUP_MODEL=qwen2.5:3b. Mở http://localhost:3000. Mỗi lượt xử lý tối đa 40 dòng. Nội dung gốc không bị sửa.
- Whisper chạy trên máy cá nhân qua http://localhost:3000. Cài Python 3.11, chạy python -m pip install -U faster-whisper yt-dlp yt-dlp-ejs và cài Deno để hỗ trợ YouTube. Đặt LOCAL_WHISPER=1 và nếu cần PYTHON_BIN là đường dẫn python. Chạy npm run dev -- --hostname 127.0.0.1 và mở http://127.0.0.1:3000. Dán URL video được phép tải, chọn Video không có CC → Tạo phụ đề. Lần đầu cần mạng để tải mô hình base. Audio tạm được dọn khi xử lý xong bình thường. Video bị hạn chế truy cập có thể không xử lý được. Không bật trên máy chủ công cộng. Không hỗ trợ hai chức năng AI cục bộ trên Vercel.

## Bản trực tuyến GitHub Pages

Mở [LHL Language Learning](https://lamhoailinh.github.io/YTB-LANG-LEARNING/) không cần đăng nhập. GitHub Pages chỉ phục vụ giao diện tĩnh. Chức năng tự lấy phụ đề có sẵn của Shadowing Space dùng hai API máy chủ `/api/youtube/transcript/fetch` và `/api/youtube/transcript/segments`, không tự tạo phụ đề bằng Whisper.

Bản máy chủ riêng cho website (không dùng xác thực ChatGPT), có API phụ đề và API chuyển dữ liệu bằng mã dùng một lần, đã được xây dựng. Cần triển khai và cấu hình theo [hosting/INDEPENDENT.md](hosting/INDEPENDENT.md) trước khi tự lấy phụ đề và đồng bộ qua máy chủ hoạt động trực tuyến. Khi chưa cấu hình, có thể dùng [tiện ích Chromium](extension/README.md) để lấy phụ đề trực tiếp từ trang YouTube, hoặc nhập tệp phụ đề. Đồng bộ qua tệp JSON vẫn hoạt động mà không cần máy chủ; kết nối trực tiếp có thể bị mạng chặn.
