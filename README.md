# Employee Tracking System - Web Frontend

Ажилчдын үйл ажиллагаа сүүлчлэх систем - React web аппликейшн

## Функционал

✅ **Ажилтны үйлдэл:**
- Нэвтрэх / Бүртгүүлэх
- Ажилд ирэх/гарах цага сүүлчлэл
- Өнөөдрийн үйл ажиллагаа харах
- Ажлын төлөвлөгөө үүсгэх, өөрчлөх, баталгаажуулах
- Ажлын прогресс харах

## Технологи

- **Frontend:** React 18
- **Routing:** React Router v6
- **HTTP Client:** Axios
- **Charts:** Recharts
- **Styling:** CSS3
- **State Management:** React Context API

## Суулгах заавал

### 1. Dependencies суулгах

```bash
cd employee-tracking-frontend
npm install
```

### 2. .env файл үүсгэх (сонголтоор)

```bash
REACT_APP_API_URL=http://localhost:5000/api
```

### 3. Development сервер эхлүүлэх

```bash
npm start
```

Браузер `http://localhost:3000` дээр нээгдэнэ.

## Project Structure

```
employee-tracking-frontend/
├── public/
│   └── index.html
├── src/
│   ├── components/
│   │   ├── Navbar.js
│   │   ├── Sidebar.js
│   │   ├── AttendanceWidget.js
│   │   └── TaskStats.js
│   ├── context/
│   │   └── AuthContext.js
│   ├── pages/
│   │   ├── LoginPage.js
│   │   ├── RegisterPage.js
│   │   ├── DashboardPage.js
│   │   ├── TasksPage.js
│   │   └── AttendancePage.js
│   ├── services/
│   │   └── api.js
│   ├── styles/
│   │   ├── global.css
│   │   ├── navbar.css
│   │   ├── sidebar.css
│   │   ├── auth.css
│   │   ├── attendance.css
│   │   ├── taskstats.css
│   │   ├── tasks.css
│   │   └── dashboard.css
│   ├── App.js
│   └── index.js
├── .env
├── package.json
└── README.md
```

## Функцүүдийн тавалтал

### Login Page
- Имейл, нууц үгээр нэвтрэх
- JWT токен авах

### Register Page
- Нэр, овог, имейл, нууц үг, ажил, хэлтсээр бүртгүүлэх

### Dashboard
- Хүнээрийн үнэлгээ
- Ажилд ирэх/гарах кнопка
- Ажлын статистик (pie chart)

### Tasks Page
- Бүх ажлуудыг харах
- Шинэ ажил үүсгэх
- Ажлын статус өөрчлөх (pending → completed)
- Ажил устгах

### Attendance Page
- Өгөгдлийн хүрээг сонгох (огноо)
- Ажилд ирсэн/гарсан цагыг харах
- Ажилласан цагийг харах

## API интеграци

Бүх API endpoints:
- POST `/auth/register` - Бүртгүүлэх
- POST `/auth/login` - Нэвтрэх
- POST `/attendance/check-in` - Ажилд ирэх
- POST `/attendance/check-out` - Ажилаас гарах
- GET `/attendance/today` - Өнөөдрийн статус
- GET `/attendance/report` - Цаг хугацааны отчет
- GET `/tasks` - Бүх ажлууд
- GET `/tasks/stats` - Ажлын статистик
- POST `/tasks` - Ажил үүсгэх
- PUT `/tasks/:id` - Ажил өөрчлөх
- DELETE `/tasks/:id` - Ажил устгах

## Build & Deploy

Production build үүсгэх:

```bash
npm run build
```

Энэ нь `build/` папка үүсгэнэ, үүнийг аль ч веб серверт хостлох боломжтой.

## Дараагийн улам сайжруулалтууд

- [ ] Уулзалтуудыг харуулах хуудас
- [ ] Отчет генерац (PDF/Excel)
- [ ] Real-time статус обновления
- [ ] Мобайл responsive дизайн сайжруулах
- [ ] Dark mode
- [ ] Монгол хэл дээр бүрэн локализ хийх
