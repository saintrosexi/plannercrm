window.onerror = function (message, source, lineno, colno, error) {
  const errDiv = document.createElement('div');
  errDiv.style.position = 'fixed';
  errDiv.style.top = '10px';
  errDiv.style.left = '10px';
  errDiv.style.right = '10px';
  errDiv.style.background = 'rgba(239, 68, 68, 0.95)';
  errDiv.style.color = '#fff';
  errDiv.style.padding = '15px';
  errDiv.style.borderRadius = '8px';
  errDiv.style.zIndex = '999999';
  errDiv.style.fontFamily = 'monospace';
  errDiv.style.fontSize = '12px';
  errDiv.style.whiteSpace = 'pre-wrap';
  errDiv.style.boxShadow = '0 10px 30px rgba(0,0,0,0.5)';
  errDiv.innerHTML = `<strong>Runtime Error:</strong> ${message}<br>at ${source}:${lineno}:${colno}<br><br>${error ? error.stack : ''}`;
  document.body.appendChild(errDiv);
  return false;
};


function getDefaultDbTemplate() {
  return {
    folders: [
      { id: 'inbox', name: 'Входящие', color: '#3b82f6', icon: '📥' },
      { id: 'work', name: 'Работа', color: '#f97316', icon: '💼' },
      { id: 'personal', name: 'Личное', color: '#10b981', icon: '👤' }
    ],
    items: [],
    tags: [
      { id: 't1', name: 'Звонок', color: '#8b5cf6', subtags: ['Договорились', 'Перезвонить', 'Спам'] },
      { id: 't2', name: 'Встреча', color: '#ec4899', subtags: ['Клиент', 'Команда', 'Личная'] },
      { id: 't3', name: 'Срочно', color: '#ef4444', subtags: ['ASAP', 'Сегодня', 'До конца недели'] }
    ],
    outcomes: [
      { id: 'o1', name: 'Согласие', color: '#10b981' },
      { id: 'o2', name: 'Отказ', color: '#ef4444' },
      { id: 'o3', name: 'Думает', color: '#eab308' },
      { id: 'o4', name: 'Не дозвонился', color: '#6b7280' }
    ],
    settings: {
      keybindings: {
        newline: 'Shift+Enter',
        save: 'Ctrl+Enter',
        globalShortcut: 'Alt+Shift+T'
      },
      telegram: {
        token: '',
        chatId: '',
        username: '',
        isLinked: false,
        allowBotDbAccess: true,
        tgMorningTime: '09:00',
        tgEveningTime: '21:00',
        lastMorningNotifDate: '',
        lastEveningNotifDate: '',
        sentTgReminders: [],
        lastUpdateId: 0
      },
      system: {
        runOnStartup: false,
        hideToTray: true
      }
    }
  };
}

// State Variables
let dbData = null;
let activeView = 'editor';
let activeFolderId = '';
let tempItem = null;
let currentViewItem = null;
let selectedTags = [];
let lastFocusedInput = null;
let editingFolderId = null;

// Today dashboard filter and sort state
let activeFilters = {
  folders: [],
  tags: [],
  subtags: []
};
let activeSortOption = 'creation';
let activeSortDirection = 'desc'; // 'asc' or 'desc'

// Folder view filter and sort state
let folderActiveFilters = {
  tags: [],
  subtags: []
};
let folderActiveSortOption = 'creation';
let folderActiveSortDirection = 'desc'; // 'asc' or 'desc'

// Telegram Client Polling State
let isMessagePollingActive = false;
let messagePollOffset = 0;
let isHandshakePollingActive = false;
let handshakePollOffset = 0;
let currentHandshakeSessionId = 0;
let schedulerInterval = null;

// Predefined colors for Folders and Tags
const PRESET_COLORS = [
  '#3b82f6', // Blue
  '#f97316', // Orange
  '#10b981', // Green
  '#8b5cf6', // Purple
  '#ec4899', // Pink
  '#ef4444', // Red
  '#eab308', // Yellow
  '#6b7280'  // Gray
];

// DOM Elements cache
const el = {
  // Titlebar
  btnMinimize: document.getElementById('btn-minimize'),
  btnClose: document.getElementById('btn-close'),
  
  // Navigation
  navEditor: document.getElementById('nav-editor'),
  navBoard: document.getElementById('nav-board'),
  navProfile: document.getElementById('nav-profile'),
  navSettings: document.getElementById('nav-settings'),
  foldersList: document.getElementById('folders-list'),
  btnAddFolder: document.getElementById('btn-add-folder'),
  
  // Views
  viewEditor: document.getElementById('view-editor'),
  viewFolder: document.getElementById('view-folder'),
  viewBoard: document.getElementById('view-board'),
  viewProfile: document.getElementById('view-profile'),
  viewSettings: document.getElementById('view-settings'),
  boardContainer: document.getElementById('board-container'),

  
  // Editor
  editorTitle: document.getElementById('editor-title'),
  editorDescription: document.getElementById('editor-description'),
  badgeNewline: document.getElementById('badge-newline'),
  todayTasksList: document.getElementById('today-tasks-list'),
  
  // Folder View
  folderViewIcon: document.getElementById('folder-view-icon'),
  folderViewName: document.getElementById('folder-view-name'),
  btnDeleteFolder: document.getElementById('btn-delete-folder'),
  statTotal: document.getElementById('stat-total'),
  statToday: document.getElementById('stat-today'),
  statTomorrow: document.getElementById('stat-tomorrow'),
  folderItemsList: document.getElementById('folder-items-list'),
  
  // Telegram Profile
  tgDisconnectedSection: document.getElementById('tg-disconnected-section'),
  tgConnectedSection: document.getElementById('tg-connected-section'),
  tgTokenInput: document.getElementById('tg-token-input'),
  btnTgConnect: document.getElementById('btn-tg-connect'),
  tgAuthCodeBox: document.getElementById('tg-auth-code-box'),
  tgAuthCode: document.getElementById('tg-auth-code'),
  tgDeepLink: document.getElementById('tg-deep-link'),
  tgLinkedChatId: document.getElementById('tg-linked-chat-id'),
  tgLinkedUsername: document.getElementById('tg-linked-username'),
  tgMorningTime: document.getElementById('tg-morning-time'),
  tgEveningTime: document.getElementById('tg-evening-time'),
  chkTgDbAccess: document.getElementById('chk-tg-db-access'),
  btnTgTest: document.getElementById('btn-tg-test'),
  btnTgUnlink: document.getElementById('btn-tg-unlink'),
  
  // Settings
  tagsManagerList: document.getElementById('tags-manager-list'),
  btnAddTag: document.getElementById('btn-add-tag'),
  outcomesManagerList: document.getElementById('outcomes-manager-list'),
  btnAddOutcome: document.getElementById('btn-add-outcome'),
  bindNewline: document.getElementById('bind-newline'),
  bindSave: document.getElementById('bind-save'),
  bindGlobal: document.getElementById('bind-global'),
  btnSaveNewline: document.getElementById('btn-save-newline'),
  btnSaveSave: document.getElementById('btn-save-save'),
  btnSaveGlobalShortcut: document.getElementById('btn-save-global-shortcut'),
  chkAutostart: document.getElementById('chk-autostart'),
  chkHideToTray: document.getElementById('chk-hide-to-tray'),
  dbPathText: document.getElementById('db-path-text'),
  btnExportDb: document.getElementById('btn-export-db'),
  btnImportDb: document.getElementById('btn-import-db'),
  chkApiEnabled: document.getElementById('chk-api-enabled'),
  inputApiPort: document.getElementById('input-api-port'),
  inputApiToken: document.getElementById('input-api-token'),
  btnCopyApiToken: document.getElementById('btn-copy-api-token'),
  apiStatusText: document.getElementById('api-status-text'),
  btnDownloadExtension: document.getElementById('btn-download-extension'),

  
  // Detail Modal
  modalDetail: document.getElementById('modal-detail'),
  modalClose: document.getElementById('modal-close'),
  modalTitleInput: document.getElementById('modal-title-input'),
  modalDescInput: document.getElementById('modal-desc-input'),
  modalFolderChips: document.getElementById('modal-folder-chips'),
  modalDatetimeInput: document.getElementById('modal-datetime-input'),
  modalTagsContainer: document.getElementById('modal-tags-container'),
  modalTypeHint: document.getElementById('modal-type-hint'),
  modalCancelBtn: document.getElementById('modal-cancel-btn'),
  modalSaveBtn: document.getElementById('modal-save-btn'),
  btnDateClear: document.getElementById('btn-date-clear'),
  
  // Folder Modal
  modalFolder: document.getElementById('modal-folder'),
  modalFolderClose: document.getElementById('modal-folder-close'),
  folderNameInput: document.getElementById('folder-name-input'),
  folderColorPalette: document.getElementById('folder-color-palette'),
  folderIconInput: document.getElementById('folder-icon-input'),
  btnEmojiPicker: document.getElementById('btn-emoji-picker'),
  emojiPickerPopup: document.getElementById('emoji-picker-popup'),
  customEmojiInput: document.getElementById('custom-emoji-input'),
  modalFolderCancel: document.getElementById('modal-folder-cancel'),
  modalFolderSave: document.getElementById('modal-folder-save'),
  
  // Tag Modal
  modalTagCreate: document.getElementById('modal-tag-create'),
  modalTagClose: document.getElementById('modal-tag-close'),
  tagModalTitle: document.getElementById('tag-modal-title'),
  tagEditId: document.getElementById('tag-edit-id'),
  tagNameInput: document.getElementById('tag-name-input'),
  tagColorPalette: document.getElementById('tag-color-palette'),
  modalTagCancel: document.getElementById('modal-tag-cancel'),
  modalTagSave: document.getElementById('modal-tag-save'),
  
  // Outcome Modal
  modalOutcome: document.getElementById('modal-outcome'),
  modalOutcomeClose: document.getElementById('modal-outcome-close'),
  outcomeModalTitle: document.getElementById('outcome-modal-title'),
  outcomeEditId: document.getElementById('outcome-edit-id'),
  outcomeNameInput: document.getElementById('outcome-name-input'),
  outcomeColorPalette: document.getElementById('outcome-color-palette'),
  modalOutcomeCancel: document.getElementById('modal-outcome-cancel'),
  modalOutcomeSave: document.getElementById('modal-outcome-save'),
  
  // Quick Outcome Modal
  modalQuickOutcome: document.getElementById('modal-quick-outcome'),
  modalQuickOutcomeClose: document.getElementById('modal-quick-outcome-close'),
  quickOutcomeItemId: document.getElementById('quick-outcome-item-id'),
  quickOutcomeList: document.getElementById('quick-outcome-list'),
  btnQuickOutcomeClear: document.getElementById('btn-quick-outcome-clear'),
  
  // Quick Folder Modal (for quick save)
  modalQuickFolder: document.getElementById('modal-quick-folder'),
  modalQuickFolderClose: document.getElementById('modal-quick-folder-close'),
  quickFolderList: document.getElementById('quick-folder-list'),

  // Custom Confirmation Modal
  modalConfirm: document.getElementById('modal-confirm'),
  modalConfirmClose: document.getElementById('modal-confirm-close'),
  confirmModalTitle: document.getElementById('confirm-modal-title'),
  confirmModalMessage: document.getElementById('confirm-modal-message'),
  btnConfirmCancel: document.getElementById('modal-confirm-cancel'),
  btnConfirmOk: document.getElementById('modal-confirm-ok'),

  // Custom Context Menu
  customContextMenu: document.getElementById('custom-context-menu'),
  contextMenuList: document.getElementById('context-menu-list'),

  // Toast
  copyToast: document.getElementById('copy-toast'),

  // Duplicate Choice Modal
  modalDuplicateChoice: document.getElementById('modal-duplicate-choice'),
  modalDuplicateClose: document.getElementById('modal-duplicate-close'),
  duplicateItemPreview: document.getElementById('duplicate-item-preview'),
  btnDuplicateCancel: document.getElementById('btn-duplicate-cancel'),
  btnDuplicateMove: document.getElementById('btn-duplicate-move'),
  btnDuplicateCreate: document.getElementById('btn-duplicate-create'),
};

// --- Initial Startup ---

async function initAppSequence() {
  await loadData();
  setupEventListeners();
  initContextMenu();
  switchView('editor');
  
  const path = await window.api.database.getPath();
  el.dbPathText.textContent = path;
}

document.addEventListener('DOMContentLoaded', async () => {
  if (window.api.events.onDbUpdatedExternally) {
    window.api.events.onDbUpdatedExternally((newData) => {
      updateUIFromExternalDB(newData);
      showToast('База данных обновлена из браузера / устройства');
    });
  }

  await initAppSequence();
});

function updateUIFromExternalDB(newData) {
  dbData = newData;
  renderSidebar();
  renderTodayTasks();
  if (activeView === 'editor') {
    renderTodayTasks();
  } else if (activeView === 'folder') {
    renderFolderView(activeFolderId);
  } else if (activeView === 'board') {
    renderBoardView();
  } else if (activeView === 'profile') {
    updateTelegramUI();
  } else if (activeView === 'settings') {
    renderSettingsView();
  }
}

// Load Database Data
async function loadData() {
  dbData = await window.api.database.get();
  
  // Self-healing: restore defaults if folders are empty/missing (e.g. after database reset or sync error)
  let healed = false;
  if (!dbData.folders || dbData.folders.length === 0) {
    dbData.folders = [
      { id: 'inbox', name: 'Входящие', color: '#3b82f6', icon: '📥' },
      { id: 'work', name: 'Работа', color: '#f97316', icon: '💼' },
      { id: 'personal', name: 'Личное', color: '#10b981', icon: '👤' }
    ];
    healed = true;
  }
  if (!dbData.tags || dbData.tags.length === 0) {
    dbData.tags = [
      { id: 't1', name: 'Звонок', color: '#8b5cf6', subtags: ['Договорились', 'Перезвонить', 'Спам'] },
      { id: 't2', name: 'Встреча', color: '#ec4899', subtags: ['Клиент', 'Команда', 'Личная'] },
      { id: 't3', name: 'Срочно', color: '#ef4444', subtags: ['ASAP', 'Сегодня', 'До конца недели'] }
    ];
    healed = true;
  }
  if (!dbData.outcomes || dbData.outcomes.length === 0) {
    dbData.outcomes = [
      { id: 'o1', name: 'Согласие', color: '#10b981' },
      { id: 'o2', name: 'Отказ', color: '#ef4444' },
      { id: 'o3', name: 'Думает', color: '#eab308' },
      { id: 'o4', name: 'Не дозвонился', color: '#6b7280' }
    ];
    healed = true;
  }
  if (!dbData.boardColumns || dbData.boardColumns.length === 0) {
    dbData.boardColumns = [
      { id: 'col1', name: 'Нужно сделать', color: '#8b5cf6' },
      { id: 'col2', name: 'В работе', color: '#f97316' },
      { id: 'col3', name: 'На проверке', color: '#3b82f6' },
      { id: 'col4', name: 'Готово', color: '#10b981' }
    ];
    healed = true;
  }
  
  if (dbData.items && dbData.items.length > 0) {
    dbData.items.forEach(item => {
      if (!item.subtags) {
        item.subtags = [];
        healed = true;
      }
      if (item.type === 'task' && !item.columnId) {
        item.columnId = dbData.boardColumns?.[0]?.id || 'col1';
        healed = true;
      }
    });
  }
  
  if (healed) {
    await saveData();
  }

  renderSidebar();
  renderTodayTasks();
  
  // Setup settings fields from loaded database
  el.bindNewline.value = dbData.settings.keybindings.newline || 'Shift+Enter';
  el.bindSave.value = dbData.settings.keybindings.save || 'Ctrl+Enter';
  el.badgeNewline.textContent = dbData.settings.keybindings.newline || 'Shift+Enter';
  el.bindGlobal.value = dbData.settings.keybindings.globalShortcut || 'Alt+Shift+T';
  el.chkAutostart.checked = dbData.settings.system.runOnStartup || false;
  el.chkHideToTray.checked = dbData.settings.system.hideToTray !== false;

  // Setup API settings
  const sys = dbData.settings.system || {};
  el.chkApiEnabled.checked = sys.apiEnabled !== false;
  el.inputApiPort.value = sys.apiPort || 5050;
  el.inputApiToken.value = sys.apiToken || '';
  updateApiStatusUI();
  

  // Initialize scheduler and message polling if Telegram is linked
  const tg = dbData.settings.telegram;
  if (tg.isLinked && tg.token && tg.chatId) {
    startMessagePolling();
    startSchedulerTimer();
  } else {
    stopTelegramBackgroundServices();
  }
  
  // Update telegram interface status
  updateTelegramUI();
}

// Save Database Data
async function saveData() {
  await window.api.database.save(dbData);
  renderSidebar();
  renderTodayTasks();
  if (activeView === 'folder' && activeFolderId) {
    renderFolderView(activeFolderId);
  } else if (activeView === 'board') {
    renderBoardView();
  }
}

// --- Date Helpers ---
function getLocalDateString(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function isToday(dateString) {
  if (!dateString) return false;
  const todayStr = getLocalDateString(new Date());
  const itemStr = getLocalDateString(dateString);
  return todayStr === itemStr;
}

function isTomorrow(dateString) {
  if (!dateString) return false;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = getLocalDateString(tomorrow);
  const itemStr = getLocalDateString(dateString);
  return tomorrowStr === itemStr;
}

function isOverdue(dateString, completed) {
  if (!dateString || completed) return false;
  const now = new Date();
  const date = new Date(dateString);
  return date < now;
}

function formatDisplayDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  
  const timePart = date.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
  if (isToday(dateString)) {
    return `Сегодня в ${timePart}`;
  } else if (isTomorrow(dateString)) {
    return `Завтра в ${timePart}`;
  }
  
  return date.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function formatGroupDate(dateString) {
  const date = new Date(dateString);
  const formatted = date.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function groupFolderItems(items) {
  const todayStr = getLocalDateString(new Date());

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = getLocalDateString(yesterday);

  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = getLocalDateString(tomorrow);

  const groups = {};

  items.forEach(item => {
    let relDate = null;
    let groupKey = '';
    let groupTitle = '';
    let sortOrder = 99999;

    if (item.type === 'task') {
      if (item.dateTime) {
        relDate = new Date(item.dateTime);
        const itemDateStr = getLocalDateString(relDate);
        
        if (itemDateStr === todayStr) {
          groupKey = 'today';
          groupTitle = 'Сегодня';
          sortOrder = 1;
        } else if (itemDateStr === tomorrowStr) {
          groupKey = 'tomorrow';
          groupTitle = 'Завтра';
          sortOrder = 2;
        } else if (relDate > new Date()) {
          groupKey = itemDateStr;
          groupTitle = formatGroupDate(item.dateTime);
          sortOrder = 3;
        } else {
          if (!item.completed) {
            groupKey = 'overdue';
            groupTitle = 'Просрочено';
            sortOrder = 0;
          } else {
            if (itemDateStr === yesterdayStr) {
              groupKey = 'yesterday';
              groupTitle = 'Вчера';
              sortOrder = 5;
            } else {
              groupKey = itemDateStr;
              groupTitle = formatGroupDate(item.dateTime);
              sortOrder = 6;
            }
          }
        }
      } else {
        groupKey = 'no-date';
        groupTitle = 'Без даты';
        sortOrder = 4;
      }
    } else if (item.type === 'record') {
      relDate = new Date(item.createdAt || Date.now());
      const itemDateStr = getLocalDateString(relDate);
      
      if (itemDateStr === todayStr) {
        groupKey = 'today';
        groupTitle = 'Сегодня';
        sortOrder = 1;
      } else if (itemDateStr === yesterdayStr) {
        groupKey = 'yesterday';
        groupTitle = 'Вчера';
        sortOrder = 5;
      } else if (itemDateStr === tomorrowStr) {
        groupKey = 'tomorrow';
        groupTitle = 'Завтра';
        sortOrder = 2;
      } else if (relDate > new Date()) {
        groupKey = itemDateStr;
        groupTitle = formatGroupDate(relDate);
        sortOrder = 3;
      } else {
        groupKey = itemDateStr;
        groupTitle = formatGroupDate(relDate);
        sortOrder = 6;
      }
    }

    if (!groups[groupKey]) {
      groups[groupKey] = {
        key: groupKey,
        title: groupTitle,
        sortOrder: sortOrder,
        items: []
      };
    }
    groups[groupKey].items.push(item);
  });

  const groupList = Object.values(groups);

  groupList.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) {
      return a.sortOrder - b.sortOrder;
    }
    if (a.sortOrder === 3) {
      return new Date(a.key) - new Date(b.key);
    }
    if (a.sortOrder === 6) {
      return new Date(b.key) - new Date(a.key);
    }
    return 0;
  });

  groupList.forEach(g => {
    g.items.sort((a, b) => {
      const scoreA = a.type === 'task' ? (a.completed ? 1 : 0) : 2;
      const scoreB = b.type === 'task' ? (b.completed ? 1 : 0) : 2;
      
      if (scoreA !== scoreB) {
        return scoreA - scoreB;
      }
      
      if (a.type === 'task') {
        const timeA = a.dateTime ? new Date(a.dateTime).getTime() : 0;
        const timeB = b.dateTime ? new Date(b.dateTime).getTime() : 0;
        return timeA - timeB;
      } else {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      }
    });
  });

  return groupList;
}

