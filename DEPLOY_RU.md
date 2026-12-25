# Деплой CarBlank Tracker на свой сервер в РФ (Timeweb / Beget / Selectel)

1. Загрузите папку `carblank-tracker` на VDS (Ubuntu 22/24, от 250 ₽/мес).
2. Скопируйте `.env.example` в `.env`, задайте свой `ADMIN_PIN`, `PUBLIC_BASE_URL=https://track.car-blank.ru` и при желании `TG_BOT_TOKEN`.
3. Запуск:
   ```bash
   npm install --omit=dev
   npm start
   ```
   *(или через `pm2 start server.js --name carblank-tracker` / Docker: `docker build -t carblank-tracker . && docker run -d -p 3040:3040 -v $(pwd)/data:/app/data --env-file .env carblank-tracker`).*
4. Поддомен `track.car-blank.ru`:
   - В DNS домена `car-blank.ru` добавьте одну `A`-запись: `track` → `<IP вашего VDS>`.
   - В Nginx / Caddy проксируйте `track.car-blank.ru` на `127.0.0.1:3040` с автоматическим Let's Encrypt HTTPS.
   - Основной сайт `car-blank.ru` при этом вообще не затрагивается.
