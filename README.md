1. Clone repo
2. Cài dependencies Backend
cd backend
npm install
cp .env.example .env
# Mở file .env và điền thông tin 
3. Cài dependencies Frontend
cd ../frontend
npm install
cp .env.example .env.local
# Mở file .env.local ghi 
 VITE_API_URL=http://localhost:5000/api
4. Chạy PostgreSQL
bước ni phải có nội dung cho file docker-compose.yml rồi mới chạy đưuọc không nó báo lỗi vì file docker-compose.yml hiện đang rỗng.
docker-compose up postgres -d
5. Chạy Migration
cd backend
npm run migration:run
6. Chạy project
# Terminal 1 - Backend
cd backend
npm run dev        # http://localhost:5000

# Terminal 2 - Frontend
cd frontend
npm run dev        # http://localhost:3000
tạo thêm merge-request test 
thêm tiếp để test MR
test lại lần nữa cho chính xác 
product kkkkkkk