// --- View Router ---
function switchView(viewName, folderId = '') {
  activeView = viewName;
  activeFolderId = folderId;

  // Reset search inputs, search UI states, active filters, and sort settings
  const todaySearchInput = document.getElementById('today-search-input');
  if (todaySearchInput) {
    todaySearchInput.value = '';
    const todaySearchContainer = document.getElementById('today-search-container');
    if (todaySearchContainer) todaySearchContainer.classList.remove('active');
    const todaySearchClear = document.getElementById('today-search-clear');
    if (todaySearchClear) todaySearchClear.style.display = 'none';
  }
  const folderSearchInput = document.getElementById('folder-search-input');
  if (folderSearchInput) {
    folderSearchInput.value = '';
    const folderSearchContainer = document.getElementById('folder-search-container');
    if (folderSearchContainer) folderSearchContainer.classList.remove('active');
    const folderSearchClear = document.getElementById('folder-search-clear');
    if (folderSearchClear) folderSearchClear.style.display = 'none';
  }
  
  activeFilters = { folders: [], tags: [], subtags: [] };
  folderActiveFilters = { tags: [], subtags: [] };
  activeSortOption = 'creation';
  activeSortDirection = 'desc';
  folderActiveSortOption = 'creation';
  folderActiveSortDirection = 'desc';
  
  // Hide dropdowns on switch
  const todaySortDropdown = document.getElementById('sort-dropdown');
  if (todaySortDropdown) todaySortDropdown.style.display = 'none';
  const todayFilterDropdown = document.getElementById('today-filter-dropdown');
  if (todayFilterDropdown) todayFilterDropdown.style.display = 'none';
  const folderSortDropdown = document.getElementById('folder-sort-dropdown');
  if (folderSortDropdown) folderSortDropdown.style.display = 'none';
  const folderFilterDropdown = document.getElementById('folder-filter-dropdown');
  if (folderFilterDropdown) folderFilterDropdown.style.display = 'none';
  
  const todaySortToggle = document.getElementById('btn-today-sort');
  if (todaySortToggle && todaySortToggle.parentElement) todaySortToggle.parentElement.classList.remove('active');
  const folderSortToggle = document.getElementById('btn-folder-sort');
  if (folderSortToggle && folderSortToggle.parentElement) folderSortToggle.parentElement.classList.remove('active');
  const todayFilterToggle = document.getElementById('btn-today-filter-toggle');
  if (todayFilterToggle && todayFilterToggle.parentElement) todayFilterToggle.parentElement.classList.remove('active');
  const folderFilterToggle = document.getElementById('btn-folder-filter-toggle');
  if (folderFilterToggle && folderFilterToggle.parentElement) folderFilterToggle.parentElement.classList.remove('active');
  
  // 1. Desktop Nav & View Toggle
  document.querySelectorAll('.nav-item').forEach(btn => btn.classList.remove('active'));
  el.viewEditor.classList.remove('active');
  el.viewFolder.classList.remove('active');
  el.viewBoard.classList.remove('active');
  el.viewProfile.classList.remove('active');
  el.viewSettings.classList.remove('active');
  
  if (viewName === 'editor' || viewName === 'home') {
    el.navEditor.classList.add('active');
    el.viewEditor.classList.add('active');
    el.editorTitle.focus();
    renderTodayTasks();
    // Scroll tasks list to top
    const tasksContainer = document.querySelector('.today-tasks-container');
    if (tasksContainer) tasksContainer.scrollTop = 0;
  } else if (viewName === 'board') {
    el.navBoard.classList.add('active');
    el.viewBoard.classList.add('active');
    renderBoardView();
  } else if (viewName === 'profile') {
    el.navProfile.classList.add('active');
    el.viewProfile.classList.add('active');
    updateTelegramUI();
  } else if (viewName === 'settings') {
    el.navSettings.classList.add('active');
    el.viewSettings.classList.add('active');
    renderSettingsView();
  } else if (viewName === 'folder' && folderId) {
    if (folderId !== 'today' && folderId !== 'all' && folderId !== 'completed') {
      const fBtn = document.querySelector(`.nav-folder-btn[data-id="${folderId}"]`);
      if (fBtn) fBtn.classList.add('active');
      el.viewFolder.classList.add('active');
      renderFolderView(folderId);
    } else {
      // If it's a smart list on desktop, map to editor
      el.navEditor.classList.add('active');
      el.viewEditor.classList.add('active');
      renderTodayTasks();
    }
  }

}

// --- Sidebar Render ---
function renderSidebar() {
  el.foldersList.innerHTML = '';
  
  if (dbData.folders.length === 0) {
    el.foldersList.innerHTML = '<div style="color: var(--text-dark); padding: 12px; font-size: 0.85rem; font-style: italic; text-align: center;">Нет папок. Нажмите + выше.</div>';
    return;
  }
  
  dbData.folders.forEach(folder => {
    const btn = document.createElement('button');
    btn.className = 'nav-item nav-folder-btn';
    btn.setAttribute('data-id', folder.id);
    
    // Add colored indicator line
    const indicator = document.createElement('span');
    indicator.className = 'folder-dot-indicator';
    indicator.style.backgroundColor = folder.color;
    indicator.style.width = '8px';
    indicator.style.height = '8px';
    indicator.style.borderRadius = '50%';
    indicator.style.display = 'inline-block';
    
    const icon = document.createElement('span');
    icon.className = 'nav-icon';
    icon.textContent = folder.icon || '📁';
    
    const label = document.createElement('span');
    label.className = 'nav-label';
    label.textContent = folder.name;
    label.style.flexGrow = '1';
    
    btn.appendChild(icon);
    btn.appendChild(label);
    btn.appendChild(indicator);
    
    btn.addEventListener('click', () => {
      switchView('folder', folder.id);
    });
    
    el.foldersList.appendChild(btn);
  });
}

function setupTodaySearchAndFilters() {
  const searchContainer = document.getElementById('today-search-container');
  const searchInput = document.getElementById('today-search-input');
  const searchClear = document.getElementById('today-search-clear');
  const searchToggle = document.getElementById('btn-today-search');
  const sortToggle = document.getElementById('btn-today-sort');
  const sortDropdown = document.getElementById('sort-dropdown');
  const filterToggle = document.getElementById('btn-today-filter-toggle');
  const filterDropdown = document.getElementById('today-filter-dropdown');

  if (!searchContainer || !searchInput || !searchToggle || !sortToggle || !sortDropdown || !filterToggle || !filterDropdown) return;

  // Toggle search input
  searchToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isActive = searchContainer.classList.toggle('active');
    if (isActive) {
      searchInput.focus();
    } else {
      searchInput.value = '';
      if (searchClear) searchClear.style.display = 'none';
      renderTodayTasks();
    }
  });

  searchInput.addEventListener('blur', () => {
    setTimeout(() => {
      if (!searchInput.value.trim() && document.activeElement !== searchInput) {
        searchContainer.classList.remove('active');
      }
    }, 150);
  });

  if (searchClear) {
    searchClear.addEventListener('click', (e) => {
      e.stopPropagation();
      searchInput.value = '';
      searchClear.style.display = 'none';
      renderTodayTasks();
      searchInput.focus();
    });
  }

  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim();
    if (searchClear) {
      searchClear.style.display = q ? 'flex' : 'none';
    }
    renderTodayTasks();
  });

  // Toggle sort dropdown
  sortToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isShown = sortDropdown.style.display === 'block';
    
    // Close filter dropdown
    filterDropdown.style.display = 'none';
    filterToggle.parentElement.classList.remove('active');

    sortDropdown.style.display = isShown ? 'none' : 'block';
    sortToggle.parentElement.classList.toggle('active', !isShown);
    if (!isShown) {
      renderTodaySortDropdown();
    }
  });

  // Toggle filter dropdown
  filterToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isShown = filterDropdown.style.display === 'block';

    // Close sort dropdown
    sortDropdown.style.display = 'none';
    sortToggle.parentElement.classList.remove('active');

    filterDropdown.style.display = isShown ? 'none' : 'block';
    filterToggle.parentElement.classList.toggle('active', !isShown);
    if (!isShown) {
      renderTodayFilterDropdown();
    }
  });

  // Close dropdowns when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#today-sort-container')) {
      sortDropdown.style.display = 'none';
      sortToggle.parentElement.classList.remove('active');
    }
    if (!e.target.closest('#today-filter-container')) {
      filterDropdown.style.display = 'none';
      filterToggle.parentElement.classList.remove('active');
    }
  });
}

function renderTodaySortDropdown() {
  const dropdown = document.getElementById('sort-dropdown');
  if (!dropdown) return;
  dropdown.innerHTML = '';

  const options = [
    { key: 'creation', label: 'По времени создания' },
    { key: 'folder', label: 'По папкам' },
    { key: 'tags', label: 'По тегам/подтегам' }
  ];

  options.forEach(opt => {
    const isActive = activeSortOption === opt.key;
    const btn = document.createElement('button');
    btn.className = 'sort-option' + (isActive ? ' active' : '');
    
    let arrow = '';
    if (isActive) {
      arrow = activeSortDirection === 'desc' ? ' ↓' : ' ↑';
    }
    btn.innerHTML = `${isActive ? '✓ ' : ''}${opt.label}${arrow}`;
    
    btn.addEventListener('click', () => {
      if (isActive) {
        // Toggle direction
        activeSortDirection = activeSortDirection === 'desc' ? 'asc' : 'desc';
      } else {
        activeSortOption = opt.key;
        // Set default direction
        activeSortDirection = opt.key === 'creation' ? 'desc' : 'asc';
      }
      renderTodaySortDropdown();
      renderTodayTasks();
      
      // Close dropdown
      dropdown.style.display = 'none';
      document.getElementById('btn-today-sort').parentElement.classList.remove('active');
    });
    
    dropdown.appendChild(btn);
  });
}

function renderTodayFilterDropdown() {
  const dropdown = document.getElementById('today-filter-dropdown');
  if (!dropdown) return;
  dropdown.innerHTML = '';

  // Calculate todayItems to compute correct count of matches for Today view
  const todayItems = dbData.items.filter(item => {
    if (item.type === 'task') {
      return isToday(item.dateTime);
    } else if (item.type === 'record') {
      return isToday(item.createdAt);
    }
    return false;
  });

  // 1. Folders Group
  const foldersGroup = document.createElement('div');
  foldersGroup.className = 'filter-dropdown-group';
  foldersGroup.innerHTML = '<div class="filter-dropdown-group-title">Папки</div>';

  dbData.folders.forEach(folder => {
    const isActive = activeFilters.folders.includes(folder.id);
    const count = todayItems.filter(item => item.folderId === folder.id).length;
    const item = document.createElement('button');
    item.className = 'filter-dropdown-item' + (isActive ? ' active' : '');
    item.innerHTML = `
      <div class="filter-dropdown-item-meta">
        <span>${folder.icon || '📁'}</span>
        <span>${folder.name} (${count})</span>
      </div>
      <span class="filter-dropdown-checkmark">✓</span>
    `;
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isActive) {
        activeFilters.folders = activeFilters.folders.filter(id => id !== folder.id);
      } else {
        activeFilters.folders.push(folder.id);
      }
      renderTodayFilterDropdown();
      renderTodayTasks();
    });
    foldersGroup.appendChild(item);
  });
  dropdown.appendChild(foldersGroup);

  // 2. Tags Group
  const tagsGroup = document.createElement('div');
  tagsGroup.className = 'filter-dropdown-group';
  tagsGroup.innerHTML = '<div class="filter-dropdown-group-title">Теги</div>';

  const sortedTags = [...dbData.tags].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  sortedTags.forEach(tag => {
    const isActive = activeFilters.tags.includes(tag.id);
    const count = todayItems.filter(item => item.tags && item.tags.includes(tag.id)).length;
    const item = document.createElement('button');
    item.className = 'filter-dropdown-item' + (isActive ? ' active' : '');
    item.innerHTML = `
      <div class="filter-dropdown-item-meta">
        <span class="tag-color-indicator" style="background-color: ${tag.color}; width: 8px; height: 8px; border-radius: 50%; display: inline-block;"></span>
        <span>${tag.name} (${count})</span>
      </div>
      <span class="filter-dropdown-checkmark">✓</span>
    `;
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isActive) {
        activeFilters.tags = activeFilters.tags.filter(id => id !== tag.id);
      } else {
        activeFilters.tags.push(tag.id);
      }
      renderTodayFilterDropdown();
      renderTodayTasks();
    });
    tagsGroup.appendChild(item);
  });
  dropdown.appendChild(tagsGroup);

  // 3. Subtags Group
  const subtagsGroup = document.createElement('div');
  subtagsGroup.className = 'filter-dropdown-group';
  subtagsGroup.innerHTML = '<div class="filter-dropdown-group-title">Подтеги</div>';

  const allSubtagsSet = new Set();
  dbData.tags.forEach(tag => {
    if (tag.subtags) {
      tag.subtags.forEach(sub => allSubtagsSet.add(sub));
    }
  });
  const sortedSubtags = Array.from(allSubtagsSet).sort((a, b) => a.localeCompare(b, 'ru'));

  if (sortedSubtags.length === 0) {
    subtagsGroup.innerHTML += '<div style="color: var(--text-dark); font-size: 0.75rem; font-style: italic; padding: 4px 8px;">Нет подтегов</div>';
  } else {
    sortedSubtags.forEach(sub => {
      const isActive = activeFilters.subtags.includes(sub);
      const count = todayItems.filter(item => item.subtags && item.subtags.includes(sub)).length;
      const item = document.createElement('button');
      item.className = 'filter-dropdown-item' + (isActive ? ' active' : '');
      item.innerHTML = `
        <div class="filter-dropdown-item-meta">
          <span>#</span>
          <span>${sub} (${count})</span>
        </div>
        <span class="filter-dropdown-checkmark">✓</span>
      `;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isActive) {
          activeFilters.subtags = activeFilters.subtags.filter(s => s !== sub);
        } else {
          activeFilters.subtags.push(sub);
        }
        renderTodayFilterDropdown();
        renderTodayTasks();
      });
      subtagsGroup.appendChild(item);
    });
  }
  dropdown.appendChild(subtagsGroup);
}

function setupFolderSearchAndFilters() {
  const searchContainer = document.getElementById('folder-search-container');
  const searchInput = document.getElementById('folder-search-input');
  const searchClear = document.getElementById('folder-search-clear');
  const searchToggle = document.getElementById('btn-folder-search');
  const sortToggle = document.getElementById('btn-folder-sort');
  const sortDropdown = document.getElementById('folder-sort-dropdown');
  const filterToggle = document.getElementById('btn-folder-filter-toggle');
  const filterDropdown = document.getElementById('folder-filter-dropdown');

  if (!searchContainer || !searchInput || !searchToggle || !sortToggle || !sortDropdown || !filterToggle || !filterDropdown) return;

  // Toggle search input
  searchToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isActive = searchContainer.classList.toggle('active');
    if (isActive) {
      searchInput.focus();
    } else {
      searchInput.value = '';
      if (searchClear) searchClear.style.display = 'none';
      renderFolderView(activeFolderId);
    }
  });

  searchInput.addEventListener('blur', () => {
    setTimeout(() => {
      if (!searchInput.value.trim() && document.activeElement !== searchInput) {
        searchContainer.classList.remove('active');
      }
    }, 150);
  });

  if (searchClear) {
    searchClear.addEventListener('click', (e) => {
      e.stopPropagation();
      searchInput.value = '';
      searchClear.style.display = 'none';
      renderFolderView(activeFolderId);
      searchInput.focus();
    });
  }

  searchInput.addEventListener('input', () => {
    const q = searchInput.value.trim();
    if (searchClear) {
      searchClear.style.display = q ? 'flex' : 'none';
    }
    renderFolderView(activeFolderId);
  });

  // Toggle sort dropdown
  sortToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isShown = sortDropdown.style.display === 'block';
    
    // Close filter dropdown
    filterDropdown.style.display = 'none';
    filterToggle.parentElement.classList.remove('active');
    
    sortDropdown.style.display = isShown ? 'none' : 'block';
    sortToggle.parentElement.classList.toggle('active', !isShown);
    if (!isShown) {
      renderFolderSortDropdown();
    }
  });

  // Toggle filter dropdown
  filterToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isShown = filterDropdown.style.display === 'block';

    // Close sort dropdown
    sortDropdown.style.display = 'none';
    sortToggle.parentElement.classList.remove('active');
    
    filterDropdown.style.display = isShown ? 'none' : 'block';
    filterToggle.parentElement.classList.toggle('active', !isShown);
    if (!isShown) {
      renderFolderFilterDropdown();
    }
  });

  // Close dropdowns when clicking outside
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#folder-sort-container')) {
      sortDropdown.style.display = 'none';
      sortToggle.parentElement.classList.remove('active');
    }
    if (!e.target.closest('#folder-filter-container')) {
      filterDropdown.style.display = 'none';
      filterToggle.parentElement.classList.remove('active');
    }
  });
}

function renderFolderSortDropdown() {
  const dropdown = document.getElementById('folder-sort-dropdown');
  if (!dropdown) return;
  dropdown.innerHTML = '';

  const options = [
    { key: 'creation', label: 'По времени создания' },
    { key: 'tags', label: 'По тегам/подтегам' }
  ];

  options.forEach(opt => {
    const isActive = folderActiveSortOption === opt.key;
    const btn = document.createElement('button');
    btn.className = 'sort-option' + (isActive ? ' active' : '');
    
    let arrow = '';
    if (isActive) {
      arrow = folderActiveSortDirection === 'desc' ? ' ↓' : ' ↑';
    }
    btn.innerHTML = `${isActive ? '✓ ' : ''}${opt.label}${arrow}`;
    
    btn.addEventListener('click', () => {
      if (isActive) {
        folderActiveSortDirection = folderActiveSortDirection === 'desc' ? 'asc' : 'desc';
      } else {
        folderActiveSortOption = opt.key;
        folderActiveSortDirection = opt.key === 'creation' ? 'desc' : 'asc';
      }
      renderFolderSortDropdown();
      renderFolderView(activeFolderId);
      
      dropdown.style.display = 'none';
      document.getElementById('btn-folder-sort').parentElement.classList.remove('active');
    });
    
    dropdown.appendChild(btn);
  });
}

function renderFolderFilterDropdown() {
  const dropdown = document.getElementById('folder-filter-dropdown');
  if (!dropdown) return;
  dropdown.innerHTML = '';

  const folderItems = dbData.items.filter(item => {
    if (item.folderId !== activeFolderId) return false;
    if (item.type === 'task') {
      return isToday(item.dateTime);
    } else if (item.type === 'record') {
      return isToday(item.createdAt);
    }
    return false;
  });

  // 1. Tags Group
  const tagsGroup = document.createElement('div');
  tagsGroup.className = 'filter-dropdown-group';
  tagsGroup.innerHTML = '<div class="filter-dropdown-group-title">Теги</div>';

  const sortedTags = [...dbData.tags].sort((a, b) => a.name.localeCompare(b.name, 'ru'));
  sortedTags.forEach(tag => {
    const isActive = folderActiveFilters.tags.includes(tag.id);
    const count = folderItems.filter(item => item.tags && item.tags.includes(tag.id)).length;
    const item = document.createElement('button');
    item.className = 'filter-dropdown-item' + (isActive ? ' active' : '');
    item.innerHTML = `
      <div class="filter-dropdown-item-meta">
        <span class="tag-color-indicator" style="background-color: ${tag.color}; width: 8px; height: 8px; border-radius: 50%; display: inline-block;"></span>
        <span>${tag.name} (${count})</span>
      </div>
      <span class="filter-dropdown-checkmark">✓</span>
    `;
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isActive) {
        folderActiveFilters.tags = folderActiveFilters.tags.filter(id => id !== tag.id);
      } else {
        folderActiveFilters.tags.push(tag.id);
      }
      renderFolderFilterDropdown();
      renderFolderView(activeFolderId);
    });
    tagsGroup.appendChild(item);
  });
  dropdown.appendChild(tagsGroup);

  // 2. Subtags Group
  const subtagsGroup = document.createElement('div');
  subtagsGroup.className = 'filter-dropdown-group';
  subtagsGroup.innerHTML = '<div class="filter-dropdown-group-title">Подтеги</div>';

  const allSubtagsSet = new Set();
  dbData.tags.forEach(tag => {
    if (tag.subtags) {
      tag.subtags.forEach(sub => allSubtagsSet.add(sub));
    }
  });
  const sortedSubtags = Array.from(allSubtagsSet).sort((a, b) => a.localeCompare(b, 'ru'));

  if (sortedSubtags.length === 0) {
    subtagsGroup.innerHTML += '<div style="color: var(--text-dark); font-size: 0.75rem; font-style: italic; padding: 4px 8px;">Нет подтегов</div>';
  } else {
    sortedSubtags.forEach(sub => {
      const isActive = folderActiveFilters.subtags.includes(sub);
      const count = folderItems.filter(item => item.subtags && item.subtags.includes(sub)).length;
      const item = document.createElement('button');
      item.className = 'filter-dropdown-item' + (isActive ? ' active' : '');
      item.innerHTML = `
        <div class="filter-dropdown-item-meta">
          <span>#</span>
          <span>${sub} (${count})</span>
        </div>
        <span class="filter-dropdown-checkmark">✓</span>
      `;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        if (isActive) {
          folderActiveFilters.subtags = folderActiveFilters.subtags.filter(s => s !== sub);
        } else {
          folderActiveFilters.subtags.push(sub);
        }
        renderFolderFilterDropdown();
        renderFolderView(activeFolderId);
      });
      subtagsGroup.appendChild(item);
    });
  }
  dropdown.appendChild(subtagsGroup);
}

function formatRussianTodayHeader() {
  const days = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const now = new Date();
  const dayName = days[now.getDay()];
  const dateNum = now.getDate();
  const monthName = months[now.getMonth()];
  return `${dayName}, ${dateNum} ${monthName}`;
}

// --- Copy & Toast Utility ---
let toastTimeout = null;
function showToast(message, isError = false) {
  if (toastTimeout) {
    clearTimeout(toastTimeout);
  }
  el.copyToast.textContent = message;
  if (isError) {
    el.copyToast.classList.add('error');
  } else {
    el.copyToast.classList.remove('error');
  }
  el.copyToast.classList.add('active');
  toastTimeout = setTimeout(() => {
    el.copyToast.classList.remove('active');
  }, 3000);
}

function showConfirm(message, title = 'Подтверждение') {
  return new Promise((resolve) => {
    const modal = el.modalConfirm;
    const titleEl = el.confirmModalTitle;
    const msgEl = el.confirmModalMessage;
    const btnCancel = el.btnConfirmCancel;
    const btnOk = el.btnConfirmOk;
    const btnClose = el.modalConfirmClose;
    
    titleEl.textContent = title;
    msgEl.textContent = message;
    
    modal.classList.add('active');
    
    // Auto-focus Cancel button for safety
    btnCancel.focus();
    
    const cleanup = (value) => {
      modal.classList.remove('active');
      btnOk.removeEventListener('click', onOk);
      btnCancel.removeEventListener('click', onCancel);
      btnClose.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onOverlayClick);
      document.removeEventListener('keydown', onKeyDown);
      resolve(value);
    };
    
    const onOk = () => cleanup(true);
    const onCancel = () => cleanup(false);
    const onOverlayClick = (e) => {
      if (e.target === modal) {
        cleanup(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        cleanup(false);
      }
    };
    
    btnOk.addEventListener('click', onOk);
    btnCancel.addEventListener('click', onCancel);
    btnClose.addEventListener('click', onCancel);
    modal.addEventListener('click', onOverlayClick);
    document.addEventListener('keydown', onKeyDown);
  });
}

function checkForDuplicate(title, excludeId = null) {
  if (!title) return null;
  const lowerTitle = title.toLowerCase().trim();
  return dbData.items.find(item => {
    if (excludeId && item.id === excludeId) return false;
    if (!item.title) return false;
    return item.title.toLowerCase().trim() === lowerTitle;
  });
}

