# Hướng dẫn Test Tính năng Team

## Các file đã tạo

1. **`frontend/src/api/team.api.ts`**: API service để gọi backend
2. **`frontend/src/pages/TeamsPage.tsx`**: Component trang quản lý team
3. **`frontend/src/styles/TeamsPage.css`**: CSS styling cho trang team
4. **`frontend/src/App.tsx`**: Đã thêm route `/teams`

## Cách truy cập

Sau khi đăng nhập, truy cập: **http://localhost:5173/teams**

## Các tính năng có thể test

### 1. Quản lý Teams
- ✅ **Xem danh sách teams** của một project
- ✅ **Tạo team mới** với tên và mô tả
- ✅ **Cập nhật thông tin team** (tên, mô tả)
- ✅ **Xóa team**
- ✅ **Chọn team** để xem chi tiết

### 2. Quản lý Team Members
- ✅ **Xem danh sách thành viên** của team
- ✅ **Thêm thành viên** vào team (bằng User ID)
- ✅ **Xóa thành viên** khỏi team
- ✅ **Hiển thị trạng thái** thành viên (active, pending, inactive)

## Hướng dẫn test từng bước

### Bước 1: Khởi động ứng dụng
```bash
# Terminal 1 - Backend
cd backend
npm run dev

# Terminal 2 - Frontend
cd frontend
npm run dev
```

### Bước 2: Đăng nhập
- Truy cập http://localhost:5173
- Đăng nhập với tài khoản có sẵn

### Bước 3: Truy cập trang Teams
- Thay đổi URL thành: http://localhost:5173/teams
- Hoặc thêm link navigation vào HomePage

### Bước 4: Test tạo team
1. Nhập **Project ID** (ví dụ: 1)
2. Click nút **"+ Create Team"**
3. Nhập tên team (ví dụ: "Frontend Team")
4. Nhập mô tả (optional)
5. Click **"Create"**
6. Team mới sẽ xuất hiện trong danh sách

### Bước 5: Test chỉnh sửa team
1. Click vào một team trong danh sách
2. Click nút **"Edit Team"**
3. Thay đổi tên hoặc mô tả
4. Click **"Update"**

### Bước 6: Test thêm thành viên
1. Chọn một team
2. Click **"+ Add Member"**
3. Nhập User ID (phải tồn tại trong database)
4. Click **"Add"**
5. Thành viên mới sẽ xuất hiện trong danh sách

### Bước 7: Test xóa thành viên
1. Trong danh sách members
2. Click nút **"Remove"** bên cạnh thành viên
3. Xác nhận xóa

### Bước 8: Test xóa team
1. Click nút **"Delete"** trên team card
2. Xác nhận xóa
3. Team sẽ bị xóa khỏi danh sách

## Test với Postman (Optional)

Nếu muốn test backend trực tiếp:

### Tạo team
```
POST http://localhost:3000/api/projects/1/teams
Headers: Authorization: Bearer <token>
Body: {
  "name": "Backend Team",
  "description": "Team phát triển backend"
}
```

### Lấy danh sách teams
```
GET http://localhost:3000/api/projects/1/teams
Headers: Authorization: Bearer <token>
```

### Thêm thành viên
```
POST http://localhost:3000/api/projects/1/teams/1/members
Headers: Authorization: Bearer <token>
Body: {
  "userId": 2
}
```

## Lưu ý

1. **Project ID**: Cần phải có project trong database với ID tương ứng
2. **User ID**: Khi thêm member, User ID phải tồn tại trong database
3. **Authentication**: Phải đăng nhập trước khi truy cập trang teams
4. **Permissions**: Backend có thể có các middleware kiểm tra quyền

## Các trường hợp lỗi cần test

- ❌ Tạo team không có tên
- ❌ Thêm member với User ID không tồn tại
- ❌ Thêm member đã tồn tại trong team
- ❌ Truy cập team của project không có quyền
- ❌ Xóa team đang có members (kiểm tra backend có chặn không)

## Cải tiến có thể làm thêm

1. Thêm navigation menu để dễ truy cập trang teams
2. Tích hợp dropdown để chọn project thay vì nhập ID
3. Thêm search/filter teams
4. Hiển thị số lượng members trên team card
5. Thêm pagination nếu có nhiều teams
6. Thêm permissions management cho team members
