const DEFAULT_PORT = 5050;
const FALLBACK_FOLDER_ID = 'inbox';

// Rebuild context menus on install or start
chrome.runtime.onInstalled.addListener(() => {
  rebuildContextMenus();
});

chrome.runtime.onStartup.addListener(() => {
  rebuildContextMenus();
});

// Listen for messages from popup.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "rebuild-menu") {
    rebuildContextMenus();
    sendResponse({ success: true });
  }
});

// Dynamic menu builder
async function rebuildContextMenus() {
  // Clear existing menus
  await chrome.contextMenus.removeAll();

  // Get current extension configuration
  const config = await getConfiguration();
  const { port, token } = config;

  if (!token) {
    createFallbackMenu();
    return;
  }

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/folders`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!res.ok) {
      throw new Error(`Server responded with: ${res.status}`);
    }

    const data = await res.json();
    const folders = data.folders || [];

    if (folders.length > 0) {
      // Create parent menu item
      chrome.contextMenus.create({
        id: "add-to-planner",
        title: "Добавить в Planner",
        contexts: ["selection"]
      });

      // Create a sub-menu item for each folder
      folders.forEach(folder => {
        chrome.contextMenus.create({
          id: `folder_${folder.id}`,
          parentId: "add-to-planner",
          title: `${folder.icon || '📁'} ${folder.name}`,
          contexts: ["selection"]
        });
      });
      console.log('Dynamic context menus built successfully with folders:', folders);
      return;
    }
  } catch (err) {
    console.warn('Failed to connect to local Planner server, using fallback menu:', err.message);
  }

  createFallbackMenu();
}

function createFallbackMenu() {
  chrome.contextMenus.create({
    id: "add-to-planner-fallback",
    title: "Добавить в Planner (Входящие)",
    contexts: ["selection"]
  });
}

// Context Menu click handler
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const selectionText = info.selectionText ? info.selectionText.trim() : '';
  if (!selectionText) return;

  // Extract folder ID
  let folderId = FALLBACK_FOLDER_ID;
  if (info.menuItemId && info.menuItemId.startsWith('folder_')) {
    folderId = info.menuItemId.replace('folder_', '');
  }

  const config = await getConfiguration();
  const { port, token } = config;

  if (!token) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icon.png',
      title: 'Не настроено!',
      message: `Откройте расширение и введите API токен.`,
      priority: 1
    });
    return;
  }

  const pageUrl = tab ? tab.url : '';
  const pageTitle = tab ? tab.title : '';

  // Prepare payload
  const payload = {
    title: selectionText.length > 80 ? selectionText.substring(0, 77) + "..." : selectionText,
    description: "",
    folderId: folderId
  };

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icon.png',
      title: 'Успешно отправлено!',
      message: `Задача создана в папке: ${folderId}`,
      priority: 1
    });

  } catch (err) {
    console.error('Failed to send task:', err);
    chrome.notifications.create({
      type: 'basic',
      iconUrl: 'icon.png',
      title: 'Ошибка отправки!',
      message: `Убедитесь, что приложение Planner запущено (Порт: ${port})`,
      priority: 1
    });
  }
});

// Retrieve storage options safely
function getConfiguration() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['apiPort', 'apiToken'], (items) => {
      resolve({
        port: items.apiPort || DEFAULT_PORT,
        token: items.apiToken || ''
      });
    });
  });
}