function showDuplicateChoiceModal(existingItem) {
  return new Promise((resolve) => {
    const modal = el.modalDuplicateChoice;
    const btnCancel = el.btnDuplicateCancel;
    const btnMove = el.btnDuplicateMove;
    const btnCreate = el.btnDuplicateCreate;
    const btnClose = el.modalDuplicateClose;
    const previewContainer = el.duplicateItemPreview;
    
    // Clear and render preview
    previewContainer.innerHTML = '';
    const card = createItemCard(existingItem, true);
    previewContainer.appendChild(card);
    
    modal.style.display = 'flex';
    modal.classList.add('active');
    btnCancel.focus();
    
    const cleanup = (value) => {
      modal.classList.remove('active');
      modal.style.display = 'none';
      btnCreate.removeEventListener('click', onCreate);
      btnMove.removeEventListener('click', onMove);
      btnCancel.removeEventListener('click', onCancel);
      btnClose.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onOverlayClick);
      document.removeEventListener('keydown', onKeyDown);
      resolve(value);
    };
    
    const onCreate = () => cleanup('duplicate');
    const onMove = () => cleanup('move');
    const onCancel = () => cleanup('cancel');
    const onOverlayClick = (e) => {
      if (e.target === modal) {
        cleanup('cancel');
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        cleanup('cancel');
      }
    };
    
    btnCreate.addEventListener('click', onCreate);
    btnMove.addEventListener('click', onMove);
    btnCancel.addEventListener('click', onCancel);
    btnClose.addEventListener('click', onCancel);
    modal.addEventListener('click', onOverlayClick);
    document.addEventListener('keydown', onKeyDown);
  });
}

function copyTextToClipboard(text, cardElement) {
  window.api.system.writeToClipboard(text);
  showToast('Скопировано в буфер обмена!');
  
  // Add blink green glow border to the card
  if (cardElement) {
    cardElement.classList.add('copied-animation');
    setTimeout(() => cardElement.classList.remove('copied-animation'), 1000);
  }
}

// --- Lightweight Markdown Parser ---
function renderMarkdown(text) {
  if (!text) return '';
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
    
  html = html.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/__(.*?)__/g, '<strong>$1</strong>');
  html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
  html = html.replace(/_(.*?)_/g, '<em>$1</em>');
  html = html.replace(/`(.*?)`/g, '<code class="inline-code">$1</code>');
  html = html.replace(/==(.*?)==/g, '<mark class="inline-highlight">$1</mark>');
  
  return html;
}

// --- Item Cards Rendering Helper ---
function createItemCard(item, showFolderBadge = false) {
  const card = document.createElement('div');
  card.className = `item-card ${item.completed ? 'completed' : ''}`;
  card.setAttribute('data-id', item.id);
  
  // Color tag indicator on the left
  const folder = dbData.folders.find(f => f.id === item.folderId);
  const color = folder ? folder.color : '#6b7280';
  
  const indicator = document.createElement('div');
  indicator.className = 'folder-indicator';
  indicator.style.backgroundColor = color;
  card.appendChild(indicator);
  
  // Checkbox (Only for Tasks)
  if (item.type === 'task') {
    const cb = document.createElement('div');
    cb.className = `checkbox-container ${item.completed ? 'checked' : ''}`;
    cb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    
    cb.addEventListener('click', (e) => {
      e.stopPropagation();
      item.completed = !item.completed;
      const lastColId = dbData.boardColumns?.[dbData.boardColumns.length - 1]?.id || 'col4';
      const firstColId = dbData.boardColumns?.[0]?.id || 'col1';
      if (item.completed) {
        item.completedAt = new Date().toISOString();
        item.columnId = lastColId;
      } else {
        item.completedAt = null;
        item.columnId = firstColId;
      }
      saveData();
    });
    card.appendChild(cb);
  }
  
  // Content details
  const content = document.createElement('div');
  content.className = 'item-content';
  
  const titleRow = document.createElement('div');
  titleRow.className = 'item-title-row';
  
  const title = document.createElement('span');
  title.className = 'item-title';
  title.innerHTML = renderMarkdown(item.title);
  
  // Clicking title copies it (only on desktop)
  title.addEventListener('click', (e) => {
    if (window.innerWidth <= 768) {
      return;
    }
    e.stopPropagation();
    copyTextToClipboard(item.title, card);
  });
  
  titleRow.appendChild(title);
  content.appendChild(titleRow);
  
  if (item.description) {
    const desc = document.createElement('div');
    desc.className = 'item-description';
    desc.innerHTML = renderMarkdown(item.description);
    
    // Clicking description copies it (only on desktop)
    desc.addEventListener('click', (e) => {
      if (window.innerWidth <= 768) {
        return;
      }
      e.stopPropagation();
      copyTextToClipboard(item.description, card);
    });
    
    content.appendChild(desc);
  }
  
  // Meta tags (Time, Tags, Subtags, Outcome)
  const metaRow = document.createElement('div');
  metaRow.className = 'item-meta-row';
  
  // Scheduled Time Badge
  if (item.type === 'task' && item.dateTime) {
    const timeBadge = document.createElement('span');
    timeBadge.className = 'time-badge';
    if (isOverdue(item.dateTime, item.completed)) {
      timeBadge.classList.add('overdue');
    }
    timeBadge.innerHTML = `⏰ ${formatDisplayDate(item.dateTime)}`;
    metaRow.appendChild(timeBadge);
  } else if (item.type === 'record') {
    // Records show creation date
    const dateBadge = document.createElement('span');
    dateBadge.className = 'time-badge';
    dateBadge.innerHTML = `📝 ${formatDisplayDate(item.createdAt)}`;
    metaRow.appendChild(dateBadge);
  }
  
  // Folder Badge (if requested)
  if (showFolderBadge && folder) {
    const fBadge = document.createElement('span');
    fBadge.className = 'folder-badge';
    fBadge.style.backgroundColor = folder.color + '15'; // ~8% opacity
    fBadge.style.color = folder.color;
    fBadge.style.border = `1px solid ${folder.color}30`;
    fBadge.innerHTML = `<span style="margin-right: 2px;">${folder.icon || '📁'}</span> ${escapeHtml(folder.name)}`;
    metaRow.appendChild(fBadge);
  }
  
  // Tag & Subtag Badges
  const renderedSubtags = new Set();
  
  item.tags.forEach(tagId => {
    const tag = dbData.tags.find(t => t.id === tagId);
    if (tag) {
      const activeSubtags = item.subtags.filter(s => tag.subtags && tag.subtags.includes(s));
      if (activeSubtags.length > 0) {
        activeSubtags.forEach(sub => {
          const subBadge = document.createElement('span');
          subBadge.className = 'subtag-badge';
          subBadge.style.backgroundColor = tag.color + '20';
          subBadge.style.color = tag.color;
          subBadge.style.border = `1px solid ${tag.color}40`;
          subBadge.textContent = sub;
          metaRow.appendChild(subBadge);
          renderedSubtags.add(sub);
        });
      } else {
        const tagBadge = document.createElement('span');
        tagBadge.className = 'tag-badge';
        tagBadge.style.backgroundColor = tag.color + '20';
        tagBadge.style.color = tag.color;
        tagBadge.style.border = `1px solid ${tag.color}40`;
        tagBadge.textContent = tag.name;
        metaRow.appendChild(tagBadge);
      }
    }
  });
  
  (item.subtags || []).forEach(sub => {
    if (!renderedSubtags.has(sub)) {
      const parentTag = dbData.tags.find(t => t.subtags && t.subtags.includes(sub));
      const color = parentTag ? parentTag.color : '#8e8e93';
      const subBadge = document.createElement('span');
      subBadge.className = 'subtag-badge';
      subBadge.style.backgroundColor = color + '20';
      subBadge.style.color = color;
      subBadge.style.border = `1px solid ${color}40`;
      subBadge.textContent = sub;
      metaRow.appendChild(subBadge);
    }
  });
  
  // Outcome Badge / Action (CRM feature)
  if (item.outcome) {
    const outcomeObj = dbData.outcomes.find(o => o.id === item.outcome);
    if (outcomeObj) {
      const oBadge = document.createElement('span');
      oBadge.className = 'outcome-badge';
      oBadge.style.backgroundColor = outcomeObj.color + '20';
      oBadge.style.color = outcomeObj.color;
      oBadge.style.border = `1px solid ${outcomeObj.color}40`;
      oBadge.textContent = outcomeObj.name;
      
      // Click outcome badge to change it
      oBadge.addEventListener('click', (e) => {
        e.stopPropagation();
        openQuickOutcomeModal(item.id);
      });
      metaRow.appendChild(oBadge);
    }
  } else {
    // Button to quickly assign outcome
    const addOutcomeBtn = document.createElement('button');
    addOutcomeBtn.className = 'btn-outcome-action';
    addOutcomeBtn.textContent = '+ Исход';
    addOutcomeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      openQuickOutcomeModal(item.id);
    });
    metaRow.appendChild(addOutcomeBtn);
  }
  
  content.appendChild(metaRow);
  card.appendChild(content);
  
  // Small edit button
  const editBtn = document.createElement('button');
  editBtn.className = 'action-icon-btn';
  editBtn.innerHTML = '✏️';
  editBtn.style.opacity = '0';
  editBtn.style.transition = 'opacity 0.2s';
  editBtn.style.marginLeft = '10px';
  editBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openDetailModal(item);
  });
  card.appendChild(editBtn);

  // Small delete button
  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'action-icon-btn';
  deleteBtn.innerHTML = '🗑️';
  deleteBtn.style.opacity = '0';
  deleteBtn.style.transition = 'opacity 0.2s';
  deleteBtn.style.marginLeft = '8px';
  deleteBtn.style.color = 'var(--danger)';
  deleteBtn.title = 'Удалить';
  deleteBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    await handleDeleteItem(item.id);
  });
  card.appendChild(deleteBtn);
  
  card.addEventListener('mouseenter', () => {
    editBtn.style.opacity = '0.7';
    deleteBtn.style.opacity = '0.7';
  });
  card.addEventListener('mouseleave', () => {
    editBtn.style.opacity = '0';
    deleteBtn.style.opacity = '0';
  });
  // Card-wide click to open view detail modal (excluding title, description, or buttons/badges click)
  card.addEventListener('click', (e) => {
    if (e.target.closest('.checkbox-container') || e.target.closest('.outcome-badge') || e.target.closest('.btn-outcome-action') || e.target.closest('.action-icon-btn') || e.target.closest('.item-title') || e.target.closest('.item-description')) {
      return;
    }
    openViewDetailModal(item);
  });
  
  return card;
}

// --- Render Today's Tasks in Editor view ---
function renderTodayTasks() {
  el.todayTasksList.innerHTML = '';
  
  const todayItems = dbData.items.filter(item => {
    if (item.type === 'task') {
      return isToday(item.dateTime);
    } else if (item.type === 'record') {
      return isToday(item.createdAt);
    }
    return false;
  });

  const activeFiltersRow = document.getElementById('today-active-filters-row');
  if (activeFiltersRow) {
    activeFiltersRow.innerHTML = '';
    
    const hasActiveFilters = activeFilters.folders.length > 0 || activeFilters.tags.length > 0 || activeFilters.subtags.length > 0;
    activeFiltersRow.style.display = hasActiveFilters ? 'flex' : 'none';

    // 1. Folders Active Chips
    activeFilters.folders.forEach(fId => {
      const folder = dbData.folders.find(f => f.id === fId);
      if (!folder) return;
      const chip = document.createElement('div');
      chip.className = 'filter-chip active';
      chip.innerHTML = `${folder.icon || '📁'} ${folder.name} &times;`;
      
      const folderColor = folder.color || '#3b82f6';
      chip.style.setProperty('--active-bg', folderColor);
      chip.style.setProperty('--active-border', folderColor);
      chip.style.setProperty('--active-shadow', `${folderColor}40`);
      
      chip.addEventListener('click', () => {
        activeFilters.folders = activeFilters.folders.filter(id => id !== fId);
        renderTodayTasks();
      });
      activeFiltersRow.appendChild(chip);
    });

    // 2. Tags Active Chips
    activeFilters.tags.forEach(tId => {
      const tag = dbData.tags.find(t => t.id === tId);
      if (!tag) return;
      const chip = document.createElement('div');
      chip.className = 'filter-chip active';
      chip.innerHTML = `🏷️ ${tag.name} &times;`;
      
      const tagColor = tag.color || '#8b5cf6';
      chip.style.setProperty('--active-bg', '#ffffff');
      chip.style.setProperty('--active-border', tagColor);
      chip.style.setProperty('--active-text', '#0a0b10');
      chip.style.setProperty('--active-shadow', `${tagColor}40`);
      chip.style.border = `2px solid ${tagColor}`;
      
      chip.addEventListener('click', () => {
        activeFilters.tags = activeFilters.tags.filter(id => id !== tId);
        renderTodayTasks();
      });
      activeFiltersRow.appendChild(chip);
    });

    // 3. Subtags Active Chips
    activeFilters.subtags.forEach(sub => {
      const chip = document.createElement('div');
      chip.className = 'filter-chip active';
      chip.innerHTML = `# ${sub} &times;`;
      
      const parentTag = dbData.tags.find(t => t.subtags && t.subtags.includes(sub));
      const tagColor = parentTag ? parentTag.color : '#6b7280';
      chip.style.setProperty('--active-bg', 'rgba(255, 255, 255, 0.08)');
      chip.style.setProperty('--active-border', tagColor);
      chip.style.setProperty('--active-text', tagColor);
      chip.style.setProperty('--active-shadow', `${tagColor}30`);
      chip.style.border = `1.5px solid ${tagColor}`;
      
      chip.addEventListener('click', () => {
        activeFilters.subtags = activeFilters.subtags.filter(s => s !== sub);
        renderTodayTasks();
      });
      activeFiltersRow.appendChild(chip);
    });
  }

  if (todayItems.length === 0) {
    el.todayTasksList.innerHTML = '<div style="color: var(--text-dark); font-style: italic; font-size: 0.9rem;">Нет запланированных задач или записей на сегодня</div>';
    return;
  }

  // Filter items
  let filteredItems = todayItems;

  // 1. Filter by Search Query
  const searchInput = document.getElementById('today-search-input');
  const q = searchInput ? searchInput.value.toLowerCase().trim() : '';
  if (q) {
    filteredItems = filteredItems.filter(item => 
      (item.title && item.title.toLowerCase().includes(q)) || 
      (item.description && item.description.toLowerCase().includes(q))
    );
  }

  // 2. Filter by Folders
  if (activeFilters.folders.length > 0) {
    filteredItems = filteredItems.filter(item => activeFilters.folders.includes(item.folderId));
  }

  // 3. Filter by Tags
  if (activeFilters.tags.length > 0) {
    filteredItems = filteredItems.filter(item => 
      item.tags && activeFilters.tags.every(tId => item.tags.includes(tId))
    );
  }

  // 4. Filter by Subtags
  if (activeFilters.subtags.length > 0) {
    filteredItems = filteredItems.filter(item => 
      item.subtags && activeFilters.subtags.every(sub => item.subtags.includes(sub))
    );
  }

  if (filteredItems.length === 0) {
    el.todayTasksList.innerHTML = '<div style="color: var(--text-dark); font-style: italic; font-size: 0.9rem;">Нет записей, соответствующих выбранным фильтрам</div>';
    return;
  }

  // Sort items based on activeSortOption & activeSortDirection
  if (activeSortOption === 'folder') {
    filteredItems.sort((a, b) => {
      const folderA = dbData.folders.find(f => f.id === a.folderId)?.name || 'Входящие';
      const folderB = dbData.folders.find(f => f.id === b.folderId)?.name || 'Входящие';
      let comp = folderA.localeCompare(folderB, 'ru');
      if (activeSortDirection === 'desc') comp = -comp;
      if (comp !== 0) return comp;
      
      const scoreA = a.type === 'task' ? (a.completed ? 1 : 0) : 2;
      const scoreB = b.type === 'task' ? (b.completed ? 1 : 0) : 2;
      if (scoreA !== scoreB) return scoreA - scoreB;
      
      let dateComp = (a.dateTime || a.createdAt || '').localeCompare(b.dateTime || b.createdAt || '');
      if (activeSortDirection === 'desc') dateComp = -dateComp;
      return dateComp;
    });
  } else if (activeSortOption === 'tags') {
    filteredItems.sort((a, b) => {
      const tagA = (a.tags && a.tags.length > 0) ? (dbData.tags.find(t => t.id === a.tags[0])?.name || '') : 'zzz';
      const tagB = (b.tags && b.tags.length > 0) ? (dbData.tags.find(t => t.id === b.tags[0])?.name || '') : 'zzz';
      let comp = tagA.localeCompare(tagB, 'ru');
      if (activeSortDirection === 'desc') comp = -comp;
      if (comp !== 0) return comp;
      
      const scoreA = a.type === 'task' ? (a.completed ? 1 : 0) : 2;
      const scoreB = b.type === 'task' ? (b.completed ? 1 : 0) : 2;
      if (scoreA !== scoreB) return scoreA - scoreB;
      
      let dateComp = (a.dateTime || a.createdAt || '').localeCompare(b.dateTime || b.createdAt || '');
      if (activeSortDirection === 'desc') dateComp = -dateComp;
      return dateComp;
    });
  } else {
    // Default 'creation'
    filteredItems.sort((a, b) => {
      const scoreA = a.type === 'task' ? (a.completed ? 1 : 0) : 2;
      const scoreB = b.type === 'task' ? (b.completed ? 1 : 0) : 2;
      
      if (scoreA !== scoreB) {
        return scoreA - scoreB;
      }
      
      if (a.type === 'task') {
        const timeA = a.dateTime ? new Date(a.dateTime).getTime() : 0;
        const timeB = b.dateTime ? new Date(b.dateTime).getTime() : 0;
        return activeSortDirection === 'desc' ? timeB - timeA : timeA - timeB;
      } else {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return activeSortDirection === 'desc' ? timeB - timeA : timeA - timeB;
      }
    });
  }
  
  filteredItems.forEach(item => {
    const card = createItemCard(item, true); // showFolderBadge = true
    el.todayTasksList.appendChild(card);
  });
}

// --- Render Folder Items View ---
function renderFolderView(folderId) {
  const folder = dbData.folders.find(f => f.id === folderId);
  if (!folder) {
    switchView('editor');
    return;
  }
  
  el.folderViewIcon.textContent = folder.icon || '📂';
  el.folderViewName.textContent = folder.name;
  
  // Filter items in active folder
  const folderItems = dbData.items.filter(item => item.folderId === folderId);
  
  // Calculate Statistics
  const total = folderItems.length;
  
  const today = folderItems.filter(item => {
    if (item.type === 'task') return isToday(item.dateTime);
    return isToday(item.createdAt);
  }).length;
  
  const tomorrow = folderItems.filter(item => {
    return item.type === 'task' && isTomorrow(item.dateTime);
  }).length;
  
  el.statTotal.textContent = total;
  el.statToday.textContent = today;
  el.statTomorrow.textContent = tomorrow;

  // Render Folder active chips
  const folderActiveFiltersRow = document.getElementById('folder-active-filters-row');
  if (folderActiveFiltersRow) {
    folderActiveFiltersRow.innerHTML = '';
    const hasActiveFilters = folderActiveFilters.tags.length > 0 || folderActiveFilters.subtags.length > 0;
    folderActiveFiltersRow.style.display = hasActiveFilters ? 'flex' : 'none';

    // 1. Tags Active Chips
    folderActiveFilters.tags.forEach(tId => {
      const tag = dbData.tags.find(t => t.id === tId);
      if (!tag) return;
      const chip = document.createElement('div');
      chip.className = 'filter-chip active';
      chip.innerHTML = `🏷️ ${tag.name} &times;`;
      
      const tagColor = tag.color || '#8b5cf6';
      chip.style.setProperty('--active-bg', '#ffffff');
      chip.style.setProperty('--active-border', tagColor);
      chip.style.setProperty('--active-text', '#0a0b10');
      chip.style.setProperty('--active-shadow', `${tagColor}40`);
      chip.style.border = `2px solid ${tagColor}`;
      
      chip.addEventListener('click', () => {
        folderActiveFilters.tags = folderActiveFilters.tags.filter(id => id !== tId);
        renderFolderView(folderId);
      });
      folderActiveFiltersRow.appendChild(chip);
    });

    // 2. Subtags Active Chips
    folderActiveFilters.subtags.forEach(sub => {
      const chip = document.createElement('div');
      chip.className = 'filter-chip active';
      chip.innerHTML = `# ${sub} &times;`;
      
      const parentTag = dbData.tags.find(t => t.subtags && t.subtags.includes(sub));
      const tagColor = parentTag ? parentTag.color : '#6b7280';
      chip.style.setProperty('--active-bg', 'rgba(255, 255, 255, 0.08)');
      chip.style.setProperty('--active-border', tagColor);
      chip.style.setProperty('--active-text', tagColor);
      chip.style.setProperty('--active-shadow', `${tagColor}30`);
      chip.style.border = `1.5px solid ${tagColor}`;
      
      chip.addEventListener('click', () => {
        folderActiveFilters.subtags = folderActiveFilters.subtags.filter(s => s !== sub);
        renderFolderView(folderId);
      });
      folderActiveFiltersRow.appendChild(chip);
    });
  }
  
  // Render Item Cards
  el.folderItemsList.innerHTML = '';
  
  let filteredItems = folderItems;

  // 1. Search Query
  const searchInput = document.getElementById('folder-search-input');
  const q = searchInput ? searchInput.value.toLowerCase().trim() : '';
  if (q) {
    filteredItems = filteredItems.filter(item => 
      (item.title && item.title.toLowerCase().includes(q)) || 
      (item.description && item.description.toLowerCase().includes(q))
    );
  }

  // 2. Tags filter
  if (folderActiveFilters.tags.length > 0) {
    filteredItems = filteredItems.filter(item => 
      item.tags && folderActiveFilters.tags.every(tId => item.tags.includes(tId))
    );
  }

  // 3. Subtags filter
  if (folderActiveFilters.subtags.length > 0) {
    filteredItems = filteredItems.filter(item => 
      item.subtags && folderActiveFilters.subtags.every(sub => item.subtags.includes(sub))
    );
  }

  if (filteredItems.length === 0) {
    if (folderItems.length === 0) {
      const emptyMsg = window.innerWidth <= 768 
        ? 'Эта папка пока пуста. Нажмите + в углу, чтобы добавить.'
        : 'Эта папка пока пуста. Введите задачу на главном экране.';
      el.folderItemsList.innerHTML = `<div style="color: var(--text-dark); text-align: center; padding: 40px 0; font-style: italic;">${emptyMsg}</div>`;
    } else {
      el.folderItemsList.innerHTML = `<div style="color: var(--text-dark); text-align: center; padding: 40px 0; font-style: italic;">Нет записей, соответствующих выбранным фильтрам</div>`;
    }
    return;
  }
  
  // Sort items based on folderActiveSortOption & folderActiveSortDirection
  if (folderActiveSortOption === 'tags') {
    filteredItems.sort((a, b) => {
      const tagA = (a.tags && a.tags.length > 0) ? (dbData.tags.find(t => t.id === a.tags[0])?.name || '') : 'zzz';
      const tagB = (b.tags && b.tags.length > 0) ? (dbData.tags.find(t => t.id === b.tags[0])?.name || '') : 'zzz';
      let comp = tagA.localeCompare(tagB, 'ru');
      if (folderActiveSortDirection === 'desc') comp = -comp;
      if (comp !== 0) return comp;
      
      const scoreA = a.type === 'task' ? (a.completed ? 1 : 0) : 2;
      const scoreB = b.type === 'task' ? (b.completed ? 1 : 0) : 2;
      if (scoreA !== scoreB) return scoreA - scoreB;
      
      let dateComp = (a.dateTime || a.createdAt || '').localeCompare(b.dateTime || b.createdAt || '');
      if (folderActiveSortDirection === 'desc') dateComp = -dateComp;
      return dateComp;
    });
  } else {
    // Default 'creation'
    filteredItems.sort((a, b) => {
      const scoreA = a.type === 'task' ? (a.completed ? 1 : 0) : 2;
      const scoreB = b.type === 'task' ? (b.completed ? 1 : 0) : 2;
      
      if (scoreA !== scoreB) {
        return scoreA - scoreB;
      }
      
      if (a.type === 'task') {
        const timeA = a.dateTime ? new Date(a.dateTime).getTime() : 0;
        const timeB = b.dateTime ? new Date(b.dateTime).getTime() : 0;
        return folderActiveSortDirection === 'desc' ? timeB - timeA : timeA - timeB;
      } else {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return folderActiveSortDirection === 'desc' ? timeB - timeA : timeA - timeB;
      }
    });
  }
  
  // Group items by date logically
  const groups = groupFolderItems(filteredItems);
  
  groups.forEach(group => {
    // Create header element for this date group
    const header = document.createElement('div');
    header.className = 'folder-group-header';
    header.textContent = group.title;
    el.folderItemsList.appendChild(header);
    
    // Append item cards under the group
    group.items.forEach(item => {
      const card = createItemCard(item, false); // No folder badge needed in single-folder view
      el.folderItemsList.appendChild(card);
    });
  });
}

