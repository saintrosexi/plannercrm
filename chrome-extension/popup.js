const DEFAULT_PORT = 5050;
let activeFolderId = 'inbox';
let allTags = [];
let selectedTagIds = [];
let selectedSubtags = [];

// DOM elements
const el = {
  btnToggleSettings: document.getElementById('btn-toggle-settings'),
  settingsPanel: document.getElementById('settings-panel'),
  settingsPort: document.getElementById('settings-port'),
  settingsToken: document.getElementById('settings-token'),
  btnSaveSettings: document.getElementById('btn-save-settings'),
  connectionStatus: document.getElementById('connection-status'),
  taskTitle: document.getElementById('task-title'),
  taskDesc: document.getElementById('task-desc'),
  foldersList: document.getElementById('folders-list'),
  btnSubmitTask: document.getElementById('btn-submit-task'),
  toast: document.getElementById('toast'),
  tagsGroup: document.getElementById('tags-group'),
  tagsList: document.getElementById('tags-list'),
  subtagsGroup: document.getElementById('subtags-group'),
  subtagsList: document.getElementById('subtags-list')
};

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  // Load configuration
  const config = await getConfiguration();
  el.settingsPort.value = config.port;
  el.settingsToken.value = config.token;

  // Auto-fill active tab information
  try {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      if (tabs && tabs[0]) {
        const tab = tabs[0];
        
        // Default values
        el.taskTitle.value = tab.title || '';
        el.taskDesc.value = ''; // Empty as requested!

        // Query selection on active tab
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          func: () => window.getSelection().toString()
        }, (results) => {
          if (chrome.runtime.lastError) {
            el.taskTitle.select();
            return;
          }
          if (results && results[0] && results[0].result) {
            const selection = results[0].result.trim();
            if (selection) {
              el.taskTitle.value = selection.length > 80 ? selection.substring(0, 77) + "..." : selection;
            }
          }
          el.taskTitle.select();
        });
      }
    });
  } catch (e) {
    console.warn('Cannot query current tab context.');
  }

  // Load folders from Planner
  await testConnectionAndLoadFolders(config.port, config.token);
});

// Settings expand toggle
el.btnToggleSettings.addEventListener('click', () => {
  el.settingsPanel.classList.toggle('active');
});

// Save settings handler
el.btnSaveSettings.addEventListener('click', async () => {
  const port = parseInt(el.settingsPort.value, 10) || DEFAULT_PORT;
  const token = el.settingsToken.value.trim();

  // Save to Chrome storage
  await new Promise((resolve) => {
    chrome.storage.local.set({ apiPort: port, apiToken: token }, () => {
      resolve();
    });
  });

  showToast('Настройки сохранены');
  
  // Test connection and reload folders
  const success = await testConnectionAndLoadFolders(port, token);
  if (success) {
    // Notify service worker to rebuild context menus immediately
    chrome.runtime.sendMessage({ action: "rebuild-menu" });
    setTimeout(() => {
      el.settingsPanel.classList.remove('active');
    }, 1000);
  }
});

