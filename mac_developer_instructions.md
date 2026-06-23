# Инструкция для macOS-разработчика по сборке и доработке Task & CRM Planner

Этот проект — кроссплатформенное десктопное приложение на Electron (Task & CRM Planner). В данный момент конфигурация подготовлена для сборки под Windows и macOS. 

Ниже описаны шаги для запуска, сборки `.dmg` установщика на macOS, а также задачи, которые необходимо завершить для полноценной интеграции с macOS.

---

## 🛠 1. Подготовка окружения (Prerequisites)

Перед началом работы на Mac убедитесь, что установлены следующие инструменты:
1. **Node.js** (версия 18.x или 20.x LTS) и **npm**.
2. **Git** для работы с репозиторием.
3. **Xcode Command Line Tools** (требуются для компиляции нативных модулей, если они появятся). Устанавливаются командой:
   ```bash
   xcode-select --install
   ```

---

## 🚀 2. Установка зависимостей и локальный запуск

1. Склонируйте репозиторий и перейдите в папку проекта:
   ```bash
   git clone https://github.com/saintrosexi/plannercrm.git
   cd plannercrm
   ```
2. Установите npm-пакеты:
   ```bash
   npm install
   ```
3. Запустите приложение в режиме разработки:
   ```bash
   npm start
   ```

---

## 📦 3. Сборка приложения под macOS

Для сборки используется библиотека `electron-builder`. В `package.json` уже прописаны настройки для таргетов `dmg` и `zip`.

Чтобы запустить сборку:
```bash
npm run build:mac
```

После завершения процесса в папке `dist/` появятся:
- **`dist/mac/TaskCRMPlanner.app`** — готовый бандл приложения macOS.
- **`dist/TaskCRMPlanner-1.0.0.dmg`** — установщик (образ диска) для macOS.
- **`dist/TaskCRMPlanner-1.0.0-mac.zip`** — сжатая версия приложения для автообновлений или ручной распаковки.

---

## 🔧 4. Что уже сделано для macOS
1. **Скрипты сборки**: Добавлены `"build:mac": "electron-builder --mac"` и `"build:win": "electron-builder --win"` в `package.json`.
2. **Настройки Mac в `package.json`**:
   - Настроена цель сборки: `dmg` и `zip`.
   - Указана категория приложения: `public.app-category.productivity`.
   - Настроено автоматическое сопоставление путей при установке из DMG (перетаскивание в `/Applications`).
3. **Жизненный цикл окон в `main.js`**:
   - Добавлен и доработан обработчик события `app.on('activate')`. На macOS, если пользователь кликает по иконке приложения в Dock-панели, а окно было свернуто или скрыто в трей, приложение восстанавливает, показывает и фокусирует существующее окно `mainWindow` вместо создания дубликата.
4. **Автозагрузка**:
   - Метод автозагрузки адаптирован под macOS: для Windows используется запись в системный реестр (`HKCU`), а для macOS/Linux вызывается стандартный метод Electron API `app.setLoginItemSettings` с аргументом `--hidden`.

---

## 📝 5. Задачи, которые необходимо доделать разработчику на macOS

### А. Иконка приложения для macOS (`.icns` или `.png`)
В данный момент проект использует `icon.ico` для Windows. На macOS иконка приложения должна быть в формате `.icns` (размером до 1024x1024) или в виде качественного PNG-файла.
1. Создайте или подготовьте файл иконки, например `icon.icns` или `icon.png`.
2. Поместите его в корень проекта или в папку `build/`.
3. Зарегистрируйте иконку в `package.json` в секции `build.mac`:
   ```json
   "mac": {
     "target": ["dmg", "zip"],
     "category": "public.app-category.productivity",
     "icon": "icon.icns"
   }
   ```

### Б. Иконка для системного трея (Menu Bar Icon)
В файле `main.js` создание трея использует `icon.ico` либо base64-строку в качестве фоллбека:
```javascript
const iconPath = path.join(__dirname, 'icon.ico');
```
На macOS иконки в строке меню (Tray) должны быть монохромными и поддерживать темную/светлую темы системы.
* **Решение**: Рекомендуется использовать механизм [Template Images](https://www.electronjs.org/docs/latest/api/native-image#template-image) в Electron.
* Создайте PNG-файл размером 22x22 (или 44x44 @2x для Retina) с прозрачным фоном и черным/белым силуэтом. Назовите его `trayIconTemplate.png`.
* В коде `main.js` при работе на macOS загружайте именно его:
  ```javascript
  const trayIconPath = process.platform === 'darwin' 
    ? path.join(__dirname, 'trayIconTemplate.png') 
    : path.join(__dirname, 'icon.ico');
  ```
  Имя файла, оканчивающееся на `Template`, заставит macOS автоматически инвертировать цвета иконки при переключении системной темы оформления.

### В. Подпись кода (Code Signing) и Нотариация (Notarization)
Без цифровой подписи macOS заблокирует запуск приложения у конечных пользователей с ошибкой: *"Приложение повреждено и не может быть открыто..."*.
Для решения этой проблемы на macOS-машине разработчика необходимо:
1. Иметь аккаунт разработчика Apple Developer (Paid Program).
2. Создать сертификат **Developer ID Application** через Xcode или панель Apple Developer.
3. Установить сертификат в Связку ключей (Keychain Access) на Mac.
4. Добавить конфигурацию нотариации в `package.json` или в переменные окружения для `electron-builder` (требуется Apple ID, пароль приложения App Store, Team ID):
   ```bash
   export APPLE_ID="your-apple-id@email.com"
   export APPLE_ID_PASSWORD="your-app-specific-password"
   export TEAM_ID="YOURTEAMID12"
   ```
   После чего сборка `npm run build:mac` автоматически подпишет и отправит приложение на проверку (нотариацию) в Apple.

---

Если у вас возникнут вопросы по коду приложения, обратите внимание на следующие файлы:
- [main.js](file:///main.js) — основной процесс (жизненный цикл приложения, системный трей, горячие клавиши, локальный HTTP API сервер).
- [preload.js](file:///preload.js) — мост контекста между Node.js и рендерером.
- [renderer.js](file:///renderer.js) — логика интерфейса (Vanilla JS).
- [database.js](file:///database.js) — простая JSON-база данных на диске.