// --- Details Modal Actions ---
function openDetailModal(itemToEdit = null) {
  if (dbData.folders.length === 0) {
    showToast('Пожалуйста, сначала создайте папку!', true);
    openFolderCreateModal();
    return;
  }

  // Reset selected state
  selectedTags = [];
  
  if (itemToEdit) {
    // Mode: EDIT
    tempItem = { ...itemToEdit, tags: [...itemToEdit.tags], subtags: [...itemToEdit.subtags] };
    el.modalDatetimeInput.value = tempItem.dateTime ? tempItem.dateTime.substring(0, 16) : '';
  } else {
    // Mode: CREATE (From active inputs, or empty FAB sheet on mobile)
    const titleVal = el.editorTitle.value.trim();
    const descVal = el.editorDescription.value.trim();
    
    if (!titleVal) return;
    
    let defaultFolderId = dbData.folders[0]?.id || '';
    if (activeView === 'folder' && activeFolderId) {
      defaultFolderId = activeFolderId;
    }
    
    tempItem = {
      id: '',
      folderId: defaultFolderId,
      type: 'record',
      title: titleVal,
      description: descVal,
      dateTime: null,
      tags: [],
      subtags: [],
      completed: false,
      outcome: null,
      createdAt: new Date().toISOString()
    };
    
    el.modalDatetimeInput.value = '';
  }
  
  el.modalTitleInput.value = tempItem.title || '';
  el.modalDescInput.value = tempItem.description || '';
  
  // Populate Folder options as clickable chips
  el.modalFolderChips.innerHTML = '';
  dbData.folders.forEach(f => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'folder-chip';
    chip.innerHTML = `<span class="folder-chip-icon">${f.icon || '📁'}</span> <span class="folder-chip-name">${escapeHtml(f.name)}</span>`;
    
    // Set custom properties for styling active state with this folder's specific color
    const folderColor = f.color || '#3b82f6';
    chip.style.setProperty('--active-color', folderColor);
    chip.style.setProperty('--active-border', folderColor);
    chip.style.setProperty('--active-bg', `${folderColor}1a`); // 10% opacity
    chip.style.setProperty('--active-shadow', `${folderColor}2a`); // 16% opacity
    
    chip.dataset.id = f.id;
    
    if (f.id === tempItem.folderId) {
      chip.classList.add('active');
    }
    
    chip.addEventListener('click', () => {
      // Deactivate other chips
      el.modalFolderChips.querySelectorAll('.folder-chip').forEach(c => c.classList.remove('active'));
      // Activate this chip
      chip.classList.add('active');
      // Set value
      tempItem.folderId = f.id;
    });
    
    el.modalFolderChips.appendChild(chip);
  });
  
  // Render Date active state hints
  updateModalTypeHint();
  
  // Render Tag Checklists inside Modal
  renderModalTags();
  
  // Toggle modal display
  el.modalDetail.classList.add('active');
  setTimeout(() => el.modalTitleInput.focus(), 150);
}

function updateModalTypeHint() {
  const dateVal = el.modalDatetimeInput.value;
  // Mark Date Quick Buttons as Active/Inactive
  document.querySelectorAll('.date-btn').forEach(btn => btn.classList.remove('active'));
  
  if (dateVal) {
    tempItem.type = 'task';
    el.modalTypeHint.textContent = 'Сохранится как: Задача (с чекбоксом)';
    el.modalTypeHint.style.color = 'var(--accent)';
  } else {
    tempItem.type = 'record';
    el.modalTypeHint.textContent = 'Сохранится как: Запись в CRM (лог)';
    el.modalTypeHint.style.color = 'var(--text-muted)';
  }
}

function renderModalTags() {
  el.modalTagsContainer.innerHTML = '';
  
  if (dbData.tags.length === 0) {
    el.modalTagsContainer.innerHTML = '<div style="color: var(--text-dark); font-style: italic; font-size: 0.85rem; text-align: center; padding: 10px 0;">Нет доступных тегов. Создайте их в настройках.</div>';
    return;
  }

  // 1. Tags Section
  const tagsSection = document.createElement('div');
  tagsSection.className = 'modal-chips-section';
  
  const tagsLabel = document.createElement('span');
  tagsLabel.className = 'chips-section-label';
  tagsLabel.textContent = 'Тег';
  tagsSection.appendChild(tagsLabel);
  
  const tagsRow = document.createElement('div');
  tagsRow.className = 'modal-chips-row';
  tagsSection.appendChild(tagsRow);
  
  dbData.tags.forEach(tag => {
    const isSelected = tempItem.tags.includes(tag.id);
    const btn = document.createElement('button');
    btn.className = `tag-chip-btn ${isSelected ? 'selected' : ''}`;
    btn.textContent = tag.name;
    
    if (isSelected) {
      btn.style.border = `2px solid ${tag.color}`;
      btn.style.boxShadow = `0 0 12px ${tag.color}40`;
    }
    
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      if (isSelected) {
        tempItem.tags = tempItem.tags.filter(id => id !== tag.id);
        // Deselect subtags belonging to this tag
        tag.subtags.forEach(sub => {
          tempItem.subtags = tempItem.subtags.filter(s => s !== sub);
        });
      } else {
        tempItem.tags.push(tag.id);
      }
      renderModalTags();
    });
    
    tagsRow.appendChild(btn);
  });
  
  el.modalTagsContainer.appendChild(tagsSection);
  
  // 2. Subtags Section
  const selectedTagsList = dbData.tags.filter(t => tempItem.tags.includes(t.id));
  const subtagsToRender = [];
  selectedTagsList.forEach(t => {
    t.subtags.forEach(sub => {
      subtagsToRender.push({ sub, tag: t });
    });
  });
  
  // Sort subtags alphabetically
  subtagsToRender.sort((a, b) => a.sub.localeCompare(b.sub, 'ru'));
  
  if (subtagsToRender.length > 0) {
    const subtagsSection = document.createElement('div');
    subtagsSection.className = 'modal-chips-section';
    
    const subtagsLabel = document.createElement('span');
    subtagsLabel.className = 'chips-section-label';
    subtagsLabel.textContent = 'Подтег';
    subtagsSection.appendChild(subtagsLabel);
    
    const subtagsRow = document.createElement('div');
    subtagsRow.className = 'modal-chips-row';
    subtagsSection.appendChild(subtagsRow);
    
    subtagsToRender.forEach(({ sub, tag }) => {
      const isSubSelected = tempItem.subtags.includes(sub);
      const subBtn = document.createElement('button');
      subBtn.className = `subtag-chip-btn ${isSubSelected ? 'selected' : ''}`;
      subBtn.textContent = sub;
      
      if (isSubSelected) {
        subBtn.style.color = tag.color;
        subBtn.style.borderColor = tag.color;
        subBtn.style.boxShadow = `0 0 8px ${tag.color}30`;
      } else {
        subBtn.style.color = 'var(--text-dark)';
      }
      
      subBtn.addEventListener('click', (e) => {
        e.preventDefault();
        if (isSubSelected) {
          tempItem.subtags = tempItem.subtags.filter(s => s !== sub);
        } else {
          tempItem.subtags.push(sub);
        }
        renderModalTags();
      });
      
      subtagsRow.appendChild(subBtn);
    });
    
    el.modalTagsContainer.appendChild(subtagsSection);
  }
}

async function handleModalSave() {
  const titleText = el.modalTitleInput.value.trim();
  if (!titleText) {
    showToast('Название не может быть пустым!', true);
    return;
  }
  tempItem.title = titleText;
  tempItem.description = el.modalDescInput.value.trim();
  
  const activeFolderChip = el.modalFolderChips.querySelector('.folder-chip.active');
  tempItem.folderId = activeFolderChip ? activeFolderChip.dataset.id : (dbData.folders.length > 0 ? dbData.folders[0].id : 'inbox');
  const dateVal = el.modalDatetimeInput.value;
  tempItem.dateTime = dateVal ? new Date(dateVal).toISOString() : null;
  
  if (tempItem.id) {
    // Mode: EDIT existing
    const idx = dbData.items.findIndex(item => item.id === tempItem.id);
    if (idx !== -1) {
      const oldItem = dbData.items[idx];
      if (tempItem.outcome !== oldItem.outcome) {
        tempItem.outcomeSetAt = tempItem.outcome ? new Date().toISOString() : null;
      }
      tempItem.updatedAt = new Date().toISOString();
      dbData.items[idx] = { ...dbData.items[idx], ...tempItem };
    }
  } else {
    // Mode: CREATE new
    // Check for duplicate title
    const duplicate = checkForDuplicate(tempItem.title);
    let action = 'create';
    if (duplicate) {
      action = await showDuplicateChoiceModal(duplicate);
    }
    
    if (action === 'cancel') {
      return; // Do not close modal, keep everything as is
    }
    
    if (action === 'move') {
      dbData.items = dbData.items.filter(i => i.id !== duplicate.id);
    }

    tempItem.id = 'item_' + Date.now();
    dbData.items.push(tempItem);
    
    // Clear editor inputs
    el.editorTitle.value = '';
    el.editorDescription.value = '';
    el.editorDescription.style.display = 'none';
  }
  
  saveData();
  el.modalDetail.classList.remove('active');
  
  // Autofocus title input back
  if (activeView === 'editor') {
    el.editorTitle.focus();
  }
}

// --- Quick Outcome Selection in Folder Item ---
function openQuickOutcomeModal(itemId) {
  if (dbData.outcomes.length === 0) {
    showToast('Пожалуйста, сначала создайте CRM исходы в настройках!', true);
    switchView('settings');
    return;
  }

  el.quickOutcomeItemId.value = itemId;
  el.quickOutcomeList.innerHTML = '';
  
  dbData.outcomes.forEach(outcome => {
    const btn = document.createElement('button');
    btn.className = 'outcome-select-btn';
    
    const dot = document.createElement('span');
    dot.className = 'tag-color-indicator';
    dot.style.backgroundColor = outcome.color;
    
    const label = document.createElement('span');
    label.textContent = outcome.name;
    
    btn.appendChild(dot);
    btn.appendChild(label);
    
    btn.addEventListener('click', () => {
      assignOutcomeToItem(itemId, outcome.id);
      el.modalQuickOutcome.classList.remove('active');
    });
    
    el.quickOutcomeList.appendChild(btn);
  });
  
  el.modalQuickOutcome.classList.add('active');
}

function assignOutcomeToItem(itemId, outcomeId) {
  const item = dbData.items.find(i => i.id === itemId);
  if (item) {
    item.outcome = outcomeId;
    item.outcomeSetAt = outcomeId ? new Date().toISOString() : null;
    item.updatedAt = new Date().toISOString();
    saveData();
  }
}

// --- Quick Folder Selection Modal (for quick save) ---
function openQuickFolderModal() {
  const titleVal = el.editorTitle.value.trim();
  if (!titleVal) return; // Guard
  
  if (dbData.folders.length === 0) {
    showToast('Пожалуйста, сначала создайте папку!', true);
    openFolderCreateModal();
    return;
  }
  
  el.quickFolderList.innerHTML = '';
  
  dbData.folders.forEach((folder, idx) => {
    const btn = document.createElement('button');
    btn.className = 'outcome-select-btn';
    btn.style.borderColor = folder.color + '40';
    
    const icon = document.createElement('span');
    icon.textContent = folder.icon || '📁';
    
    const name = document.createElement('span');
    name.textContent = `${folder.name} `;
    name.style.flexGrow = '1';
    
    // Add keyboard hint badge
    const badge = document.createElement('span');
    badge.className = 'key-badge';
    badge.style.fontSize = '0.75rem';
    badge.textContent = idx + 1;
    
    btn.appendChild(icon);
    btn.appendChild(name);
    btn.appendChild(badge);
    
    btn.addEventListener('click', () => {
      saveQuickItem(folder.id);
    });
    
    el.quickFolderList.appendChild(btn);
  });
  
  el.modalQuickFolder.classList.add('active');
  
  // Listen for keys 1-9
  window.addEventListener('keydown', handleQuickFolderKeydown);
}

function closeQuickFolderModal() {
  el.modalQuickFolder.classList.remove('active');
  window.removeEventListener('keydown', handleQuickFolderKeydown);
}

function handleQuickFolderKeydown(e) {
  const num = parseInt(e.key, 10);
  if (!isNaN(num) && num >= 1 && num <= dbData.folders.length) {
    e.preventDefault();
    const folder = dbData.folders[num - 1];
    if (folder) {
      saveQuickItem(folder.id);
    }
  } else if (e.key === 'Escape') {
    closeQuickFolderModal();
  }
}

async function saveQuickItem(folderId) {
  const titleVal = el.editorTitle.value.trim();
  const descVal = el.editorDescription.value.trim();
  
  if (!titleVal) return;
  
  // Check for duplicate title
  const duplicate = checkForDuplicate(titleVal);
  let action = 'create';
  if (duplicate) {
    action = await showDuplicateChoiceModal(duplicate);
  }
  
  if (action === 'cancel') {
    closeQuickFolderModal();
    el.editorTitle.focus();
    return;
  }
  
  if (action === 'move') {
    dbData.items = dbData.items.filter(i => i.id !== duplicate.id);
  }
  
  const newItem = {
    id: 'item_' + Date.now(),
    folderId: folderId,
    type: 'record', // always save as record (CRM log) on quick save
    title: titleVal,
    description: descVal,
    dateTime: null,
    tags: [],
    subtags: [],
    completed: false,
    outcome: null,
    createdAt: new Date().toISOString()
  };
  
  dbData.items.push(newItem);
  saveData();
  
  // Clear inputs
  el.editorTitle.value = '';
  el.editorDescription.value = '';
  el.editorDescription.style.display = 'none';
  
  closeQuickFolderModal();
  el.editorTitle.focus();
}

// --- Folder Management ---
// --- Folder Management ---
function openFolderCreateModal(folderId = null) {
  const isEdit = !!folderId;
  editingFolderId = folderId;
  
  const titleEl = document.getElementById('folder-modal-title');
  if (titleEl) {
    titleEl.textContent = isEdit ? 'Редактировать папку' : 'Создание папки';
  }
  el.modalFolderSave.textContent = isEdit ? 'Сохранить' : 'Создать';
  
  let folder = null;
  if (isEdit) {
    folder = dbData.folders.find(f => f.id === folderId);
  }
  
  el.folderNameInput.value = isEdit ? folder.name : '';
  el.folderIconInput.value = isEdit ? (folder.icon || '📁') : '📁';
  el.btnEmojiPicker.textContent = isEdit ? (folder.icon || '📁') : '📁';
  el.customEmojiInput.value = '';
  el.emojiPickerPopup.classList.remove('active');
  
  // Render Preset Colors Selector
  el.folderColorPalette.innerHTML = '';
  PRESET_COLORS.forEach((color, idx) => {
    const dot = document.createElement('div');
    const isSelected = isEdit ? (folder.color === color) : (idx === 0);
    dot.className = `color-option ${isSelected ? 'selected' : ''}`;
    dot.style.backgroundColor = color;
    dot.setAttribute('data-color', color);
    
    dot.addEventListener('click', () => {
      el.folderColorPalette.querySelectorAll('.color-option').forEach(c => c.classList.remove('selected'));
      dot.classList.add('selected');
    });
    el.folderColorPalette.appendChild(dot);
  });
  
  el.modalFolder.classList.add('active');
  setTimeout(() => el.folderNameInput.focus(), 150);
}

function handleFolderSave() {
  const nameVal = el.folderNameInput.value.trim();
  const iconVal = el.folderIconInput.value.trim();
  const selectedDot = el.folderColorPalette.querySelector('.color-option.selected');
  const colorVal = selectedDot ? selectedDot.getAttribute('data-color') : '#3b82f6';
  
  if (!nameVal) return;
  
  if (editingFolderId) {
    // Edit Mode
    const folder = dbData.folders.find(f => f.id === editingFolderId);
    if (folder) {
      folder.name = nameVal;
      folder.icon = iconVal || '📁';
      folder.color = colorVal;
    }
  } else {
    // Create Mode
    const newFolder = {
      id: 'folder_' + Date.now(),
      name: nameVal,
      color: colorVal,
      icon: iconVal || '📁'
    };
    dbData.folders.push(newFolder);
  }
  
  saveData();
  el.modalFolder.classList.remove('active');
}

async function handleDeleteFolder(folderId) {
  if (await showConfirm('Вы уверены, что хотите удалить эту папку и все её элементы?', 'Удаление папки')) {
    // Delete all folder items
    dbData.items = dbData.items.filter(item => item.folderId !== folderId);
    // Delete folder itself
    dbData.folders = dbData.folders.filter(f => f.id !== folderId);
    
    saveData();
    switchView('editor');
  }
}

async function handleDeleteItem(itemId) {
  if (await showConfirm('Вы уверены, что хотите удалить этот элемент?', 'Удаление элемента')) {
    dbData.items = dbData.items.filter(i => i.id !== itemId);
    saveData();
    if (activeView === 'folder' && activeFolderId) {
      renderFolderView(activeFolderId);
    }
  }
}