// Load folders and check connectivity
async function testConnectionAndLoadFolders(port, token) {
  el.connectionStatus.textContent = '● Подключение...';
  el.connectionStatus.style.color = 'var(--text-muted)';

  if (!token) {
    el.connectionStatus.textContent = '● Не настроено (введите токен)';
    el.connectionStatus.style.color = '#ef4444'; // Red
    renderFolders([]);
    renderTags();
    return false;
  }

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/folders`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    const folders = data.folders || [];
    allTags = data.tags || [];
    
    el.connectionStatus.textContent = '● Подключено';
    el.connectionStatus.style.color = '#10b981'; // Green
    
    renderFolders(folders);
    renderTags();
    return true;
  } catch (err) {
    console.error('API connection failed:', err);
    el.connectionStatus.textContent = '● Ошибка соединения';
    el.connectionStatus.style.color = '#ef4444'; // Red
    
    allTags = [];
    renderFolders([]);
    renderTags();
    return false;
  }
}

// Render dynamic folders list
function renderFolders(folders) {
  el.foldersList.innerHTML = '';

  // Always show default Inbox folder
  const inboxFolder = folders.find(f => f.id === 'inbox') || { id: 'inbox', name: 'Входящие', icon: '📥' };
  const allFolders = [inboxFolder, ...folders.filter(f => f.id !== 'inbox')];

  allFolders.forEach(folder => {
    const chip = document.createElement('div');
    chip.className = 'folder-chip';
    if (folder.id === activeFolderId) {
      chip.classList.add('active');
    }
    chip.dataset.id = folder.id;
    chip.innerHTML = `${folder.icon || '📁'} ${folder.name}`;
    
    chip.addEventListener('click', () => {
      document.querySelectorAll('.folder-chip').forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      activeFolderId = folder.id;
    });

    el.foldersList.appendChild(chip);
  });
}

function renderTags() {
  el.tagsList.innerHTML = '';
  el.subtagsList.innerHTML = '';

  if (allTags.length === 0) {
    el.tagsGroup.style.display = 'none';
    el.subtagsGroup.style.display = 'none';
    return;
  }

  el.tagsGroup.style.display = 'block';

  // Render Tags
  allTags.forEach(tag => {
    const isSelected = selectedTagIds.includes(tag.id);
    const chip = document.createElement('div');
    chip.className = 'tag-chip' + (isSelected ? ' selected' : '');
    chip.textContent = tag.name;

    // Apply custom colors if selected
    if (isSelected && tag.color) {
      chip.style.border = `2px solid ${tag.color}`;
      chip.style.boxShadow = `0 0 12px ${tag.color}40`;
    } else {
      chip.style.border = '';
      chip.style.boxShadow = '';
    }

    chip.addEventListener('click', () => {
      if (isSelected) {
        selectedTagIds = selectedTagIds.filter(id => id !== tag.id);
        // Also remove subtags that belong to this tag
        if (tag.subtags) {
          tag.subtags.forEach(sub => {
            selectedSubtags = selectedSubtags.filter(s => s !== sub);
          });
        }
      } else {
        selectedTagIds.push(tag.id);
      }
      renderTags();
    });

    el.tagsList.appendChild(chip);
  });

  // Render Subtags
  const selectedTags = allTags.filter(t => selectedTagIds.includes(t.id));
  const subtagsToRender = [];
  selectedTags.forEach(t => {
    if (t.subtags) {
      t.subtags.forEach(sub => {
        subtagsToRender.push({ sub, tag: t });
      });
    }
  });

  // Sort subtags alphabetically
  subtagsToRender.sort((a, b) => a.sub.localeCompare(b.sub, 'ru'));

  if (subtagsToRender.length === 0) {
    el.subtagsGroup.style.display = 'none';
  } else {
    el.subtagsGroup.style.display = 'block';

    subtagsToRender.forEach(({ sub, tag }) => {
      const isSubSelected = selectedSubtags.includes(sub);
      const subChip = document.createElement('div');
      subChip.className = 'subtag-chip' + (isSubSelected ? ' selected' : '');
      subChip.textContent = sub;

      if (isSubSelected && tag.color) {
        subChip.style.color = tag.color;
        subChip.style.borderColor = tag.color;
        subChip.style.boxShadow = `0 0 8px ${tag.color}30`;
      }

      subChip.addEventListener('click', () => {
        if (isSubSelected) {
          selectedSubtags = selectedSubtags.filter(s => s !== sub);
        } else {
          selectedSubtags.push(sub);
        }
        renderTags();
      });

      el.subtagsList.appendChild(subChip);
    });
  }
}

// Submit Task handler
el.btnSubmitTask.addEventListener('click', async () => {
  const title = el.taskTitle.value.trim();
  const description = el.taskDesc.value.trim();

  if (!title) {
    showToast('Введите название!', true);
    el.taskTitle.focus();
    return;
  }

  const config = await getConfiguration();
  const { port, token } = config;

  if (!token) {
    showToast('Настройте токен!', true);
    el.settingsPanel.classList.add('active');
    return;
  }

  el.btnSubmitTask.disabled = true;
  el.btnSubmitTask.textContent = 'Сохранение...';

  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        title,
        description,
        folderId: activeFolderId,
        tags: selectedTagIds,
        subtags: selectedSubtags
      })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `HTTP ${res.status}`);
    }

    showToast('Запись создана!');
    
    // Clear and close
    setTimeout(() => {
      window.close();
    }, 1000);

  } catch (err) {
    console.error('Failed to create record:', err);
    showToast(`Ошибка: ${err.message}`, true);
    el.btnSubmitTask.disabled = false;
    el.btnSubmitTask.textContent = 'Добавить запись';
  }
});

// Toast utility helper
function showToast(message, isError = false) {
  el.toast.textContent = message;
  el.toast.style.background = isError ? 'rgba(239, 68, 68, 0.95)' : 'rgba(16, 185, 129, 0.95)';
  el.toast.classList.add('show');
  
  setTimeout(() => {
    el.toast.classList.remove('show');
  }, 2500);
}

// Read configuration from storage helper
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
