# VƯỢT CHƯỚNG NGẠI VẬT - ROAD TO MOUNT OLYMPIA (STAGE PROJECTOR & REALTIME)

Ứng dụng web minigame thi đấu tương tác lớp học theo format **Vượt Chướng Ngại Vật - Đường Lên Đỉnh Olympia**.

---

## 🎯 CÁC TÍNH NĂNG VÀ NÂNG CẤP MỚI NHẤT:

1. **Giao diện MC (`mc.html`) là Màn Hình Trình Chiếu Sân Khấu (Projector Display):**
   - Thiết kế chuẩn sân khấu truyền hình / máy chiếu lớp học: Tông màu tối sang trọng, độ tương phản cao, chữ lớn rõ nét.
   - **Bỏ toàn bộ các câu chú thích, giải thích dư thừa:** Màn hình chỉ tập trung vào yếu tố thi đấu trực quan: Tiêu đề Olympia, Bức tranh lớn 6 mảnh ghép, 6 gợi ý hàng ngang, và Bảng xếp hạng.
   - Khi có người giải được Chướng ngại vật: Màn hình lập tức hiện popup:  
     👉 **`[Tên] đã giải chướng ngại vật`** kèm nút **`ĐỒNG Ý`**.
   - Bấm **`ĐỒNG Ý`** $\rightarrow$ Bức tranh tan biến hoàn toàn, chữ **`SOFTWARE`** hiện lên rực rỡ, pháo hoa ăn mừng và hiển thị **Bảng xếp hạng trực tiếp** ngay bên dưới!

2. **Bảo mật tuyệt đối - Bỏ hết đáp án ở Frontend:**
   - Cả trên file `index.html` và `mc.html` đều **KHÔNG CÒN BẤT KỲ ĐÁP ÁN DẠNG TEXT NÀO** trong mã nguồn. Thí sinh dù có nhấn F12, Inspect Element hay xem Console cũng **hoàn toàn không thể xem trộm được đáp án**!
   - Đáp án được bảo mật bằng thuật toán băm mật mã học một chiều **SHA-256** của Web Crypto API và có sẵn file máy chủ backend **`server.js`** để kiểm tra bảo mật ở phía server.

3. **Mở gợi ý tự động & Thưởng điểm tốc độ:**
   - Khi có ít nhất 1 bạn trả lời đúng: Gợi ý và mảnh ghép đó sẽ tự động mở ra trên màn hình chiếu và trên điện thoại cả lớp!
   - Điểm gợi ý ban đầu là **100 điểm**, người đầu tiên A giải được thì được 100, người B tiếp theo được 99, người C được 98...

4. **Khóa vĩnh viễn thí sinh đoán sai CNV:**
   - Đoán sai Chướng ngại vật sẽ bị khóa quyền đoán CNV trong suốt ván đấu, **kể cả khi tải lại trang (reload) hay tắt mở lại trìn`h duyệt**!

---

## 🌐 CÁCH TRIỂN KHAI VÀ SỬ DỤNG:

### Cách 1: Triển khai trực tiếp lên Netlify Drop (Đơn giản nhất - 30 giây):

1. Mở trang: **[https://app.netlify.com/drop](https://app.netlify.com/drop)**
2. Kéo thả thư mục `New folder (2)` vào trang web Netlify.
3. Nhận ngay đường link web thật (ví dụ: `https://ten-ban-chon.netlify.app`):
   - **Chiếu lên màn hình máy chiếu:** Mở `https://ten-ban-chon.netlify.app/mc.html``
   - **Thí sinh dùng điện thoại chơi:** Mở `https://ten-ban-chon.netlify.app`

### Cách 2: Chạy với Backend Server (Node.js):

```bash
node server.js
```

Mở trình duyệt: `http://localhost:3000` (Thí sinh) và `http://localhost:3000/mc.html` (Màn hình trình chiếu).