// --- HTML Escaping Helper for Telegram ---
function escapeHtml(text) {
  if (!text) return '';
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

// --- Client-Side Telegram Bot Long Polling ---
const pendingTasks = new Map();

function toLocalISOString(date) {
  const tzOffset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
}

async function startHandshakePolling(token, expectedCode, botUsername) {
  const sessionId = ++currentHandshakeSessionId;
  isHandshakePollingActive = true;
  
  // Get initial offset to skip old updates
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?limit=1&offset=-1`);
    const data = await res.json();
    if (sessionId !== currentHandshakeSessionId) return;
    
    if (data.ok && data.result.length > 0) {
      handshakePollOffset = data.result[0].update_id + 1;
    } else {
      handshakePollOffset = 0;
    }
  } catch (e) {
    console.error('Error getting handshake offset:', e);
    handshakePollOffset = 0;
  }
  
  while (isHandshakePollingActive && sessionId === currentHandshakeSessionId) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=${handshakePollOffset}&timeout=5`);
      const data = await res.json();
      
      if (sessionId !== currentHandshakeSessionId || !isHandshakePollingActive) break;
      
      if (data.ok && data.result.length > 0) {
        for (const update of data.result) {
          handshakePollOffset = update.update_id + 1;
          
          if (update.message && update.message.text) {
            const msgText = update.message.text.trim();
            const chatId = update.message.chat.id;
            const rawUser = update.message.from.username || update.message.from.first_name || 'User';
            const userDisplay = update.message.from.username ? ('@' + update.message.from.username) : rawUser;
            
            // Check for /start <PIN> or direct PIN match
            let codeVal = msgText;
            if (msgText.startsWith('/start ')) {
              codeVal = msgText.replace('/start ', '').trim();
            }
            
            if (codeVal === expectedCode) {
              // Linked successfully!
              isHandshakePollingActive = false;
              
              dbData.settings.telegram.token = token;
              dbData.settings.telegram.chatId = chatId.toString();
              dbData.settings.telegram.username = userDisplay;
              dbData.settings.telegram.isLinked = true;
              dbData.settings.telegram.lastUpdateId = handshakePollOffset; // set this so we don't re-process handshake updates!
              await saveData();
              
              // Send welcome confirmation back
              await sendTelegramMessage(token, chatId, `👋 <b>ПОДКЛЮЧЕНИЕ УСПЕШНО!</b>\n────────────────────\nПривет, <b>${escapeHtml(rawUser)}</b>!\nУстройство успешно подключено к <b>Task & CRM Planner</b>.\n\n💡 <i>Отправьте /menu для просмотра меню управления.</i>`);
              
              // Start normal polling and scheduler
              startMessagePolling();
              startSchedulerTimer();
              
              updateTelegramUI();
              showToast(`Бот подключен к аккаунту ${userDisplay}!`);
              break;
            }
          }
        }
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (e) {
      console.error('Handshake polling error:', e);
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}

async function startMessagePolling() {
  if (isMessagePollingActive) return;
  isMessagePollingActive = true;
  
  const token = dbData.settings.telegram.token;
  if (!token) {
    isMessagePollingActive = false;
    return;
  }

  // Resume from stored update ID or default to 0
  messagePollOffset = dbData.settings.telegram.lastUpdateId || 0;
  
  while (isMessagePollingActive) {
    const activeToken = dbData.settings.telegram.token;
    const activeChatId = dbData.settings.telegram.chatId;
    if (!activeToken || !activeChatId) {
      isMessagePollingActive = false;
      break;
    }
    
    try {
      const res = await fetch(`https://api.telegram.org/bot${activeToken}/getUpdates?offset=${messagePollOffset}&timeout=5`);
      const data = await res.json();
      
      if (!isMessagePollingActive) break;
      
      if (data.ok && data.result.length > 0) {
        for (const update of data.result) {
          messagePollOffset = update.update_id + 1;
          dbData.settings.telegram.lastUpdateId = messagePollOffset;
          await handleClientTelegramUpdate(update);
        }
        // Save lastUpdateId locally, bypassing upload to prevent recursive loop
        await window.api.database.save(dbData, false);
      }
      await new Promise(resolve => setTimeout(resolve, 500));
    } catch (error) {
      console.error('Message polling error:', error);
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
}

async function handleClientTelegramUpdate(update) {
  const token = dbData.settings.telegram.token;
  const linkedChatId = dbData.settings.telegram.chatId;
  const allowBotDbAccess = dbData.settings.telegram.allowBotDbAccess !== false;

  // 1. Process Callback Queries
  if (update.callback_query) {
    const callbackQuery = update.callback_query;
    const chatId = callbackQuery.message.chat.id;
    const messageId = callbackQuery.message.message_id;
    const data = callbackQuery.data;

    // Only process from the linked chat
    if (linkedChatId && chatId.toString() === linkedChatId.toString()) {
      // Answer callback query first to dismiss loading spinner in TG client
      await answerTelegramCallback(token, callbackQuery.id);

      if (!allowBotDbAccess) {
        await sendTelegramMessage(token, chatId, `⚠️ <b>ДОСТУП ОТКЛЮЧЕН</b>\n────────────────────\nДоступ к вашей базе данных Planner отключен в настройках приложения на ПК.\nРазрешите доступ в разделе <b>'Профиль Telegram'</b>.`);
        return;
      }

      await handleTelegramCallbackQuery(chatId, messageId, data);
    }
    return;
  }

  // 2. Process Messages
  if (update.message) {
    const message = update.message;
    const chatId = message.chat.id;
    const text = message.text ? message.text.trim() : '';

    // Only process from the linked chat
    if (linkedChatId && chatId.toString() === linkedChatId.toString()) {
      
      // Allow /ping and /test even if database access is disabled
      if (text === '/ping') {
        await sendTelegramMessage(token, chatId, `<b>Pong!</b> Связь с Planner активна ⚡`);
        return;
      }
      if (text === '/test') {
        await sendTelegramMessage(token, chatId, `🔔 <b>ДИАГНОСТИКА СВЯЗИ</b>\n────────────────────\n• Статус: <b>Активен ✅</b>\n• Время на сервере: <code>${new Date().toLocaleTimeString()}</code>\n• Версия Planner: <code>1.0.0</code>\n\n<b>Тест пройден успешно!</b>`);
        return;
      }
      if (text === '/myid' || text === '/info' || text === '/start') {
        await sendTelegramMessage(token, chatId, `👤 <b>ПРОФИЛЬ PLANNER</b>\n────────────────────\n• ID чата: <code>${chatId}</code>\n• Имя: <b>${message.from.first_name || ''}</b>\n• Username: <b>${message.from.username ? ('@' + message.from.username) : 'отсутствует'}</b>\n\nℹ️ <i>Используйте этот ID чата и API токен бота для входа в Planner на мобильном телефоне.</i>`);
        return;
      }

      // Check database access permission for all other operations
      if (!allowBotDbAccess) {
        await sendTelegramMessage(token, chatId, `⚠️ <b>ДОСТУП ОТКЛЮЧЕН</b>\n────────────────────\nДоступ к вашей базе данных Planner отключен в настройках приложения на ПК.\nРазрешите доступ в разделе <b>'Профиль Telegram'</b>.`);
        return;
      }

      // Check if this is a reply to an add task prompt
      if (message.reply_to_message && message.reply_to_message.text && text) {
        const replyToText = message.reply_to_message.text;
        const folderIdMatch = replyToText.match(/\[ID:\s*([a-zA-Z0-9_\-]+)\]/);
        if (folderIdMatch) {
          const folderId = folderIdMatch[1];
          const folder = dbData.folders.find(f => f.id === folderId);
          if (folder || folderId === 'inbox') {
            const lines = text.split('\n');
            const title = lines[0].trim();
            const description = lines.slice(1).join('\n').trim();
            
            const newItem = {
              id: 'tg_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
              folderId: folderId,
              type: 'task',
              title: title,
              description: description,
              dateTime: null,
              tags: [],
              subtags: [],
              completed: false,
              createdAt: new Date().toISOString()
            };
            dbData.items.push(newItem);
            await saveData();

            const folderName = folder ? folder.name : 'Входящие';
            await sendTelegramMessage(token, chatId, `✅ <b>ЗАДАЧА ДОБАВЛЕНА</b>\n────────────────────\n• <b>Название:</b> "${escapeHtml(title)}"\n• <b>Папка:</b> "${escapeHtml(folderName)}"`, {
              inline_keyboard: [
                [
                  { text: `📂 Перейти в ${folderName}`, callback_data: `view_folder:${folderId}` },
                  { text: '⬅️ В главное меню', callback_data: 'main_menu' }
                ]
              ]
            });
            return;
          }
        }
      }

      // Handle other commands
      if (text === '/start' || text === '/menu') {
        await sendTelegramMainMenu(token, chatId);
        return;
      }

      if (text === '/status') {
        const activeTasks = dbData.items.filter(i => i.type === 'task' && !i.completed).length;
        await sendTelegramMessage(token, chatId, `📊 <b>СТАТУС PLANNER</b>\n────────────────────\nАктивных задач: <b>${activeTasks}</b>`);
        return;
      }

      if (text.startsWith('/')) {
        await sendTelegramMessage(token, chatId, `⚠️ <b>НЕИЗВЕСТНАЯ КОМАНДА</b>\n────────────────────\nДоступные команды:\n• <code>/menu</code> — главное меню\n• <code>/status</code> — статус задач\n• <code>/ping</code> — проверить связь\n• <code>/test</code> — диагностика`);
        return;
      }

      // Default: process message text as new task added to default folder (inbox)
      if (text) {
        const lines = text.split('\n');
        const title = lines[0].trim();
        const description = lines.slice(1).join('\n').trim();
        
        pendingTasks.set(chatId, {
          title: title,
          description: description,
          folderId: null
        });

        const folders = dbData.folders;
        const inline_keyboard = [];
        
        if (folders.length === 0) {
          inline_keyboard.push([{ text: '📥 Входящие', callback_data: 'pend_folder:inbox' }]);
        } else {
          folders.forEach(f => {
            const icon = f.icon || '📁';
            inline_keyboard.push([{ text: `${icon} ${f.name}`, callback_data: `pend_folder:${f.id}` }]);
          });
        }
        inline_keyboard.push([{ text: '❌ Отмена', callback_data: 'pend_cancel' }]);

        const textMsg = `📥 <b>НОВАЯ ЗАДАЧА</b>\n────────────────────\n<b>Название:</b> ${escapeHtml(title)}\n${description ? `<b>Описание:</b>\n<blockquote expandable>${escapeHtml(description)}</blockquote>\n` : ''}Шаг 1: Выберите папку для сохранения:`;
        await sendTelegramMessage(token, chatId, textMsg, { inline_keyboard });
      }
    }
  }
}

async function handleTelegramCallbackQuery(chatId, messageId, data) {
  if (data === 'main_menu') {
    const token = dbData.settings.telegram.token;
    await sendTelegramMainMenu(token, chatId, messageId);
  } else if (data === 'view_all_tasks') {
    await handleViewAllTasks(chatId, messageId);
  } else if (data === 'view_folders') {
    await handleViewFolders(chatId, messageId);
  } else if (data.startsWith('view_folder:')) {
    const folderId = data.substring('view_folder:'.length);
    await handleViewFolder(chatId, messageId, folderId);
  } else if (data.startsWith('task_detail:')) {
    const itemId = data.substring('task_detail:'.length);
    await handleTaskDetail(chatId, messageId, itemId);
  } else if (data.startsWith('toggle_task:')) {
    const itemId = data.substring('toggle_task:'.length);
    await handleToggleTask(chatId, messageId, itemId);
  } else if (data.startsWith('delete_task:')) {
    const itemId = data.substring('delete_task:'.length);
    await handleDeleteTask(chatId, messageId, itemId);
  } else if (data.startsWith('add_task:')) {
    const folderId = data.substring('add_task:'.length);
    await handleAddTaskPrompt(chatId, folderId);
  } else if (data.startsWith('pend_folder:')) {
    const folderId = data.substring('pend_folder:'.length);
    await handlePendingFolderSelect(chatId, messageId, folderId);
  } else if (data.startsWith('pend_time:')) {
    const timeOption = data.substring('pend_time:'.length);
    await handlePendingTimeSelect(chatId, messageId, timeOption);
  } else if (data === 'pend_cancel') {
    await handlePendingCancel(chatId, messageId);
  }
}

async function handlePendingFolderSelect(chatId, messageId, folderId) {
  const token = dbData.settings.telegram.token;
  const pendingTask = pendingTasks.get(chatId);
  if (!pendingTask) {
    await editTelegramMessage(token, chatId, messageId, `⚠️ Сессия создания задачи истекла. Пожалуйста, отправьте текст задачи заново.`);
    return;
  }
  
  pendingTask.folderId = folderId;
  const folder = dbData.folders.find(f => f.id === folderId);
  const folderName = folder ? folder.name : 'Входящие';
  const folderIcon = folder ? (folder.icon || '📁') : '📥';
  
  const textMsg = `📥 <b>НОВАЯ ЗАДАЧА</b>\n────────────────────\n<b>Название:</b> ${escapeHtml(pendingTask.title)}\n${pendingTask.description ? `<b>Описание:</b>\n<blockquote expandable>${escapeHtml(pendingTask.description)}</blockquote>\n` : ''}📁 <b>Папка:</b> ${folderIcon} ${escapeHtml(folderName)}\n\nШаг 2: Выберите срок выполнения задачи:`;
  
  const inline_keyboard = [
    [
      { text: '📅 Сегодня (18:00)', callback_data: 'pend_time:today' },
      { text: '📅 Завтра (12:00)', callback_data: 'pend_time:tomorrow' }
    ],
    [
      { text: '⏰ Через час', callback_data: 'pend_time:hour' },
      { text: '📭 Без времени', callback_data: 'pend_time:none' }
    ],
    [
      { text: '❌ Отмена', callback_data: 'pend_cancel' }
    ]
  ];
  
  await editTelegramMessage(token, chatId, messageId, textMsg, { inline_keyboard });
}

async function handlePendingTimeSelect(chatId, messageId, timeOption) {
  const token = dbData.settings.telegram.token;
  const pendingTask = pendingTasks.get(chatId);
  if (!pendingTask) {
    await editTelegramMessage(token, chatId, messageId, `⚠️ Сессия создания задачи истекла. Пожалуйста, отправьте текст задачи заново.`);
    return;
  }
  
  const folderId = pendingTask.folderId;
  const folder = dbData.folders.find(f => f.id === folderId);
  const folderName = folder ? folder.name : 'Входящие';
  const folderIcon = folder ? (folder.icon || '📁') : '📥';
  
  let targetDateTime = null;
  const now = new Date();
  let timeLabel = 'Без времени';
  
  if (timeOption === 'today') {
    now.setHours(18, 0, 0, 0);
    targetDateTime = toLocalISOString(now);
    timeLabel = `Сегодня (${now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})})`;
  } else if (timeOption === 'tomorrow') {
    now.setDate(now.getDate() + 1);
    now.setHours(12, 0, 0, 0);
    targetDateTime = toLocalISOString(now);
    timeLabel = `Завтра (${now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})})`;
  } else if (timeOption === 'hour') {
    now.setHours(now.getHours() + 1);
    targetDateTime = toLocalISOString(now);
    timeLabel = `Через час (${now.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})})`;
  }
  
  if (folderId === 'inbox' && !dbData.folders.find(f => f.id === 'inbox')) {
    dbData.folders.push({ id: 'inbox', name: 'Входящие', color: '#3b82f6', icon: '📥' });
  }
  
  const newItem = {
    id: 'tg_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
    folderId: folderId,
    type: 'task',
    title: pendingTask.title,
    description: pendingTask.description,
    dateTime: targetDateTime,
    tags: [],
    subtags: [],
    completed: false,
    createdAt: new Date().toISOString()
  };
  
  dbData.items.push(newItem);
  await saveData();
  pendingTasks.delete(chatId);
  
  const textMsg = `✅ <b>ЗАДАЧА УСПЕШНО ДОБАВЛЕНА!</b>\n────────────────────\n• <b>Название:</b> ${escapeHtml(pendingTask.title)}\n• <b>Папка:</b> ${folderIcon} ${escapeHtml(folderName)}\n• <b>Срок:</b> <code>${timeLabel}</code>\n\n${pendingTask.description ? `<b>Описание:</b>\n<blockquote expandable>${escapeHtml(pendingTask.description)}</blockquote>` : ''}`;
  
  const inline_keyboard = [
    [
      { text: `📂 Перейти в ${folderName}`, callback_data: `view_folder:${folderId}` },
      { text: '⬅️ Главное меню', callback_data: 'main_menu' }
    ]
  ];
  
  await editTelegramMessage(token, chatId, messageId, textMsg, { inline_keyboard });
}

async function handlePendingCancel(chatId, messageId) {
  const token = dbData.settings.telegram.token;
  pendingTasks.delete(chatId);
  
  const textMsg = `❌ Добавление задачи отменено.`;
  const inline_keyboard = [
    [
      { text: '⬅️ Главное меню', callback_data: 'main_menu' }
    ]
  ];
  
  await editTelegramMessage(token, chatId, messageId, textMsg, { inline_keyboard });
}


async function sendTelegramMainMenu(token, chatId, messageId = null) {
  const activeTasks = dbData.items.filter(i => i.type === 'task' && !i.completed).length;
  const foldersCount = dbData.folders.length;
  const text = `⚡ <b>ГЛАВНОЕ МЕНЮ PLANNER</b>\n────────────────────\nУ вас <b>${activeTasks}</b> активных задач в <b>${foldersCount}</b> папках.\n\nИспользуйте кнопки ниже для навигации:`;
  const keyboard = {
    inline_keyboard: [
      [
        { text: '📋 Все задачи', callback_data: 'view_all_tasks' },
        { text: '📂 Папки задач', callback_data: 'view_folders' }
      ],
      [
        { text: '🔄 Обновить статус', callback_data: 'main_menu' }
      ]
    ]
  };

  if (messageId) {
    const ok = await editTelegramMessage(token, chatId, messageId, text, keyboard);
    if (ok) return;
  }
  await sendTelegramMessage(token, chatId, text, keyboard);
}

async function handleViewAllTasks(chatId, messageId) {
  const token = dbData.settings.telegram.token;
  const activeTasks = dbData.items.filter(i => i.type === 'task' && !i.completed);
  const completedTasks = dbData.items.filter(i => i.type === 'task' && i.completed);
  
  let text = `📋 <b>ВСЕ ЗАДАЧИ PLANNER</b>\n────────────────────\n`;
  if (activeTasks.length === 0 && completedTasks.length === 0) {
    text += `У вас нет задач. Создайте их в приложении на ПК или через меню папок.`;
  } else {
    text += `<b>Активные задачи (${activeTasks.length}):</b>\n`;
    if (activeTasks.length === 0) {
      text += `<i>Нет активных задач</i>\n`;
    } else {
      activeTasks.slice(0, 15).forEach((task, idx) => {
        text += `${idx + 1}. ⬜ <b>${escapeHtml(task.title)}</b>\n`;
        if (task.description) {
          text += `<blockquote expandable>${escapeHtml(task.description)}</blockquote>`;
        }
      });
      if (activeTasks.length > 15) {
        text += `<i>... и еще ${activeTasks.length - 15} задач</i>\n`;
      }
    }
    
    if (completedTasks.length > 0) {
      text += `\n<b>Выполненные задачи (${completedTasks.length}):</b>\n`;
      completedTasks.slice(0, 10).forEach((task, idx) => {
        text += `${idx + 1}. ✅ <s>${escapeHtml(task.title)}</s>\n`;
      });
      if (completedTasks.length > 10) {
        text += `<i>... и еще ${completedTasks.length - 10} задач</i>\n`;
      }
    }
  }

  const inline_keyboard = [];
  
  // Show active tasks as buttons (max 10 for neatness)
  activeTasks.slice(0, 10).forEach(task => {
    inline_keyboard.push([{
      text: `⬜ ${task.title.substring(0, 30)}${task.title.length > 30 ? '...' : ''}`,
      callback_data: `task_detail:${task.id}`
    }]);
  });

  inline_keyboard.push([{ text: '⬅️ Главное меню', callback_data: 'main_menu' }]);

  await editTelegramMessage(token, chatId, messageId, text, { inline_keyboard });
}

async function handleViewFolders(chatId, messageId) {
  const token = dbData.settings.telegram.token;
  const folders = dbData.folders;
  
  let text = `📂 <b>ПАПКИ ЗАДАЧ</b>\n────────────────────\nВыберите папку для просмотра задач или добавления новых:`;
  const inline_keyboard = [];

  if (folders.length === 0) {
    text += `\n\n<i>У вас пока нет папок. Вы можете создать их на ПК.</i>`;
  } else {
    folders.forEach(folder => {
      const count = dbData.items.filter(i => i.folderId === folder.id && i.type === 'task' && !i.completed).length;
      const icon = folder.icon || '📁';
      inline_keyboard.push([{
        text: `${icon} ${folder.name} (${count})`,
        callback_data: `view_folder:${folder.id}`
      }]);
    });
  }

  inline_keyboard.push([{ text: '⬅️ Главное меню', callback_data: 'main_menu' }]);

  await editTelegramMessage(token, chatId, messageId, text, { inline_keyboard });
}

async function handleViewFolder(chatId, messageId, folderId) {
  const token = dbData.settings.telegram.token;
  const folder = dbData.folders.find(f => f.id === folderId);
  if (!folder && folderId !== 'inbox') {
    await editTelegramMessage(token, chatId, messageId, `⚠️ Папка не найдена.`, {
      inline_keyboard: [[{ text: '⬅️ К папкам', callback_data: 'view_folders' }]]
    });
    return;
  }

  const folderName = folder ? folder.name : 'Входящие';
  const folderIcon = folder ? (folder.icon || '📁') : '📥';
  
  const folderItems = dbData.items.filter(i => i.folderId === folderId && i.type === 'task');
  const activeTasks = folderItems.filter(i => !i.completed);
  const completedTasks = folderItems.filter(i => i.completed);

  let text = `${folderIcon} <b>ПАПКА: ${escapeHtml(folderName).toUpperCase()}</b>\n────────────────────\n`;
  if (folderItems.length === 0) {
    text += `В этой папке пока нет задач.`;
  } else {
    text += `<b>Активные задачи (${activeTasks.length}):</b>\n`;
    if (activeTasks.length === 0) {
      text += `<i>Нет активных задач</i>\n`;
    } else {
      activeTasks.slice(0, 15).forEach((task, idx) => {
        text += `${idx + 1}. ⬜ <b>${escapeHtml(task.title)}</b>\n`;
        if (task.description) {
          text += `<blockquote expandable>${escapeHtml(task.description)}</blockquote>`;
        }
      });
      if (activeTasks.length > 15) {
        text += `<i>... и еще ${activeTasks.length - 15} задач</i>\n`;
      }
    }

    if (completedTasks.length > 0) {
      text += `\n<b>Выполненные задачи (${completedTasks.length}):</b>\n`;
      completedTasks.slice(0, 10).forEach((task, idx) => {
        text += `${idx + 1}. ✅ <s>${escapeHtml(task.title)}</s>\n`;
      });
      if (completedTasks.length > 10) {
        text += `<i>... и еще ${completedTasks.length - 10} задач</i>\n`;
      }
    }
  }

  const inline_keyboard = [];
  
  // List active tasks as buttons (max 10)
  activeTasks.slice(0, 10).forEach(task => {
    inline_keyboard.push([{
      text: `⬜ ${task.title.substring(0, 30)}${task.title.length > 30 ? '...' : ''}`,
      callback_data: `task_detail:${task.id}`
    }]);
  });

  // Navigation and action buttons
  inline_keyboard.push([
    { text: '➕ Добавить задачу', callback_data: `add_task:${folderId}` }
  ]);
  inline_keyboard.push([
    { text: '⬅️ К папкам', callback_data: 'view_folders' },
    { text: '⬅️ Главное меню', callback_data: 'main_menu' }
  ]);

  await editTelegramMessage(token, chatId, messageId, text, { inline_keyboard });
}

async function handleTaskDetail(chatId, messageId, itemId) {
  const token = dbData.settings.telegram.token;
  const task = dbData.items.find(i => i.id === itemId);
  if (!task) {
    await editTelegramMessage(token, chatId, messageId, `⚠️ Задача не найдена. Она могла быть удалена.`, {
      inline_keyboard: [[{ text: '⬅️ Главное меню', callback_data: 'main_menu' }]]
    });
    return;
  }

  const folder = dbData.folders.find(f => f.id === task.folderId);
  const folderName = folder ? folder.name : 'Входящие';
  const folderIcon = folder ? (folder.icon || '📁') : '📥';
  const statusText = task.completed ? '✅ Выполнено' : '⬜ Активно';

  let text = `📝 <b>ДЕТАЛИ ЗАДАЧИ</b>\n────────────────────\n`;
  text += `• <b>Название:</b> ${escapeHtml(task.title)}\n`;
  if (task.description) {
    text += `\n<b>Описание:</b>\n<blockquote expandable>${escapeHtml(task.description)}</blockquote>\n`;
  }
  text += `• <b>Папка:</b> ${folderIcon} ${escapeHtml(folderName)}\n`;
  text += `• <b>Статус:</b> ${statusText}\n`;
  
  if (task.dateTime) {
    const date = new Date(task.dateTime);
    text += `• <b>Запланировано на:</b> <code>${date.toLocaleDateString()} ${date.toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</code>\n`;
  }
  
  text += `<b>Создано:</b> <code>${new Date(task.createdAt).toLocaleDateString()}</code>\n`;

  const inline_keyboard = [
    [
      { text: task.completed ? '⬜ Восстановить' : '✅ Выполнить', callback_data: `toggle_task:${task.id}` },
      { text: '🗑️ Удалить', callback_data: `delete_task:${task.id}` }
    ],
    [
      { text: `⬅️ Вернуться в папку`, callback_data: `view_folder:${task.folderId}` },
      { text: '⬅️ Главное меню', callback_data: 'main_menu' }
    ]
  ];

  await editTelegramMessage(token, chatId, messageId, text, { inline_keyboard });
}

async function handleToggleTask(chatId, messageId, itemId) {
  const task = dbData.items.find(i => i.id === itemId);
  if (task) {
    task.completed = !task.completed;
    task.updatedAt = new Date().toISOString();
    await saveData();
  }
  await handleTaskDetail(chatId, messageId, itemId);
}

async function handleDeleteTask(chatId, messageId, itemId) {
  const index = dbData.items.findIndex(i => i.id === itemId);
  let folderId = 'inbox';
  if (index !== -1) {
    folderId = dbData.items[index].folderId;
    dbData.items.splice(index, 1);
    await saveData();
  }
  
  const token = dbData.settings.telegram.token;
  await editTelegramMessage(token, chatId, messageId, `🗑️ <b>ЗАДАЧА УДАЛЕНА</b>\n────────────────────\nЗадача успешно удалена из вашей базы данных Planner.`, {
    inline_keyboard: [
      [
        { text: `📂 Вернуться в папку`, callback_data: `view_folder:${folderId}` },
        { text: '⬅️ Главное меню', callback_data: 'main_menu' }
      ]
    ]
  });
}

async function handleAddTaskPrompt(chatId, folderId) {
  const token = dbData.settings.telegram.token;
  const folder = dbData.folders.find(f => f.id === folderId);
  const folderName = folder ? folder.name : 'Входящие';

  const text = `✍️ <b>СОЗДАНИЕ ЗАДАЧИ</b>\n────────────────────\nВведите название задачи для папки <b>"${folderName}"</b> [ID: ${folderId}]:\n\n<i>Отправьте ответным сообщением текст задачи. Первая строка будет названием, а последующие — описанием.</i>`;
  
  await sendTelegramMessage(token, chatId, text, {
    force_reply: true,
    input_field_placeholder: 'Название задачи...'
  });
}

// Clean HTML tag fallback for Telegram if the bot/client doesn't support headers or expandable blockquotes
function cleanHtmlForTelegram(html) {
  if (!html) return '';
  let clean = html;
  
  // Replace headings with bold text + newlines
  clean = clean.replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, '<b>$1</b>\n');
  
  // Replace expandable blockquotes with standard blockquotes
  clean = clean.replace(/<blockquote\s+expandable[^>]*>/gi, '<blockquote>');
  
  return clean;
}

// Send telegram message via client-side fetch
async function sendTelegramMessage(token, chatId, htmlText, replyMarkup = null) {
  try {
    const payload = {
      chat_id: chatId,
      text: htmlText,
      parse_mode: 'HTML'
    };
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    
    if (!res.ok) {
      const errData = await res.json();
      console.warn('Telegram send failed:', errData);
      
      // If it failed due to HTML tags parsing, retry with cleaned markup
      if (errData.description && (
        errData.description.includes("can't parse") || 
        errData.description.includes("Unsupported start tag") || 
        errData.description.includes("unsupported")
      )) {
        console.log('Retrying sending with cleaned HTML...');
        const cleanText = cleanHtmlForTelegram(htmlText);
        const fallbackPayload = {
          chat_id: chatId,
          text: cleanText,
          parse_mode: 'HTML'
        };
        if (replyMarkup) {
          fallbackPayload.reply_markup = replyMarkup;
        }
        const fallbackRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(fallbackPayload)
        });
        return fallbackRes.ok;
      }
    }
    return res.ok;
  } catch (e) {
    console.error('Error sending Telegram message:', e);
    return false;
  }
}

// Edit telegram message text and markup via client-side fetch
async function editTelegramMessage(token, chatId, messageId, htmlText, replyMarkup = null) {
  try {
    const payload = {
      chat_id: chatId,
      message_id: messageId,
      text: htmlText,
      parse_mode: 'HTML'
    };
    if (replyMarkup) {
      payload.reply_markup = replyMarkup;
    }
    const res = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    
    if (!res.ok) {
      const errData = await res.json();
      console.warn('Telegram edit failed:', errData);
      
      // If it failed due to HTML tags parsing, retry with cleaned markup
      if (errData.description && (
        errData.description.includes("can't parse") || 
        errData.description.includes("Unsupported start tag") || 
        errData.description.includes("unsupported")
      )) {
        console.log('Retrying edit with cleaned HTML...');
        const cleanText = cleanHtmlForTelegram(htmlText);
        const fallbackPayload = {
          chat_id: chatId,
          message_id: messageId,
          text: cleanText,
          parse_mode: 'HTML'
        };
        if (replyMarkup) {
          fallbackPayload.reply_markup = replyMarkup;
        }
        const fallbackRes = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(fallbackPayload)
        });
        return fallbackRes.ok;
      }
    }
    return res.ok;
  } catch (e) {
    console.error('Error editing Telegram message:', e);
    return false;
  }
}

