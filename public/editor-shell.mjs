const list = document.getElementById('editorTaskList');
const token = localStorage.getItem('dokie.frameToken') || '';

async function loadEditorSidebar() {
  try {
    const response = await fetch('/api/dokie/projects', {
      headers: token ? { 'X-Frame-Token': token } : {}
    });
    if (!response.ok) throw new Error('Projects unavailable');
    const data = await response.json();
    const projects = Array.isArray(data.projects) ? data.projects : [];
    list.replaceChildren();

    if (!projects.length) {
      const empty = document.createElement('div');
      empty.className = 'task-row muted-task';
      empty.textContent = 'No recent tasks';
      list.append(empty);
      return;
    }

    for (const project of projects.slice(0, 15)) {
      const link = document.createElement('a');
      link.className = 'task-row';
      link.href = `/?task=${encodeURIComponent(project.localId || project.projectId || '')}`;

      const chevron = document.createElement('span');
      chevron.className = 'task-chevron';
      chevron.textContent = '›';

      const type = document.createElement('span');
      type.style.marginRight = '6px';
      type.textContent = project.kind === 'image' ? '✧' : '▧';

      const name = document.createElement('span');
      name.className = 'task-name';
      name.textContent = project.topic || 'Untitled task';

      link.append(chevron, type, name);
      link.title = project.topic || 'Dokie project';
      list.append(link);
    }
  } catch {
    const offline = document.createElement('div');
    offline.className = 'task-row muted-task';
    offline.textContent = 'Recent tasks unavailable';
    list.replaceChildren(offline);
  }
}

loadEditorSidebar();

// Collapse sidebar toggle
document.querySelector('.collapse-side')?.addEventListener('click', () => {
  document.body.classList.toggle('sidebar-collapsed');
});

// Preserve originating view when returning to workspace
const workspaceLink = document.querySelector('.workspace-link');
if (workspaceLink) {
  workspaceLink.addEventListener('click', e => {
    if (document.referrer && document.referrer.includes(location.host) && !document.referrer.includes('editor.html')) {
      e.preventDefault();
      location.href = document.referrer;
    }
  });
}

// Side nav links
document.querySelectorAll('.editor-app-sidebar .side-nav').forEach(link => {
  link.addEventListener('click', event => {
    const url = new URL(link.href, location.origin);
    if (url.pathname === '/' && url.searchParams.get('view') === 'library') {
      event.preventDefault();
      location.href = '/?view=library';
    }
  });
});