// Answer Telegram callback query via client-side fetch
async function answerTelegramCallback(token, callbackQueryId, text = '') {
  try {
    const payload = {
      callback_query_id: callbackQueryId,
      text: text
    };
    const res = await fetch(`https://api.telegram.org/bot${token}/answerCallbackQuery`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });
    return res.ok;
  } catch (e) {
    console.error('Error answering Telegram callback query:', e);
    return false;
  }
}

function stopTelegramBackgroundServices() {
  isMessagePollingActive = false;
  isHandshakePollingActive = false;
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
  }
}

// --- Scheduler & Reminder Agent (Runs every 20s) ---
function startSchedulerTimer() {
  if (schedulerInterval) clearInterval(schedulerInterval);
  schedulerInterval = setInterval(checkSchedulerReminders, 20000);
}

async function checkSchedulerReminders() {
  const tg = dbData.settings.telegram;
  if (!tg.isLinked || !tg.token || !tg.chatId) return;
  
  const now = new Date();
  
  // Format current local hours and minutes (e.g. "09:00")
  const currentLocalTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  const todayStr = getLocalDateString(now);
  
  // 1. Morning Digest (Daily report)
  if (currentLocalTime === tg.tgMorningTime && tg.lastMorningNotifDate !== todayStr) {
    const todayTasks = dbData.items.filter(item => item.type === 'task' && !item.completed && isToday(item.dateTime));
    
    let message = `📅 <b>ВАШ PLANNER НА СЕГОДНЯ</b>\n`;
    message += `<i>${now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</i>\n`;
    message += `────────────────────\n\n`;
    
    if (todayTasks.length === 0) {
      message += `📋 На сегодня не запланировано активных задач. Отличный день, чтобы начать что-то новое!`;
    } else {
      // Group by folderId
      const groups = {};
      todayTasks.forEach(task => {
        if (!groups[task.folderId]) {
          groups[task.folderId] = [];
        }
        groups[task.folderId].push(task);
      });
      
      for (const [folderId, tasks] of Object.entries(groups)) {
        const folder = dbData.folders.find(f => f.id === folderId);
        const folderName = folder ? folder.name : 'Без папки';
        const folderIcon = folder ? (folder.icon + ' ') : '';
        message += `<b>${folderIcon}${escapeHtml(folderName)}:</b>\n`;
        tasks.forEach(task => {
          const timePart = new Date(task.dateTime).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
          message += `• [${timePart}] <b>${escapeHtml(task.title)}</b> <code>(${task.id})</code>\n`;
          if (task.description) {
            message += `<blockquote expandable>${escapeHtml(task.description)}</blockquote>`;
          }
        });
        message += `\n`;
      }
      message = message.trim();
    }
    
    const sent = await sendTelegramMessage(tg.token, tg.chatId, message);
    if (sent) {
      tg.lastMorningNotifDate = todayStr;
      await saveData();
    }
  }
  
  // 2. Evening Report (Daily stats)
  if (currentLocalTime === tg.tgEveningTime && tg.lastEveningNotifDate !== todayStr) {
    const todayItems = dbData.items.filter(item => isToday(item.createdAt));
    
    // Count stats
    const completedTasksCount = dbData.items.filter(item => item.type === 'task' && item.completed && isToday(item.completedAt || item.createdAt)).length;
    const recordsCount = todayItems.filter(item => item.type === 'record').length;
    
    // Count CRM Outcomes set today
    const outcomesCounts = {};
    dbData.items.forEach(item => {
      if (item.outcome && item.outcomeSetAt && isToday(item.outcomeSetAt)) {
        const oObj = dbData.outcomes.find(o => o.id === item.outcome);
        if (oObj) {
          outcomesCounts[oObj.name] = (outcomesCounts[oObj.name] || 0) + 1;
        }
      }
    });
    
    let message = `📊 <b>ИТОГИ ДНЯ</b>\n`;
    message += `<i>${now.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</i>\n`;
    message += `────────────────────\n`;
    message += `• Выполнено задач: <b>${completedTasksCount}</b>\n`;
    message += `• CRM записей: <b>${recordsCount}</b>\n`;
    
    if (Object.keys(outcomesCounts).length > 0) {
      message += `\n<b>Исходы CRM:</b>\n`;
      message += `<blockquote>`;
      for (const [name, count] of Object.entries(outcomesCounts)) {
        message += `• ${name}: <b>${count}</b>\n`;
      }
      message += `</blockquote>`;
    }
    
    const sent = await sendTelegramMessage(tg.token, tg.chatId, message);
    if (sent) {
      tg.lastEveningNotifDate = todayStr;
      await saveData();
    }
  }
  
  // 3. Task Reminders (30 and 5 minutes)
  const activeTasks = dbData.items.filter(item => item.type === 'task' && !item.completed && item.dateTime);
  
  for (const task of activeTasks) {
    const taskDate = new Date(task.dateTime);
    // Difference in minutes
    const diff = Math.round((taskDate - now) / 60000);
    
    const reminderId30 = `${task.id}_30`;
    const reminderId5 = `${task.id}_5`;
    
    // 30 Minutes Reminder
    if (diff <= 30 && diff > 28 && !tg.sentTgReminders.includes(reminderId30)) {
      const message = `⏰ <b>НАПОМИНАНИЕ (30 мин)</b>\n────────────────────\n• <b>Задача:</b> <b>${escapeHtml(task.title)}</b> <code>(${task.id})</code>\n${task.description ? `\n<b>Описание:</b>\n<blockquote expandable>${escapeHtml(task.description)}</blockquote>` : ''}`;
      const sent = await sendTelegramMessage(tg.token, tg.chatId, message);
      if (sent) {
        tg.sentTgReminders.push(reminderId30);
        await saveData();
      }
    }
    
    // 5 Minutes Reminder
    if (diff <= 5 && diff > 3 && !tg.sentTgReminders.includes(reminderId5)) {
      const message = `⏰ <b>НАПОМИНАНИЕ (5 мин)</b>\n────────────────────\n• <b>Задача:</b> <b>${escapeHtml(task.title)}</b> <code>(${task.id})</code>\n${task.description ? `\n<b>Описание:</b>\n<blockquote expandable>${escapeHtml(task.description)}</blockquote>` : ''}`;
      const sent = await sendTelegramMessage(tg.token, tg.chatId, message);
      if (sent) {
        tg.sentTgReminders.push(reminderId5);
        await saveData();
      }
    }
  }
}

// --- Telegram Bot Linking details ---
function updateTelegramUI() {
  const tg = dbData.settings.telegram;
  const navProfileLabel = el.navProfile.querySelector('.nav-label');
  
  if (tg.isLinked && tg.token) {
    el.tgDisconnectedSection.style.display = 'none';
    el.tgConnectedSection.style.display = 'block';
    el.tgLinkedChatId.textContent = tg.chatId;
    el.tgLinkedUsername.textContent = tg.username || '-';
    el.tgMorningTime.value = tg.tgMorningTime || '09:00';
    el.tgEveningTime.value = tg.tgEveningTime || '21:00';
    el.chkTgDbAccess.checked = tg.allowBotDbAccess !== false;
    
    if (tg.username) {
      navProfileLabel.textContent = tg.username.replace(/^@/, '');
    } else {
      navProfileLabel.textContent = 'Профиль Telegram';
    }
  } else {
    el.tgDisconnectedSection.style.display = 'block';
    el.tgConnectedSection.style.display = 'none';
    el.tgTokenInput.value = '';
    el.tgAuthCodeBox.style.display = 'none';
    navProfileLabel.textContent = 'Профиль Telegram';
  }
}

async function handleTelegramConnect() {
  const token = el.tgTokenInput.value.trim();
  if (!token) return;
  
  // Stop existing background polling and scheduler before handshake
  stopTelegramBackgroundServices();
  
  el.tgAuthCodeBox.style.display = 'flex';
  el.tgAuthCode.textContent = '...';
  
  try {
    // 1. getMe verification
    const res = await fetch(`https://api.telegram.org/bot${token}/getMe`);
    const data = await res.json();
    
    if (data.ok && data.result.username) {
      const botUsername = data.result.username;
      const code = Math.floor(100000 + Math.random() * 900000).toString();
      
      el.tgAuthCode.textContent = code;
      el.tgDeepLink.href = `https://t.me/${botUsername}?start=${code}`;
      
      // Start handshake updates listener loop
      startHandshakePolling(token, code, botUsername);
    } else {
      throw new Error(data.description || 'Не удалось авторизовать токен.');
    }
  } catch (err) {
    el.tgAuthCodeBox.style.display = 'none';
    isHandshakePollingActive = false; // Reset handshake polling state
    console.error('Connection error:', err);
    showToast(`Ошибка подключения к боту: ${err.message}`, true);
  }
}

// --- Settings Page Rendering & Configs ---
function renderSettingsView() {
  renderTagsSettings();
  renderOutcomesSettings();
}

// 1. Tags and Subtags Settings Editor
function renderTagsSettings() {
  el.tagsManagerList.innerHTML = '';
  
  if (dbData.tags.length === 0) {
    el.tagsManagerList.innerHTML = '<div style="color: var(--text-dark); padding: 12px; font-size: 0.9rem; font-style: italic; text-align: center;">Нет тегов. Создайте новый с помощью кнопки + выше.</div>';
    return;
  }

  dbData.tags.forEach(tag => {
    const item = document.createElement('div');
    item.className = 'tag-manager-item';
    
    const header = document.createElement('div');
    header.className = 'tag-manager-header';
    
    const meta = document.createElement('div');
    meta.className = 'tag-manager-meta';
    
    const dot = document.createElement('span');
    dot.className = 'tag-color-indicator';
    dot.style.backgroundColor = tag.color;
    
    const name = document.createElement('span');
    name.className = 'tag-manager-name';
    name.textContent = tag.name;
    
    meta.appendChild(dot);
    meta.appendChild(name);
    header.appendChild(meta);
    
    const actions = document.createElement('div');
    actions.className = 'actions-row';
    
    const editBtn = document.createElement('button');
    editBtn.className = 'action-icon-btn';
    editBtn.textContent = '✏️';
    editBtn.addEventListener('click', () => openTagEditModal(tag));
    
    const delBtn = document.createElement('button');
    delBtn.className = 'action-icon-btn';
    delBtn.textContent = '🗑️';
    delBtn.addEventListener('click', () => handleDeleteTag(tag.id));
    
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    header.appendChild(actions);
    item.appendChild(header);
    
    // Subtags section
    const subList = document.createElement('div');
    subList.className = 'subtags-list';
    
    // Sort subtags alphabetically for display
    const sortedSubtags = [...tag.subtags].sort((a, b) => a.localeCompare(b, 'ru'));
    sortedSubtags.forEach(sub => {
      const chip = document.createElement('div');
      chip.className = 'subtag-chip-edit';
      chip.textContent = sub;
      
      const removeSub = document.createElement('button');
      removeSub.className = 'subtag-remove-btn';
      removeSub.textContent = '×';
      removeSub.addEventListener('click', () => handleRemoveSubtag(tag.id, sub));
      
      chip.appendChild(removeSub);
      subList.appendChild(chip);
    });
    
    const addSubBtn = document.createElement('button');
    addSubBtn.className = 'btn-add-subtag';
    addSubBtn.textContent = '+ Подтег';
    addSubBtn.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'text';
      input.placeholder = 'Название...';
      input.style.width = '100px';
      input.style.padding = '2px 8px';
      input.style.fontSize = '0.75rem';
      input.style.borderRadius = '12px';
      input.style.border = '1px solid var(--accent)';
      input.style.background = 'rgba(0,0,0,0.2)';
      input.style.color = 'var(--text-main)';
      input.style.outline = 'none';
      
      const saveSub = () => {
        const val = input.value.trim();
        if (val) {
          if (!tag.subtags.includes(val)) {
            tag.subtags.push(val);
            saveData();
            renderSettingsView();
          } else {
            showToast('Такой подтег уже существует!', true);
            renderSettingsView();
          }
        } else {
          renderSettingsView();
        }
      };
      
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          saveSub();
        } else if (e.key === 'Escape') {
          renderSettingsView();
        }
      });
      
      input.addEventListener('blur', () => {
        saveSub();
      });
      
      addSubBtn.replaceWith(input);
      input.focus();
    });
    
    subList.appendChild(addSubBtn);
    item.appendChild(subList);
    
    el.tagsManagerList.appendChild(item);
  });
}

function openTagEditModal(tag = null) {
  if (tag) {
    el.tagEditId.value = tag.id;
    el.tagNameInput.value = tag.name;
    el.tagModalTitle.textContent = 'Редактировать тег';
  } else {
    el.tagEditId.value = '';
    el.tagNameInput.value = '';
    el.tagModalTitle.textContent = 'Создать тег';
  }
  
  // Render colors selector
  el.tagColorPalette.innerHTML = '';
  PRESET_COLORS.forEach((color, idx) => {
    const dot = document.createElement('div');
    dot.className = 'color-option';
    dot.style.backgroundColor = color;
    dot.setAttribute('data-color', color);
    
    if (tag && tag.color === color) dot.classList.add('selected');
    else if (!tag && idx === 0) dot.classList.add('selected');
    
    dot.addEventListener('click', () => {
      el.tagColorPalette.querySelectorAll('.color-option').forEach(c => c.classList.remove('selected'));
      dot.classList.add('selected');
    });
    el.tagColorPalette.appendChild(dot);
  });
  
  el.modalTagCreate.classList.add('active');
  setTimeout(() => el.tagNameInput.focus(), 150);
}

function handleTagSave() {
  const idVal = el.tagEditId.value;
  const nameVal = el.tagNameInput.value.trim();
  const selectedDot = el.tagColorPalette.querySelector('.color-option.selected');
  const colorVal = selectedDot ? selectedDot.getAttribute('data-color') : '#3b82f6';
  
  if (!nameVal) return;
  
  if (idVal) {
    const tag = dbData.tags.find(t => t.id === idVal);
    if (tag) {
      tag.name = nameVal;
      tag.color = colorVal;
    }
  } else {
    const newTag = {
      id: 'tag_' + Date.now(),
      name: nameVal,
      color: colorVal,
      subtags: []
    };
    dbData.tags.push(newTag);
  }
  
  saveData();
  renderSettingsView();
  el.modalTagCreate.classList.remove('active');
}

async function handleDeleteTag(tagId) {
  if (await showConfirm('Удалить этот тег? Он исчезнет из всех задач/записей.', 'Удаление тега')) {
    dbData.tags = dbData.tags.filter(t => t.id !== tagId);
    
    // Remove references in items
    dbData.items.forEach(item => {
      item.tags = item.tags.filter(t => t !== tagId);
    });
    
    saveData();
    renderSettingsView();
  }
}



function handleRemoveSubtag(tagId, subName) {
  const tag = dbData.tags.find(t => t.id === tagId);
  if (tag) {
    tag.subtags = tag.subtags.filter(s => s !== subName);
    
    // Clean up items referencing this subtag
    dbData.items.forEach(item => {
      item.subtags = item.subtags.filter(s => s !== subName);
    });
    
    saveData();
    renderSettingsView();
  }
}

// 2. Outcomes Settings Editor
function renderOutcomesSettings() {
  el.outcomesManagerList.innerHTML = '';
  
  if (dbData.outcomes.length === 0) {
    el.outcomesManagerList.innerHTML = '<div style="color: var(--text-dark); padding: 12px; font-size: 0.9rem; font-style: italic; text-align: center;">Нет исходов. Создайте новый с помощью кнопки + выше.</div>';
    return;
  }

  dbData.outcomes.forEach(outcome => {
    const item = document.createElement('div');
    item.className = 'outcome-manager-item';
    
    const meta = document.createElement('div');
    meta.className = 'tag-manager-meta';
    
    const dot = document.createElement('span');
    dot.className = 'tag-color-indicator';
    dot.style.backgroundColor = outcome.color;
    
    const name = document.createElement('span');
    name.className = 'tag-manager-name';
    name.textContent = outcome.name;
    
    meta.appendChild(dot);
    meta.appendChild(name);
    item.appendChild(meta);
    
    const actions = document.createElement('div');
    actions.className = 'actions-row';
    
    const editBtn = document.createElement('button');
    editBtn.className = 'action-icon-btn';
    editBtn.textContent = '✏️';
    editBtn.addEventListener('click', () => openOutcomeEditModal(outcome));
    
    const delBtn = document.createElement('button');
    delBtn.className = 'action-icon-btn';
    delBtn.textContent = '🗑️';
    delBtn.addEventListener('click', () => handleDeleteOutcome(outcome.id));
    
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);
    item.appendChild(actions);
    
    el.outcomesManagerList.appendChild(item);
  });
}

function openOutcomeEditModal(outcome = null) {
  if (outcome) {
    el.outcomeEditId.value = outcome.id;
    el.outcomeNameInput.value = outcome.name;
    el.outcomeModalTitle.textContent = 'Редактировать исход';
  } else {
    el.outcomeEditId.value = '';
    el.outcomeNameInput.value = '';
    el.outcomeModalTitle.textContent = 'Создать исход';
  }
  
  // Render colors selector
  el.outcomeColorPalette.innerHTML = '';
  PRESET_COLORS.forEach((color, idx) => {
    const dot = document.createElement('div');
    dot.className = 'color-option';
    dot.style.backgroundColor = color;
    dot.setAttribute('data-color', color);
    
    if (outcome && outcome.color === color) dot.classList.add('selected');
    else if (!outcome && idx === 0) dot.classList.add('selected');
    
    dot.addEventListener('click', () => {
      el.outcomeColorPalette.querySelectorAll('.color-option').forEach(c => c.classList.remove('selected'));
      dot.classList.add('selected');
    });
    el.outcomeColorPalette.appendChild(dot);
  });
  
  el.modalOutcome.classList.add('active');
  setTimeout(() => el.outcomeNameInput.focus(), 150);
}

function handleOutcomeSave() {
  const idVal = el.outcomeEditId.value;
  const nameVal = el.outcomeNameInput.value.trim();
  const selectedDot = el.outcomeColorPalette.querySelector('.color-option.selected');
  const colorVal = selectedDot ? selectedDot.getAttribute('data-color') : '#3b82f6';
  
  if (!nameVal) return;
  
  if (idVal) {
    const outcome = dbData.outcomes.find(o => o.id === idVal);
    if (outcome) {
      outcome.name = nameVal;
      outcome.color = colorVal;
    }
  } else {
    const newOutcome = {
      id: 'outcome_' + Date.now(),
      name: nameVal,
      color: colorVal
    };
    dbData.outcomes.push(newOutcome);
  }
  
  saveData();
  renderSettingsView();
  el.modalOutcome.classList.remove('active');
}

async function handleDeleteOutcome(outcomeId) {
  if (await showConfirm('Удалить этот исход?', 'Удаление исхода')) {
    dbData.outcomes = dbData.outcomes.filter(o => o.id !== outcomeId);
    
    // Remove reference in items
    dbData.items.forEach(item => {
      if (item.outcome === outcomeId) item.outcome = null;
    });
    
    saveData();
    renderSettingsView();
  }
}

// 3. Hotkeys settings handler
async function handleSaveGlobalShortcut() {
  const str = el.bindGlobal.value.trim();
  if (str) {
    dbData.settings.keybindings.globalShortcut = str;
    const success = await window.api.settings.updateGlobalShortcut(str);
    if (success) {
      showToast(`Глобальный шорткат обновлен на ${str}`);
      saveData();
    }
  }
}

// --- Dynamic Shortcut Matching Helpers ---
function matchShortcut(e, shortcutString) {
  if (!shortcutString) return false;
  const parts = shortcutString.split('+');
  const key = parts[parts.length - 1].toUpperCase();
  
  const hasCtrl = parts.includes('Ctrl');
  const hasShift = parts.includes('Shift');
  const hasAlt = parts.includes('Alt');
  
  let eventKey = e.key;
  if (eventKey === ' ') eventKey = 'Space';
  eventKey = eventKey.toUpperCase();
  
  return (e.ctrlKey === hasCtrl) && 
         (e.shiftKey === hasShift) && 
         (e.altKey === hasAlt) && 
         (eventKey === key);
}

function setupShortcutCapturer(inputEl) {
  inputEl.addEventListener('keydown', (e) => {
    e.preventDefault();
    if (['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return;
    
    const parts = [];
    if (e.ctrlKey) parts.push('Ctrl');
    if (e.shiftKey) parts.push('Shift');
    if (e.altKey) parts.push('Alt');
    
    let keyName = e.key;
    if (keyName === ' ') keyName = 'Space';
    if (keyName.length === 1) keyName = keyName.toUpperCase();
    
    parts.push(keyName);
    inputEl.value = parts.join('+');
  });
}

// --- Key Event Listeners Setup ---
function setupEventListeners() {
  // Titlebar controls
  el.btnMinimize.addEventListener('click', () => window.api.system.minimize());
  el.btnClose.addEventListener('click', () => window.api.system.close());
  
  // Navigation
  el.navEditor.addEventListener('click', () => switchView('editor'));
  el.navBoard.addEventListener('click', () => switchView('board'));
  el.navProfile.addEventListener('click', () => switchView('profile'));
  el.navSettings.addEventListener('click', () => switchView('settings'));
  el.btnAddFolder.addEventListener('click', () => openFolderCreateModal());
  el.btnDeleteFolder.addEventListener('click', () => handleDeleteFolder(activeFolderId));

  // View Detail Modal Actions
  const viewModal = document.getElementById('modal-view-detail');
  const viewCloseBtn = document.getElementById('view-modal-close');
  const viewCloseBtn2 = document.getElementById('view-modal-close-btn');
  const viewEditBtn = document.getElementById('view-modal-edit-btn');
  const viewDeleteBtn = document.getElementById('view-modal-delete-btn');

  if (viewCloseBtn) viewCloseBtn.addEventListener('click', () => viewModal.classList.remove('active'));
  if (viewCloseBtn2) viewCloseBtn2.addEventListener('click', () => viewModal.classList.remove('active'));
  if (viewEditBtn) {
    viewEditBtn.addEventListener('click', () => {
      viewModal.classList.remove('active');
      if (currentViewItem) openDetailModal(currentViewItem);
    });
  }
  if (viewDeleteBtn) {
    viewDeleteBtn.addEventListener('click', async () => {
      if (currentViewItem) {
        const confirm = await showConfirm('Вы уверены, что хотите удалить эту задачу?', 'Удалить задачу');
        if (confirm) {
          viewModal.classList.remove('active');
          await handleDeleteItem(currentViewItem.id);
        }
      }
    });
  }
  
  const btnBoardAddCol = document.getElementById('btn-board-add-column');
  if (btnBoardAddCol) {
    btnBoardAddCol.addEventListener('click', handleBoardAddColumn);
  }
  
  // Editor Key Binding Routines
  el.editorTitle.addEventListener('keydown', (e) => {
    const newlineBind = dbData.settings.keybindings.newline;
    const saveBind = dbData.settings.keybindings.save;
    
    if (matchShortcut(e, newlineBind)) {
      e.preventDefault();
      el.editorDescription.style.display = 'block';
      el.editorDescription.focus();
    } else if (matchShortcut(e, saveBind)) {
      e.preventDefault();
      openQuickFolderModal();
    } else if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      openDetailModal();
    }
  });

  el.editorDescription.addEventListener('keydown', (e) => {
    const saveBind = dbData.settings.keybindings.save;
    
    if (matchShortcut(e, saveBind)) {
      e.preventDefault();
      openQuickFolderModal();
    } else if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      openDetailModal();
    } else if (e.key === 'Backspace' && el.editorDescription.value.trim() === '') {
      e.preventDefault();
      el.editorDescription.value = '';
      el.editorDescription.style.display = 'none';
      el.editorTitle.focus();
    }
  });
  
  // Detail Modal Actions
  el.modalClose.addEventListener('click', () => el.modalDetail.classList.remove('active'));
  el.modalCancelBtn.addEventListener('click', () => el.modalDetail.classList.remove('active'));
  el.modalSaveBtn.addEventListener('click', handleModalSave);
  
  // Date quick buttons inside details modal
  document.querySelectorAll('.date-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const type = btn.getAttribute('data-time');
      const now = new Date();
      
      document.querySelectorAll('.date-btn').forEach(b => b.classList.remove('active'));
      
      const toLocalISO = (date) => {
        const tzOffset = date.getTimezoneOffset() * 60000;
        return new Date(date.getTime() - tzOffset).toISOString().slice(0, 16);
      };
      
      if (type === 'today') {
        now.setHours(18, 0, 0, 0); // Default to today at 18:00
        el.modalDatetimeInput.value = toLocalISO(now);
        btn.classList.add('active');
      } else if (type === 'tomorrow') {
        now.setDate(now.getDate() + 1);
        now.setHours(12, 0, 0, 0); // Default to tomorrow at 12:00
        el.modalDatetimeInput.value = toLocalISO(now);
        btn.classList.add('active');
      } else if (type === 'hour') {
        now.setHours(now.getHours() + 1);
        el.modalDatetimeInput.value = toLocalISO(now);
        btn.classList.add('active');
      }
      updateModalTypeHint();
    });
  });
  
  el.btnDateClear.addEventListener('click', () => {
    el.modalDatetimeInput.value = '';
    document.querySelectorAll('.date-btn').forEach(b => b.classList.remove('active'));
    updateModalTypeHint();
  });
  
  el.modalDatetimeInput.addEventListener('change', () => {
    document.querySelectorAll('.date-btn').forEach(b => b.classList.remove('active'));
    updateModalTypeHint();
  });
  
  // Folder modal
  el.modalFolderClose.addEventListener('click', () => el.modalFolder.classList.remove('active'));
  el.modalFolderCancel.addEventListener('click', () => el.modalFolder.classList.remove('active'));
  el.modalFolderSave.addEventListener('click', handleFolderSave);
  
  // Toggle emoji picker popup
  el.btnEmojiPicker.addEventListener('click', (e) => {
    e.stopPropagation();
    const isActive = el.emojiPickerPopup.classList.toggle('active');
    if (isActive) {
      setTimeout(() => el.customEmojiInput.focus(), 50);
    }
  });

  // Handle custom emoji typing
  el.customEmojiInput.addEventListener('input', () => {
    const val = el.customEmojiInput.value.trim();
    if (val) {
      el.folderIconInput.value = val;
      el.btnEmojiPicker.textContent = val;
    } else {
      el.folderIconInput.value = '📁';
      el.btnEmojiPicker.textContent = '📁';
    }
  });

  // Handle emoji selection
  el.emojiPickerPopup.querySelectorAll('.emoji-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const emoji = item.textContent;
      el.folderIconInput.value = emoji;
      el.btnEmojiPicker.textContent = emoji;
      el.customEmojiInput.value = ''; // Clear custom input since preset was chosen
      el.emojiPickerPopup.classList.remove('active');
    });
  });

  // Close emoji picker if clicked outside
  document.addEventListener('click', (e) => {
    if (el.emojiPickerPopup.classList.contains('active') && !e.target.closest('.emoji-selector-container')) {
      el.emojiPickerPopup.classList.remove('active');
    }
  });
  
  // Tag Modal
  el.modalTagClose.addEventListener('click', () => el.modalTagCreate.classList.remove('active'));
  el.modalTagCancel.addEventListener('click', () => el.modalTagCreate.classList.remove('active'));
  el.modalTagSave.addEventListener('click', handleTagSave);
  el.btnAddTag.addEventListener('click', () => openTagEditModal());
  
  // Outcome Modal
  el.modalOutcomeClose.addEventListener('click', () => el.modalOutcome.classList.remove('active'));
  el.modalOutcomeCancel.addEventListener('click', () => el.modalOutcome.classList.remove('active'));
  el.modalOutcomeSave.addEventListener('click', handleOutcomeSave);
  el.btnAddOutcome.addEventListener('click', () => openOutcomeEditModal());
  
  // Quick Outcome Modal
  el.modalQuickOutcomeClose.addEventListener('click', () => el.modalQuickOutcome.classList.remove('active'));
  el.btnQuickOutcomeClear.addEventListener('click', () => {
    const itemId = el.quickOutcomeItemId.value;
    assignOutcomeToItem(itemId, null);
    el.modalQuickOutcome.classList.remove('active');
  });

  // Quick Folder Modal Close
  el.modalQuickFolderClose.addEventListener('click', closeQuickFolderModal);
  
  // Keybindings shortcut capturers
  setupShortcutCapturer(el.bindNewline);
  setupShortcutCapturer(el.bindSave);
  setupShortcutCapturer(el.bindGlobal);

  // Keybindings save click actions
  el.btnSaveNewline.addEventListener('click', () => {
    const str = el.bindNewline.value.trim();
    if (str) {
      dbData.settings.keybindings.newline = str;
      el.badgeNewline.textContent = str;
      saveData();
      showToast(`Шорткат переноса строки изменен на: ${str}`);
    }
  });

  el.btnSaveSave.addEventListener('click', () => {
    const str = el.bindSave.value.trim();
    if (str) {
      dbData.settings.keybindings.save = str;
      saveData();
      showToast(`Шорткат быстрого сохранения изменен на: ${str}`);
    }
  });
  
  el.btnSaveGlobalShortcut.addEventListener('click', handleSaveGlobalShortcut);
  
  // Autostart startup setting
  el.chkAutostart.addEventListener('change', () => {
    const enable = el.chkAutostart.checked;
    dbData.settings.system.runOnStartup = enable;
    window.api.settings.setAutoLaunch(enable);
    saveData();
  });
  
  // Hide to tray setting
  el.chkHideToTray.addEventListener('change', () => {
    dbData.settings.system.hideToTray = el.chkHideToTray.checked;
    saveData();
  });

  // API Enabled setting
  el.chkApiEnabled.addEventListener('change', () => {
    dbData.settings.system.apiEnabled = el.chkApiEnabled.checked;
    saveData();
    setTimeout(updateApiStatusUI, 500);
  });

  // API Port setting
  el.inputApiPort.addEventListener('change', () => {
    let port = parseInt(el.inputApiPort.value, 10);
    if (isNaN(port) || port < 1024 || port > 65535) {
      port = 5050;
      el.inputApiPort.value = port;
    }
    dbData.settings.system.apiPort = port;
    saveData();
    setTimeout(updateApiStatusUI, 500);
  });

  // Copy API Token
  el.btnCopyApiToken.addEventListener('click', async () => {
    const token = el.inputApiToken.value;
    if (token) {
      await window.api.system.writeToClipboard(token);
      showToast('API токен скопирован в буфер обмена!');
    }
  });

  // Download Extension files
  el.btnDownloadExtension.addEventListener('click', async () => {
    const res = await window.api.system.exportExtension();
    if (res.success) {
      showToast(`Расширение сохранено в: ${res.path}`);
    } else if (res.error !== 'Cancelled') {
      showToast(`Ошибка сохранения: ${res.error}`, true);
    }
  });

  
  // DB Export & Import actions
  el.btnExportDb.addEventListener('click', async () => {
    const destPath = await window.api.system.selectExportPath();
    if (destPath) {
      const res = await window.api.database.export(destPath);
      if (res.success) {
        showToast('Резервная копия БД успешно экспортирована!');
      } else {
        showToast(`Ошибка экспорта: ${res.error}`, true);
      }
    }
  });
  
  el.btnImportDb.addEventListener('click', async () => {
    const srcPath = await window.api.system.selectImportPath();
    if (srcPath) {
      if (await showConfirm('Внимание! Импорт перезапишет текущую базу данных. Вы хотите продолжить?', 'Импорт базы данных')) {
        const res = await window.api.database.import(srcPath);
        if (res.success) {
          showToast('База данных успешно импортирована!');
          await loadData();
          if (activeView === 'folder' && activeFolderId) {
            renderFolderView(activeFolderId);
          }
        } else {
          showToast(`Ошибка импорта: ${res.error}`, true);
        }
      }
    }
  });
  
  // Telegram Bot connections
  el.btnTgConnect.addEventListener('click', handleTelegramConnect);
  
  el.tgAuthCode.addEventListener('click', () => {
    const code = el.tgAuthCode.textContent;
    if (code && code !== '------' && code !== '...') {
      copyTextToClipboard(code, el.tgAuthCode.parentElement);
    }
  });

  el.btnTgTest.addEventListener('click', async () => {
    const token = dbData.settings.telegram.token;
    const chatId = dbData.settings.telegram.chatId;
    const username = dbData.settings.telegram.username || 'пользователь';
    
    if (token && chatId) {
      const sent = await sendTelegramMessage(token, chatId, `🔔 <b>ДИАГНОСТИКА СВЯЗИ</b>\n────────────────────\n• Статус: <b>Активен ✅</b>\n• Время на сервере: <code>${new Date().toLocaleTimeString()}</code>\n• Версия Planner: <code>1.0.0</code>\n\n<b>Тест пройден успешно!</b>`);
      if (sent) {
        showToast('Тестовое сообщение успешно отправлено!');
      } else {
        showToast('Ошибка при отправке тестового сообщения.', true);
      }
    } else {
      showToast('Ошибка: Telegram-бот еще не подключен.', true);
    }
  });

  el.btnTgUnlink.addEventListener('click', async () => {
    if (await showConfirm('Вы уверены, что хотите отключить Telegram-бота?', 'Отключение Telegram-бота')) {
      stopTelegramBackgroundServices();
      dbData.settings.telegram.isLinked = false;
      dbData.settings.telegram.token = '';
      dbData.settings.telegram.chatId = '';
      dbData.settings.telegram.username = '';
      dbData.settings.telegram.lastUpdateId = 0; // Reset
      await saveData();
      updateTelegramUI();
    }
  });

  // Watch time settings in profile for morning & evening notifications
  el.tgMorningTime.addEventListener('change', async () => {
    dbData.settings.telegram.tgMorningTime = el.tgMorningTime.value;
    await saveData();
  });

  el.tgEveningTime.addEventListener('change', async () => {
    dbData.settings.telegram.tgEveningTime = el.tgEveningTime.value;
    await saveData();
  });

  el.chkTgDbAccess.addEventListener('change', async () => {
    dbData.settings.telegram.allowBotDbAccess = el.chkTgDbAccess.checked;
    await saveData();
  });
  
  // Track last focused input element globally
  document.addEventListener('focusin', (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) {
      lastFocusedInput = e.target;
    }
  });

  // Intercept all links to open in the system default browser
  document.addEventListener('click', (e) => {
    const link = e.target.closest('a');
    if (link && link.href && (link.href.startsWith('http://') || link.href.startsWith('https://'))) {
      e.preventDefault();
      window.api.system.openExternal(link.href);
    }
  });

  // Global Hotkey triggered callback
  window.api.events.onShortcutPressed((clipText) => {
    switchView('editor');
    el.editorTitle.focus();
    
    // Automatically paste text from clipboard if there is any
    if (clipText && clipText.trim()) {
      el.editorTitle.value = clipText.trim();
      el.editorDescription.value = '';
      el.editorDescription.style.display = 'none';
    }
  });

  // Global window focused event callback to restore cursor focus
  window.api.events.onWindowFocused(() => {
    // If there is a last focused input that is still visible and connected to DOM, restore it
    if (lastFocusedInput && document.body.contains(lastFocusedInput) && lastFocusedInput.offsetParent !== null) {
      lastFocusedInput.focus();
      return;
    }

    const activeModal = document.querySelector('.modal-overlay.active');
    if (activeModal) {
      const firstInput = activeModal.querySelector('input:not([readonly]), textarea, select');
      if (firstInput) {
        firstInput.focus();
        return;
      }
    }
    if (activeView === 'editor') {
      el.editorTitle.focus();
    }
  });

  // Focus recovery on neutral document click
  document.body.addEventListener('click', (e) => {
    if (activeView === 'editor' && 
        e.target !== el.editorTitle && 
        e.target !== el.editorDescription && 
        e.target.tagName !== 'INPUT' && 
        e.target.tagName !== 'TEXTAREA' && 
        e.target.tagName !== 'BUTTON' && 
        e.target.tagName !== 'SELECT' && 
        e.target.tagName !== 'A' &&
        !e.target.closest('.item-card') && // Don't steal copy focus
        !document.querySelector('.modal-overlay.active')) {
      
      const selection = window.getSelection().toString();
      if (!selection) {
        el.editorTitle.focus();
      }
    }
  });

  // Setup Desktop Search
  setupTodaySearchAndFilters();
  setupFolderSearchAndFilters();

  // Modal overlays click-to-dismiss setup
  const setupOverlayClose = (overlayEl) => {
    if (!overlayEl) return;
    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) {
        overlayEl.classList.remove('active');
      }
    });
  };
  setupOverlayClose(el.modalDetail);
  setupOverlayClose(el.modalFolder);
  setupOverlayClose(el.modalTagCreate);
  setupOverlayClose(el.modalOutcome);
  setupOverlayClose(el.modalQuickOutcome);
  setupOverlayClose(el.modalQuickFolder);

  // Toggle User Guide Card
  const btnToggleGuide = document.getElementById('btn-toggle-guide');
  const guideContent = document.getElementById('guide-content');
  const guideToggleIcon = document.getElementById('guide-toggle-icon');

  if (btnToggleGuide && guideContent && guideToggleIcon) {
    btnToggleGuide.addEventListener('click', () => {
      const isHidden = guideContent.style.display === 'none';
      guideContent.style.display = isHidden ? 'flex' : 'none';
      guideToggleIcon.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
    });
  }
}

// --- Custom Context Menu Logic ---
function wrapSelection(inputElement, wrapBefore, wrapAfter = wrapBefore) {
  const start = inputElement.selectionStart;
  const end = inputElement.selectionEnd;
  const text = inputElement.value;
  const selectedText = text.substring(start, end);
  
  const newText = text.substring(0, start) + wrapBefore + selectedText + wrapAfter + text.substring(end);
  inputElement.value = newText;
  
  // Restore selection / focus
  inputElement.focus();
  const newStart = start + wrapBefore.length;
  const newEnd = newStart + selectedText.length;
  inputElement.setSelectionRange(newStart, newEnd);
  
  // Trigger input event to update database state
  inputElement.dispatchEvent(new Event('input'));
}

function initContextMenu() {
  const menu = el.customContextMenu;
  const list = el.contextMenuList;
  
  document.addEventListener('contextmenu', (e) => {
    // Determine the context target
    const folderBtn = e.target.closest('.nav-folder-btn');
    const itemCard = e.target.closest('.item-card');
    const textInput = e.target.closest('input[type="text"], textarea');
    
    // If not clicked on folders, cards, or inputs, let default browser menu run or just close ours
    if (!folderBtn && !itemCard && !textInput) {
      menu.style.display = 'none';
      return;
    }
    
    e.preventDefault();
    list.innerHTML = '';
    
    // Calculate display position
    let x = e.pageX;
    let y = e.pageY;
    
    // Prevent menu overflowing the viewport edges
    const menuWidth = 170;
    const menuHeight = 250;
    if (x + menuWidth > window.innerWidth) x = window.innerWidth - menuWidth - 10;
    if (y + menuHeight > window.innerHeight) y = window.innerHeight - menuHeight - 10;
    
    menu.style.left = `${x}px`;
    menu.style.top = `${y}px`;
    
    if (folderBtn) {
      const folderId = folderBtn.getAttribute('data-id');
      
      const editOpt = document.createElement('li');
      editOpt.className = 'context-menu-item';
      editOpt.innerHTML = '✏️ Редактировать';
      editOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        openFolderCreateModal(folderId);
      });
      
      const delOpt = document.createElement('li');
      delOpt.className = 'context-menu-item';
      delOpt.style.color = 'var(--danger)';
      delOpt.innerHTML = '🗑️ Удалить';
      delOpt.addEventListener('click', async () => {
        menu.style.display = 'none';
        await handleDeleteFolder(folderId);
      });
      
      list.appendChild(editOpt);
      list.appendChild(delOpt);
      
    } else if (itemCard) {
      const itemId = itemCard.getAttribute('data-id');
      const item = dbData.items.find(i => i.id === itemId);
      
      const editOpt = document.createElement('li');
      editOpt.className = 'context-menu-item';
      editOpt.innerHTML = '✏️ Редактировать';
      editOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        openDetailModal(item);
      });
      
      const delOpt = document.createElement('li');
      delOpt.className = 'context-menu-item';
      delOpt.style.color = 'var(--danger)';
      delOpt.innerHTML = '🗑️ Удалить';
      delOpt.addEventListener('click', async () => {
        menu.style.display = 'none';
        await handleDeleteItem(itemId);
      });
      
      list.appendChild(editOpt);
      list.appendChild(delOpt);
      
    } else if (textInput) {
      // Check if text is selected
      const hasSelection = textInput.selectionStart !== textInput.selectionEnd;
      
      // Formatting options (only if we have selection)
      const boldOpt = document.createElement('li');
      boldOpt.className = `context-menu-item ${!hasSelection ? 'disabled' : ''}`;
      boldOpt.style.opacity = hasSelection ? '1' : '0.4';
      boldOpt.style.pointerEvents = hasSelection ? 'auto' : 'none';
      boldOpt.innerHTML = '<b>Ж</b> Жирный';
      boldOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        wrapSelection(textInput, '**');
      });
      
      const italicOpt = document.createElement('li');
      italicOpt.className = `context-menu-item ${!hasSelection ? 'disabled' : ''}`;
      italicOpt.style.opacity = hasSelection ? '1' : '0.4';
      italicOpt.style.pointerEvents = hasSelection ? 'auto' : 'none';
      italicOpt.innerHTML = '<i>К</i> Курсив';
      italicOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        wrapSelection(textInput, '*');
      });

      const highlightOpt = document.createElement('li');
      highlightOpt.className = `context-menu-item ${!hasSelection ? 'disabled' : ''}`;
      highlightOpt.style.opacity = hasSelection ? '1' : '0.4';
      highlightOpt.style.pointerEvents = hasSelection ? 'auto' : 'none';
      highlightOpt.innerHTML = '🖍️ Маркер';
      highlightOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        wrapSelection(textInput, '==');
      });

      const codeOpt = document.createElement('li');
      codeOpt.className = `context-menu-item ${!hasSelection ? 'disabled' : ''}`;
      codeOpt.style.opacity = hasSelection ? '1' : '0.4';
      codeOpt.style.pointerEvents = hasSelection ? 'auto' : 'none';
      codeOpt.innerHTML = '<code>Код</code>';
      codeOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        wrapSelection(textInput, '`');
      });

      const divider = document.createElement('div');
      divider.className = 'context-menu-divider';

      const cutOpt = document.createElement('li');
      cutOpt.className = `context-menu-item ${!hasSelection ? 'disabled' : ''}`;
      cutOpt.style.opacity = hasSelection ? '1' : '0.4';
      cutOpt.style.pointerEvents = hasSelection ? 'auto' : 'none';
      cutOpt.innerHTML = '✂️ Вырезать';
      cutOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        textInput.focus();
        document.execCommand('cut');
      });

      const copyOpt = document.createElement('li');
      copyOpt.className = `context-menu-item ${!hasSelection ? 'disabled' : ''}`;
      copyOpt.style.opacity = hasSelection ? '1' : '0.4';
      copyOpt.style.pointerEvents = hasSelection ? 'auto' : 'none';
      copyOpt.innerHTML = '📋 Копировать';
      copyOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        textInput.focus();
        document.execCommand('copy');
      });

      const pasteOpt = document.createElement('li');
      pasteOpt.className = 'context-menu-item';
      pasteOpt.innerHTML = '📥 Вставить';
      pasteOpt.addEventListener('click', () => {
        menu.style.display = 'none';
        textInput.focus();
        document.execCommand('paste');
      });

      list.appendChild(boldOpt);
      list.appendChild(italicOpt);
      list.appendChild(highlightOpt);
      list.appendChild(codeOpt);
      list.appendChild(divider);
      list.appendChild(cutOpt);
      list.appendChild(copyOpt);
      list.appendChild(pasteOpt);
    }
    
    menu.style.display = 'block';
  });
  
  // Close menu on click away
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#custom-context-menu')) {
      menu.style.display = 'none';
    }
  });
  
  // Close menu on scroll or keydown
  window.addEventListener('scroll', () => {
    menu.style.display = 'none';
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      menu.style.display = 'none';
    }
  });
}

async function updateApiStatusUI() {
  if (!el.apiStatusText) return;
  const address = await window.api.settings.getLocalServerAddress();
  if (address && address !== 'offline') {
    el.apiStatusText.textContent = `● Активен на ${address}`;
    el.apiStatusText.style.color = '#10b981'; // Green
  } else {
    el.apiStatusText.textContent = `○ Выключен`;
    el.apiStatusText.style.color = '#ef4444'; // Red
  }
}

// --- Kanban Board rendering logic ---
function renderBoardView() {
  if (!el.boardContainer) return;
  el.boardContainer.innerHTML = '';

  const columns = dbData.boardColumns || [];
  
  columns.forEach((col, colIndex) => {
    const columnDiv = document.createElement('div');
    columnDiv.className = 'board-column';
    columnDiv.setAttribute('data-id', col.id);

    // Column Header
    const header = document.createElement('div');
    header.className = 'board-column-header';

    // Color indicator
    const colorIndicator = document.createElement('div');
    colorIndicator.className = 'column-color-indicator';
    colorIndicator.style.backgroundColor = col.color || '#3b82f6';
    header.appendChild(colorIndicator);

    // Color selection popover
    const popover = document.createElement('div');
    popover.className = 'column-color-popover';
    PRESET_COLORS.forEach(color => {
      const option = document.createElement('div');
      option.className = 'color-popover-option';
      option.style.backgroundColor = color;
      option.addEventListener('click', async (e) => {
        e.stopPropagation();
        col.color = color;
        popover.classList.remove('active');
        await saveData();
      });
      popover.appendChild(option);
    });
    header.appendChild(popover);

    colorIndicator.addEventListener('click', (e) => {
      e.stopPropagation();
      // Close other popovers first
      document.querySelectorAll('.column-color-popover').forEach(p => {
        if (p !== popover) p.classList.remove('active');
      });
      popover.classList.toggle('active');
    });

    // Title Input
    const titleInput = document.createElement('input');
    titleInput.type = 'text';
    titleInput.className = 'column-title-input';
    titleInput.value = col.name;
    titleInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        titleInput.blur();
      }
    });
    titleInput.addEventListener('change', async () => {
      const val = titleInput.value.trim();
      if (val) {
        col.name = val;
        await saveData();
      } else {
        titleInput.value = col.name;
      }
    });
    header.appendChild(titleInput);

    const firstColId = columns[0]?.id || 'col1';
    const lastColId = columns[columns.length - 1]?.id || 'col4';
    const isLastCol = colIndex === columns.length - 1;

    // Task Count
    const columnTasks = dbData.items.filter(item => {
      const isTaskOrHasCol = item.type === 'task' || item.columnId;
      if (!isTaskOrHasCol) return false;
      
      const itemColId = item.columnId || firstColId;
      
      if (isLastCol) {
        const completedToday = item.completed && isToday(item.completedAt || item.updatedAt || item.createdAt);
        const inThisColAndUncompleted = (itemColId === col.id && !item.completed);
        return completedToday || inThisColAndUncompleted;
      } else {
        return itemColId === col.id && !item.completed;
      }
    });

    const countBadge = document.createElement('span');
    countBadge.className = 'column-task-count';
    countBadge.textContent = columnTasks.length;
    header.appendChild(countBadge);

    // Delete Button (only if columns > 1)
    if (columns.length > 1) {
      const actions = document.createElement('div');
      actions.className = 'column-header-actions';
      const deleteBtn = document.createElement('button');
      deleteBtn.className = 'column-delete-btn';
      deleteBtn.innerHTML = '🗑️';
      deleteBtn.title = 'Удалить колонку';
      deleteBtn.addEventListener('click', () => handleBoardDeleteColumn(col.id));
      actions.appendChild(deleteBtn);
      header.appendChild(actions);
    }

    columnDiv.appendChild(header);

    // Column Tasks Container
    const tasksContainer = document.createElement('div');
    tasksContainer.className = 'board-column-tasks';
    tasksContainer.setAttribute('data-col-id', col.id);

    columnTasks.forEach(task => {
      const card = createBoardItemCard(task);
      card.draggable = true;
      card.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', task.id);
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', () => {
        card.classList.remove('dragging');
      });
      tasksContainer.appendChild(card);
    });

    // Drag-over logic for reordering & moving
    tasksContainer.addEventListener('dragover', (e) => {
      e.preventDefault();
      const draggingCard = document.querySelector('.dragging');
      if (!draggingCard) return;
      
      const afterElement = getDragAfterElement(tasksContainer, e.clientY);
      if (afterElement == null) {
        tasksContainer.appendChild(draggingCard);
      } else {
        tasksContainer.insertBefore(draggingCard, afterElement);
      }
      tasksContainer.classList.add('drag-over');
    });

    tasksContainer.addEventListener('dragleave', () => {
      tasksContainer.classList.remove('drag-over');
    });

    tasksContainer.addEventListener('drop', async (e) => {
      e.preventDefault();
      tasksContainer.classList.remove('drag-over');
      const itemId = e.dataTransfer.getData('text/plain');
      const item = dbData.items.find(i => i.id === itemId);
      if (item) {
        item.columnId = col.id;
        
        // Auto-complete task if dropped in the last column
        item.completed = isLastCol;
        if (isLastCol) {
          item.completedAt = new Date().toISOString();
        } else {
          item.completedAt = null;
        }

        // Persist new ordering
        const cards = [...tasksContainer.querySelectorAll('.item-card')];
        const newOrderIds = cards.map(c => c.getAttribute('data-id'));
        
        const otherItems = dbData.items.filter(i => {
          const cId = i.columnId || (dbData.boardColumns && dbData.boardColumns[0] && dbData.boardColumns[0].id);
          return (i.type !== 'task' && !i.columnId) || cId !== col.id;
        });

        const currentColumnItems = dbData.items.filter(i => {
          const cId = i.columnId || (dbData.boardColumns && dbData.boardColumns[0] && dbData.boardColumns[0].id);
          return (i.type === 'task' || i.columnId) && cId === col.id;
        });

        currentColumnItems.sort((a, b) => newOrderIds.indexOf(a.id) - newOrderIds.indexOf(b.id));

        dbData.items = [...otherItems, ...currentColumnItems];

        await saveData();
      }
    });

    columnDiv.appendChild(tasksContainer);

    // "+ Добавить задачу" button at the bottom
    const addTaskBtn = document.createElement('button');
    addTaskBtn.className = 'column-add-task-btn';
    addTaskBtn.innerHTML = '<span>+</span> Добавить задачу';
    addTaskBtn.addEventListener('click', () => {
      const now = new Date();
      // Format as local YYYY-MM-DDTHH:MM for datetime-local input
      const localISOString = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      
      const defaultFolderId = dbData.folders[0]?.id || '';
      const newItem = {
        id: '',
        folderId: defaultFolderId,
        type: 'task',
        title: '',
        description: '',
        dateTime: localISOString,
        tags: [],
        subtags: [],
        completed: false,
        outcome: null,
        createdAt: now.toISOString(),
        columnId: col.id
      };
      openDetailModal(newItem);
    });
    columnDiv.appendChild(addTaskBtn);

    el.boardContainer.appendChild(columnDiv);
  });
}

// Minimalistic board item card rendering
function createBoardItemCard(item) {
  const card = document.createElement('div');
  card.className = `item-card ${item.completed ? 'completed' : ''}`;
  card.setAttribute('data-id', item.id);
  
  // Left border for folder color
  const folder = dbData.folders.find(f => f.id === item.folderId);
  const folderColor = folder ? folder.color : '#6b7280';
  const folderName = folder ? folder.name : 'Входящие';
  const folderIcon = folder ? folder.icon : '📁';
  
  card.style.borderLeft = `4px solid ${folderColor}`;
  card.style.paddingLeft = '12px';
  
  // Card click opens view detail modal (except when clicking checkbox or title)
  card.addEventListener('click', (e) => {
    if (e.target.closest('.checkbox-container') || e.target.closest('.item-title')) return;
    openViewDetailModal(item);
  });

  const content = document.createElement('div');
  content.className = 'item-content';
  content.style.display = 'flex';
  content.style.flexDirection = 'column';
  content.style.gap = '4px';

  // Header row
  const headerRow = document.createElement('div');
  headerRow.style.display = 'flex';
  headerRow.style.alignItems = 'flex-start';
  headerRow.style.gap = '8px';

  const cb = document.createElement('div');
  cb.className = `checkbox-container ${item.completed ? 'checked' : ''}`;
  cb.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4"><polyline points="20 6 9 17 4 12"></polyline></svg>';
  cb.style.marginTop = '2px';
  
  cb.addEventListener('click', (e) => {
    e.stopPropagation();
    item.completed = !item.completed;
    const lastColId = dbData.boardColumns?.[dbData.boardColumns.length - 1]?.id || 'col4';
    const firstColId = dbData.boardColumns?.[0]?.id || 'col1';
    if (item.completed) {
      item.completedAt = new Date().toISOString();
      item.columnId = lastColId;
    } else {
      item.completedAt = null;
      item.columnId = firstColId;
    }
    saveData();
  });
  headerRow.appendChild(cb);

  const title = document.createElement('span');
  title.className = 'item-title';
  title.innerHTML = renderMarkdown(item.title);
  title.style.fontSize = '0.9rem';
  title.style.fontWeight = '600';
  title.style.lineHeight = '1.3';
  
  // Clicking title copies it (only on desktop)
  title.addEventListener('click', (e) => {
    if (window.innerWidth <= 768) {
      return;
    }
    e.stopPropagation();
    copyTextToClipboard(item.title, card);
  });
  
  headerRow.appendChild(title);
  
  content.appendChild(headerRow);

  // Description
  if (item.description) {
    const desc = document.createElement('div');
    desc.className = 'item-description';
    desc.innerHTML = renderMarkdown(item.description);
    desc.style.fontSize = '0.8rem';
    desc.style.color = 'var(--text-muted)';
    desc.style.display = '-webkit-box';
    desc.style.webkitLineClamp = '2';
    desc.style.webkitBoxOrient = 'vertical';
    desc.style.overflow = 'hidden';
    desc.style.marginTop = '2px';
    desc.style.marginLeft = '28px';
    content.appendChild(desc);
  }

  // Footer row
  const footerRow = document.createElement('div');
  footerRow.style.display = 'flex';
  footerRow.style.justifyContent = 'space-between';
  footerRow.style.alignItems = 'center';
  footerRow.style.marginTop = '6px';
  footerRow.style.marginLeft = '28px';

  if (item.dateTime) {
    const timeBadge = document.createElement('span');
    timeBadge.className = 'time-badge';
    timeBadge.style.fontSize = '0.7rem';
    timeBadge.style.padding = '1px 6px';
    if (isOverdue(item.dateTime, item.completed)) {
      timeBadge.classList.add('overdue');
    }
    timeBadge.innerHTML = `⏰ ${formatDisplayDate(item.dateTime)}`;
    footerRow.appendChild(timeBadge);
  } else {
    const spacer = document.createElement('span');
    footerRow.appendChild(spacer);
  }

  const folderBadge = document.createElement('span');
  folderBadge.style.color = folderColor;
  folderBadge.style.fontSize = '0.72rem';
  folderBadge.style.fontWeight = '600';
  folderBadge.style.display = 'inline-flex';
  folderBadge.style.alignItems = 'center';
  folderBadge.style.gap = '3px';
  folderBadge.innerHTML = `<span>${folderIcon}</span> ${escapeHtml(folderName)}`;
  footerRow.appendChild(folderBadge);

  content.appendChild(footerRow);
  card.appendChild(content);

  return card;
}

function getDragAfterElement(container, y) {
  const draggableElements = [...container.querySelectorAll('.item-card:not(.dragging)')];
  
  return draggableElements.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset: offset, element: child };
    } else {
      return closest;
    }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

async function handleBoardAddColumn() {
  const newId = 'col_' + Date.now();
  const presetColor = PRESET_COLORS[dbData.boardColumns.length % PRESET_COLORS.length];
  dbData.boardColumns.push({
    id: newId,
    name: 'Новая колонка',
    color: presetColor
  });
  await saveData();
}

async function handleBoardDeleteColumn(columnId) {
  if (dbData.boardColumns.length <= 1) {
    showToast('Нельзя удалить последнюю колонку!', true);
    return;
  }
  const confirm = await showConfirm('Вы уверены, что хотите удалить эту колонку? Все задачи из нее будут перемещены в первую колонку.', 'Удалить колонку');
  if (confirm) {
    const firstColId = dbData.boardColumns.find(c => c.id !== columnId).id;
    dbData.items.forEach(item => {
      const colId = item.columnId || (dbData.boardColumns && dbData.boardColumns[0] && dbData.boardColumns[0].id);
      if ((item.type === 'task' || item.columnId) && colId === columnId) {
        item.columnId = firstColId;
      }
    });
    dbData.boardColumns = dbData.boardColumns.filter(c => c.id !== columnId);
    await saveData();
  }
}

// Close color popovers when clicking outside
document.addEventListener('click', (e) => {
  if (!e.target.closest('.column-color-indicator') && !e.target.closest('.column-color-popover')) {
    document.querySelectorAll('.column-color-popover').forEach(p => p.classList.remove('active'));
  }
});

// Open detailed view modal for a task
function openViewDetailModal(item) {
  currentViewItem = item;
  
  // Set Title
  const titleEl = document.getElementById('view-modal-title');
  titleEl.innerHTML = renderMarkdown(item.title);
  
  // Set Description
  const descEl = document.getElementById('view-modal-desc');
  if (item.description) {
    descEl.innerHTML = renderMarkdown(item.description);
    descEl.parentElement.style.display = 'block';
  } else {
    descEl.innerHTML = '<em>Описание отсутствует</em>';
    descEl.parentElement.style.display = 'block';
  }

  // Set Folder
  const folder = dbData.folders.find(f => f.id === item.folderId);
  const folderBadge = document.getElementById('view-modal-folder-badge');
  if (folder) {
    folderBadge.className = 'folder-badge';
    folderBadge.style.backgroundColor = folder.color + '15';
    folderBadge.style.color = folder.color;
    folderBadge.style.border = `1px solid ${folder.color}30`;
    folderBadge.style.padding = '4px 10px';
    folderBadge.style.borderRadius = '12px';
    folderBadge.style.fontSize = '0.8rem';
    folderBadge.innerHTML = `<span style="margin-right: 4px;">${folder.icon || '📁'}</span> ${escapeHtml(folder.name)}`;
  } else {
    folderBadge.innerHTML = '';
  }

  // Set Date/Time
  const dateBadge = document.getElementById('view-modal-date-badge');
  if (item.dateTime) {
    dateBadge.className = 'time-badge';
    if (isOverdue(item.dateTime, item.completed)) {
      dateBadge.classList.add('overdue');
    } else {
      dateBadge.classList.remove('overdue');
    }
    dateBadge.style.fontSize = '0.8rem';
    dateBadge.innerHTML = `⏰ ${formatDisplayDate(item.dateTime)}`;
    dateBadge.style.display = 'flex';
  } else if (item.createdAt) {
    dateBadge.className = 'time-badge';
    dateBadge.classList.remove('overdue');
    dateBadge.style.fontSize = '0.8rem';
    dateBadge.innerHTML = `📝 ${formatDisplayDate(item.createdAt)}`;
    dateBadge.style.display = 'flex';
  } else {
    dateBadge.style.display = 'none';
  }

  // Set Tags & Subtags
  const tagsRow = document.getElementById('view-modal-tags-row');
  tagsRow.innerHTML = '';
  const renderedSubtags = new Set();
  
  if (item.tags && item.tags.length > 0) {
    item.tags.forEach(tagId => {
      const tag = dbData.tags.find(t => t.id === tagId);
      if (tag) {
        const activeSubtags = (item.subtags || []).filter(s => tag.subtags && tag.subtags.includes(s));
        if (activeSubtags.length > 0) {
          activeSubtags.forEach(sub => {
            const subBadge = document.createElement('span');
            subBadge.className = 'subtag-badge';
            subBadge.style.backgroundColor = tag.color + '20';
            subBadge.style.color = tag.color;
            subBadge.style.border = `1px solid ${tag.color}40`;
            subBadge.style.fontSize = '0.75rem';
            subBadge.style.padding = '2px 8px';
            subBadge.textContent = sub;
            tagsRow.appendChild(subBadge);
            renderedSubtags.add(sub);
          });
        } else {
          const tagBadge = document.createElement('span');
          tagBadge.className = 'tag-badge';
          tagBadge.style.backgroundColor = tag.color + '20';
          tagBadge.style.color = tag.color;
          tagBadge.style.border = `1px solid ${tag.color}40`;
          tagBadge.style.fontSize = '0.75rem';
          tagBadge.style.padding = '2px 8px';
          tagBadge.textContent = tag.name;
          tagsRow.appendChild(tagBadge);
        }
      }
    });
  }

  (item.subtags || []).forEach(sub => {
    if (!renderedSubtags.has(sub)) {
      const parentTag = dbData.tags.find(t => t.subtags && t.subtags.includes(sub));
      const color = parentTag ? parentTag.color : '#8e8e93';
      const subBadge = document.createElement('span');
      subBadge.className = 'subtag-badge';
      subBadge.style.backgroundColor = color + '20';
      subBadge.style.color = color;
      subBadge.style.border = `1px solid ${color}40`;
      subBadge.style.fontSize = '0.75rem';
      subBadge.style.padding = '2px 8px';
      subBadge.textContent = sub;
      tagsRow.appendChild(subBadge);
    }
  });

  if (tagsRow.children.length === 0) {
    tagsRow.innerHTML = '<span style="color: var(--text-dark); font-style: italic; font-size: 0.85rem;">Нет тегов</span>';
  }

  // Set CRM Outcome
  const outcomeGroup = document.getElementById('view-modal-outcome-group');
  const outcomeBadge = document.getElementById('view-modal-outcome-badge');
  if (item.outcome) {
    const outcomeObj = dbData.outcomes.find(o => o.id === item.outcome);
    if (outcomeObj) {
      outcomeGroup.style.display = 'flex';
      outcomeBadge.className = 'outcome-badge';
      outcomeBadge.style.backgroundColor = outcomeObj.color + '20';
      outcomeBadge.style.color = outcomeObj.color;
      outcomeBadge.style.border = `1px solid ${outcomeObj.color}40`;
      outcomeBadge.textContent = outcomeObj.name;
      outcomeBadge.style.display = 'inline-block';
    } else {
      outcomeGroup.style.display = 'none';
    }
  } else {
    outcomeGroup.style.display = 'none';
  }

  // Open modal
  const viewModal = document.getElementById('modal-view-detail');
  viewModal.classList.add('active');
}

