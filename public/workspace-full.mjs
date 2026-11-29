/**
 * Dokie Studio - Comprehensive Workspace Controller
 * Fully implements Persistent Shell, 4 Creation Modes, Showcase Masonry Gallery,
 * Two-tab Library (Outputs & Uploaded) with Grid/List views, Models/Sources, and Editor continuity.
 */

const $ = id => document.getElementById(id);

// Application State
let token = '';
let projects = [];
let decks = [];
let libraryOutputs = [];
let libraryUploads = [];
let activeMode = 'slides'; // 'slides' | 'draft' | 'long' | 'visual'
let activeProject = null;
let activeCategory = 'All Showcases';
let preferences = {};
let providerProfiles = [];
let freeSources = [];
let attachedSources = [];
let currentLibraryTab = 'outputs'; // 'outputs' | 'uploaded'
let currentLibraryView = 'grid'; // 'grid' | 'list'
let selectedTaskItem = null;
let expandedTasks = new Set();
let showcaseDirectionBrief = '';

// Categories for Showcase Discovery
const categories = [
  'All Showcases',
  'Education',
  'Marketing',
  'Academic Research',
  'Pitch Deck',
  'Clinical Training',
  'Government Consulting',
  'Professional Reports',
  'Sales',
  'Technology',
  'Creative & Design'
];

// Open Source Connectors
const starterSources = [
  { id: 'src-wiki', name: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/', type: 'wikipedia', enabled: false },
  { id: 'src-openalex', name: 'OpenAlex', url: 'https://api.openalex.org/', type: 'openalex', enabled: false },
  { id: 'src-crossref', name: 'Crossref', url: 'https://api.crossref.org/', type: 'crossref', enabled: false },
  { id: 'src-arxiv', name: 'arXiv', url: 'https://export.arxiv.org/api/query', type: 'arxiv', enabled: false },
  { id: 'src-europepmc', name: 'Europe PMC', url: 'https://www.ebi.ac.uk/europepmc/webservices/rest/search', type: 'europepmc', enabled: false },
  { id: 'src-worldbank', name: 'World Bank Open Data', url: 'https://api.worldbank.org/v2/', type: 'link', enabled: false }
];

// Rich Curated Showcases with Varied Heights & Typographic Styles
const showcases = [
  {
    id: 'sc-1',
    title: 'Trump 2026 Policy Research',
    category: 'Government Consulting',
    kind: 'Slide',
    style: 'art-purple',
    heightClass: 'height-standard',
    kicker: 'POLICY RESEARCH REPORT',
    line: 'Six-domain geopolitical & regulatory analysis',
    symbol: '▥',
    description: 'A structured, rigorous geopolitical review examining six core policy pillars, fiscal impact forecasts, and legislative pathways.'
  },
  {
    id: 'sc-2',
    title: 'Meditation Space Thesis Defense',
    category: 'Education',
    kind: 'Image',
    style: 'art-cream',
    heightClass: 'height-tall',
    kicker: 'ARCHITECTURE THESIS',
    line: 'A calmer place to learn · Spatial acoustics & light',
    symbol: '◌',
    description: 'An architectural thesis presentation highlighting biophilic design, acoustic baffles, and circadian daylighting in modern academic libraries.'
  },
  {
    id: 'sc-3',
    title: 'Quarterly Performance Report',
    category: 'Professional Reports',
    kind: 'Slide',
    style: 'art-minimal',
    heightClass: 'height-compact',
    kicker: 'Q3 2026 EXECUTIVE REPORT',
    line: 'Quarterly performance metrics & unit economics',
    symbol: '▤',
    description: 'Crisp financial summary detailing recurring revenue growth, customer acquisition costs, and capital efficiency benchmarks.'
  },
  {
    id: 'sc-4',
    title: 'GPT-6: From Chatbot to Autonomous Agent',
    category: 'Academic Research',
    kind: 'Long Scroll',
    style: 'art-blue',
    heightClass: 'height-wide',
    kicker: 'FRONTIER AI RESEARCH',
    line: 'From conversational models to autonomous task execution',
    symbol: '✦',
    description: 'A deep-dive long scroll tracking architectural evolution, tool-use orchestration, and safety alignment paradigms.'
  },
  {
    id: 'sc-5',
    title: 'Jev: Machine-Native Decision Intelligence',
    category: 'Marketing',
    kind: 'Slide',
    style: 'art-blue',
    heightClass: 'height-standard',
    kicker: 'DECISION INTELLIGENCE',
    line: 'Autonomous data orchestration for supply chains',
    symbol: '◉',
    description: 'A modern B2B product deck introducing automated root-cause analysis and real-time inventory adjustments.'
  },
  {
    id: 'sc-6',
    title: 'Brand Identity Design Research',
    category: 'Marketing',
    kind: 'Draft',
    style: 'art-red',
    heightClass: 'height-standard',
    kicker: 'BRAND IDENTITY',
    line: 'Experiential by design · Sensory touchpoints',
    symbol: '✱',
    description: 'A comprehensive creative brief exploring sonic branding, kinetic typography, and accessible visual systems.'
  },
  {
    id: 'sc-7',
    title: 'Dessert-Inspired Business Plan',
    category: 'Pitch Deck',
    kind: 'Slide',
    style: 'art-cream',
    heightClass: 'height-tall',
    kicker: 'PLAYFUL BUSINESS PLAN',
    line: 'Artisanal pastry scaling across urban flagships',
    symbol: '✦',
    description: 'A consumer pitch deck with unit economics, commercial kitchen supply contracts, and retail expansion targets.'
  },
  {
    id: 'sc-8',
    title: 'Plant Specimen Science & Herbarium',
    category: 'Academic Research',
    kind: 'Image',
    style: 'art-green',
    heightClass: 'height-compact',
    kicker: 'BOTANICAL FIELD NOTES',
    line: 'Biodiversity time machines in alpine ecosystems',
    symbol: '❋',
    description: 'High-resolution field documentation analyzing climate resilience among endangered alpine plant populations.'
  },
  {
    id: 'sc-9',
    title: 'AI Fundamentals for Educators',
    category: 'Education',
    kind: 'Slide',
    style: 'art-dark',
    heightClass: 'height-standard',
    kicker: 'TEACHER RESOURCE',
    line: 'Practical literacy, ethics, and classroom safety',
    symbol: '✧',
    description: 'A pedagogical guide introducing prompt scaffolding, academic integrity policies, and formative assessment tools.'
  },
  {
    id: 'sc-10',
    title: 'Breast Carcinoma Clinical Care Pathways',
    category: 'Clinical Training',
    kind: 'Draft',
    style: 'art-purple',
    heightClass: 'height-wide',
    kicker: 'CLINICAL CASE STUDY',
    line: 'A multidisciplinary review of precision oncology',
    symbol: '✚',
    description: 'An evidence-based clinical draft reviewing biomarker-targeted therapies, clinical trial enrollment, and patient outcomes.'
  },
  {
    id: 'sc-11',
    title: 'PeopleFlow Platform Overview',
    category: 'Pitch Deck',
    kind: 'Slide',
    style: 'art-green',
    heightClass: 'height-standard',
    kicker: 'PEOPLE OPERATIONS',
    line: 'Unified talent onboarding & compliance automation',
    symbol: '◉',
    description: 'Investor presentation highlighting 3.8x pipeline growth, reduced time-to-hire, and SOC2 automated compliance.'
  },
  {
    id: 'sc-12',
    title: 'Company Culture & Values Playbook',
    category: 'Professional Reports',
    kind: 'Long Scroll',
    style: 'art-photo',
    heightClass: 'height-tall',
    kicker: 'TEAM PLAYBOOK',
    line: 'Principles that guide async decision-making',
    symbol: '⌘',
    description: 'A structured organizational guide on psychological safety, written communication standards, and accountability loops.'
  }
];

// Creative Prompts by Mode for "Inspire Me"
const inspirations = {
  slides: [
    'Create an 8-slide presentation explaining Renewable Energy Storage systems (flow batteries, pumped hydro, and solid-state) to executive stakeholders.',
    'Create a 12-slide Series A pitch deck for an autonomous drone reforestation startup targeting venture investors.',
    'Design a concise presentation on The Future of Remote Work: Async rituals, documentation culture, and cognitive ergonomics.',
    'Create a clinical case study slide deck on Precision Oncology: Genomic sequencing, targeted immunotherapies, and clinical outcomes.',
    'Build a 10-slide quarterly marketing report comparing organic search growth, retention loops, and CAC across international markets.'
  ],
  draft: [
    'Write an executive briefing on Implementing Zero-Trust Architecture across hybrid multi-cloud infrastructure for enterprise security teams.',
    'Draft a strategic policy brief on Regulating Autonomous AI Agents in Financial Services: Risk mitigation, auditability, and guardrails.',
    'Write a comprehensive guide on Modern Product Management: Continuous discovery, outcome-based roadmaps, and metric trees.',
    'Draft a research article examining The Impact of Circadian Lighting and Acoustic Architecture on Classroom Learning Performance.'
  ],
  long: [
    'Build an in-depth interactive guide on The Evolution of Modern Architecture: From Brutalism to Biophilic Urbanism.',
    'Create a long-scroll exploration of The Human Microbiome: Gut-brain axis, nutritional immunology, and metabolic wellness.',
    'Produce a multi-chapter story on How Microchips Are Made: From silicon crystal growth to EUV lithography and packaging.',
    'Build a comprehensive guide on Designing Resilient Microservices: Circuit breakers, idempotency keys, and event-driven architectures.'
  ],
  visual: [
    'High-resolution editorial photography of a robotic hydroponic vertical greenhouse in Kyoto with soft natural dawn light, 16:9.',
    'Minimalist 3D isometric representation of a sustainable smart city powered by solar microgrids and autonomous transit, 16:9.',
    'Cinematic concept illustration of a futuristic aerospace research laboratory overlooking the ocean at sunset, 16:9.',
    'Clean modern vector diagram illustrating quantum computing qubits and entangled logic gates, 1:1.'
  ]
};

// Utility: Toast feedback
function toast(message) {
  const el = $('toast');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 4500);
}

// Utility: API Caller
async function api(url, body) {
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { 'X-Frame-Token': token } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Request failed (${response.status}).`);
  }
  if (response.status === 401) {
    location.replace('/');
    throw new Error('Your workspace session expired. Sign in again.');
  }
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

// Format Utilities
function formatDate(value) {
  if (!value) return 'Recently';
  const d = new Date(value);
  return isNaN(d) ? 'Recently' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatSize(bytes) {
  if (!bytes || bytes === 0) return '—';
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
}

function safeUrl(url) {
  return typeof url === 'string' && /^https:\/\/([\w-]+\.)?dokie\.ai\//i.test(url) ? url : null;
}

// ================= VIEW NAVIGATION & URL SYNC =================
function showView(viewId, pushHistory = true) {
  $('homeView').hidden = viewId !== 'home';
  $('libraryView').hidden = viewId !== 'library';
  $('taskView').hidden = viewId !== 'task';

  $('newTaskNav').classList.toggle('active', viewId === 'home');
  $('libraryNav').classList.toggle('active', viewId === 'library');

  // Update Breadcrumb
  const crumbCurrent = $('crumbCurrent');
  if (crumbCurrent) {
    if (viewId === 'home') crumbCurrent.textContent = 'New Task';
    else if (viewId === 'library') crumbCurrent.textContent = `Library · ${currentLibraryTab === 'outputs' ? 'Outputs' : 'Uploaded'}`;
    else if (viewId === 'task') crumbCurrent.textContent = (activeProject?.topic || activeProject?.title || 'Task Details').slice(0, 36);
  }

  if (pushHistory) {
    const params = new URLSearchParams();
    if (viewId === 'library') {
      params.set('view', 'library');
      params.set('tab', currentLibraryTab);
    } else if (viewId === 'task' && activeProject) {
      params.set('task', activeProject.localId || activeProject.id || activeProject.projectId || '');
    }
    const newUrl = params.toString() ? `/?${params.toString()}` : '/';
    if (location.pathname + location.search !== newUrl) {
      history.pushState({ viewId, currentLibraryTab, taskId: activeProject?.localId }, '', newUrl);
    }
  }

  if (viewId === 'home') {
    validateComposer();
    renderGallery();
  } else if (viewId === 'library') {
    renderLibrary();
  }
}

// ================= CREATION MODES =================
function setMode(mode) {
  activeMode = mode;

  // Update chip highlights
  document.querySelectorAll('[data-create-mode]').forEach(btn => {
    const isCurrent = btn.dataset.createMode === mode;
    btn.classList.toggle('selected', isCurrent);
    btn.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
  });

  // Toggle mode-specific dropdowns
  $('slidesControlsGroup').hidden = mode !== 'slides';
  $('draftControlsGroup').hidden = mode !== 'draft';
  $('longControlsGroup').hidden = mode !== 'long';
  $('visualControlsGroup').hidden = mode !== 'visual';

  // Update Placeholders & Instructions
  const placeholders = {
    slides: 'Describe your presentation topic or idea, paste an outline, or attach reference files…',
    draft: 'What draft would you like to create? Outline your topic, key sections, or paste raw notes…',
    long: 'Describe the long-form guide, story, or report you want to build as a continuous scroll…',
    visual: 'Describe the image or visual asset you want Dokie to create, prompt details, style cues…'
  };
  $('topicInput').placeholder = placeholders[mode] || placeholders.slides;

  // Update Source Shortcut labels
  const modeLabels = { slides: 'slides', draft: 'draft', long: 'long scroll', visual: 'visual' };
  document.querySelectorAll('.shortcut-mode-name').forEach(el => {
    el.textContent = modeLabels[mode] || 'task';
  });

  validateComposer();
  renderGallery();
}

function validateComposer() {
  const text = $('topicInput').value.trim();
  const hasAttachments = attachedSources.length > 0;
  const count = $('topicInput').value.length;
  $('topicCount').textContent = `${count} / 1000`;

  const isValid = text.length >= 3 || hasAttachments;
  $('submitIdea').disabled = !isValid;

  const hint = $('validationHint');
  if (hint) {
    if (!text && !hasAttachments) {
      hint.textContent = '';
    } else if (text.length > 0 && text.length < 3 && !hasAttachments) {
      hint.textContent = 'Please enter at least 3 characters to describe your idea.';
    } else {
      hint.textContent = '';
    }
  }
}

// Attached Sources Tray Management
function renderAttachedSources() {
  const container = $('attachedSourcesList');
  if (!container) return;

  if (!attachedSources.length) {
    container.hidden = true;
    container.replaceChildren();
    return;
  }

  container.hidden = false;
  container.replaceChildren();
  for (let i = 0; i < attachedSources.length; i++) {
    const file = attachedSources[i];
    const pill = document.createElement('div');
    pill.className = 'source-pill-item';
    pill.innerHTML = `
      <span>📎</span>
      <strong title="${file.name}">${file.name.slice(0, 24)}${file.name.length > 24 ? '…' : ''}</strong>
      <small>(${formatSize(file.size)})</small>
      <span class="source-pill-remove" title="Remove attachment" aria-label="Remove attachment">×</span>
    `;
    pill.querySelector('.source-pill-remove').onclick = () => {
      attachedSources.splice(i, 1);
      renderAttachedSources();
      validateComposer();
      toast('Attachment removed.');
    };
    container.append(pill);
  }
}

async function attachFiles(files) {
  if (!files || !files.length) return;
  const status = $('fileStatus');
  status.textContent = `Reading ${files.length} file${files.length === 1 ? '' : 's'}…`;

  for (const file of files) {
    if (file.size > 25 * 1024 * 1024) {
      toast(`File "${file.name}" exceeds 25 MB limit.`);
      continue;
    }

    try {
      const base64 = await fileToBase64(file);
      // Parse file text for reference grounding
      const parsed = await api('/api/import', { name: file.name, data: base64 }).catch(() => null);

      attachedSources.push({
        id: crypto.randomUUID(),
        name: file.name,
        size: file.size,
        data: base64,
        text: parsed?.text || `Attached file: ${file.name}`
      });
    } catch (err) {
      toast(`Could not read ${file.name}: ${err.message}`);
    }
  }

  status.textContent = '';
  renderAttachedSources();
  validateComposer();
  toast(`${attachedSources.length} source file(s) attached and ready for factual grounding.`);
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(new Error('Unable to read file'));
    reader.readAsDataURL(file);
  });
}

// "Inspire Me"
function triggerInspiration() {
  const list = inspirations[activeMode] || inspirations.slides;
  const randomChoice = list[Math.floor(Math.random() * list.length)];
  $('topicInput').value = randomChoice;
  $('topicInput').focus();
  validateComposer();
  toast('Inspiration loaded! Adjust as desired or submit.');
}

// ================= SHOWCASE GALLERY & DETAILS =================
function renderGallery() {
  // Render Categories Row
  const catRow = $('categoryRow');
  catRow.replaceChildren();

  categories.forEach(cat => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `category-chip ${activeCategory === cat ? 'active' : ''}`;
    chip.textContent = cat;
    chip.onclick = () => {
      activeCategory = cat;
      renderGallery();
    };
    catRow.append(chip);
  });

  // Filter showcases by category
  let items = showcases;
  if (activeCategory !== 'All Showcases') {
    items = items.filter(x => x.category === activeCategory);
  }

  // Render Masonry Cards
  const gallery = $('gallery');
  gallery.replaceChildren();

  if (!items.length) {
    const empty = document.createElement('div');
    empty.className = 'muted-task';
    empty.style.gridColumn = '1 / -1';
    empty.textContent = `No showcase items found for category "${activeCategory}".`;
    gallery.append(empty);
    return;
  }

  items.forEach(item => {
    const card = document.createElement('div');
    card.className = `gallery-card ${item.heightClass || 'height-standard'}`;
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');

    card.innerHTML = `
      <div class="gallery-card-banner ${item.style}">
        <span class="art-kicker">${item.kicker}</span>
        <h3>${item.title}</h3>
        <p>${item.line}</p>
        <span class="art-symbol">${item.symbol}</span>
      </div>
      <div class="gallery-card-body">
        <span class="card-cat-tag">${item.category}</span>
        <span class="card-kind-badge">
          <i>▧</i> ${item.kind}
        </span>
      </div>
    `;

    card.onclick = () => openShowcaseDialog(item);
    card.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openShowcaseDialog(item); } };
    gallery.append(card);
  });
}

function openShowcaseDialog(item) {
  const dlg = $('showcaseDialog');
  if (!dlg) return;

  $('showcaseCatBadge').textContent = item.category.toUpperCase();
  $('showcaseDialogTitle').textContent = item.title;
  $('showcaseDialogDesc').textContent = item.description || item.line;
  $('showcaseDialogKind').textContent = `${item.kind} Direction`;
  $('showcaseDialogDirection').textContent = item.line;

  const banner = $('showcaseDialogBanner');
  banner.className = `showcase-dialog-banner ${item.style}`;
  banner.innerHTML = `
    <span class="art-kicker">${item.kicker}</span>
    <h2>${item.title}</h2>
    <span class="art-symbol" style="position:absolute; right:20px; top:20px; font-size:36px; opacity:0.6;">${item.symbol}</span>
  `;

  $('useDirectionBtn').onclick = () => {
    dlg.close();
    useShowcaseDirection(item);
  };

  dlg.showModal();
}

function useShowcaseDirection(item) {
  // Gracefully adapt prompt if empty, or append template context
  if (!$('topicInput').value.trim()) {
    $('topicInput').value = `Create a ${item.title.toLowerCase()} project.`;
  }
  showcaseDirectionBrief = `Showcase Direction: ${item.title} (${item.category}). Visual theme: ${item.line}. Maintain clear typography and premium visual hierarchy.`;

  // Set appropriate mode
  if (item.kind === 'Slide') setMode('slides');
  else if (item.kind === 'Draft') setMode('draft');
  else if (item.kind === 'Long Scroll') setMode('long');
  else if (item.kind === 'Image') setMode('visual');

  validateComposer();
  window.scrollTo({ top: 0, behavior: 'smooth' });
  $('topicInput').focus();
  toast(`Applied direction: "${item.title}". Click submit to generate!`);
}

// ================= PROJECT & TASK CREATION =================
async function submitTask(event) {
  event?.preventDefault();
  const topic = $('topicInput').value.trim();
  if (!topic && !attachedSources.length) {
    $('topicInput').focus();
    return;
  }

  const btn = $('submitIdea');
  btn.disabled = true;
  btn.textContent = '…';

  const assembledContext = [
    showcaseDirectionBrief,
    preferences.audience && `Target Audience: ${preferences.audience}`,
    preferences.tone && `Writing Style: ${preferences.tone}`,
    preferences.visual && preferences.visual !== 'Let Dokie choose' && `Preferred Visual Theme: ${preferences.visual}`,
    ...attachedSources.map(s => `SOURCE (${s.name}):\n${s.text}`)
  ].filter(Boolean).join('\n\n');

  try {
    let resultOutput = null;

    if (activeMode === 'draft') {
      btn.textContent = 'Writing draft…';
      const tone = $('draftToneSelect').value;
      const format = $('draftFormatSelect').value;
      resultOutput = await api('/api/generate/draft', {
        topic: topic || 'Strategic Analysis Draft',
        tone,
        format,
        audience: preferences.audience || 'Executive Team',
        content: assembledContext
      });

      toast('Draft generated and saved to Library!');
      openPreviewModal(resultOutput);

    } else if (activeMode === 'long') {
      btn.textContent = 'Building scroll…';
      const length = $('scrollLengthSelect').value;
      const theme = $('scrollThemeSelect').value;
      resultOutput = await api('/api/generate/longscroll', {
        topic: topic || 'Comprehensive Guide',
        length,
        theme,
        audience: preferences.audience || 'Professional Audience',
        content: assembledContext
      });

      toast('Long scroll document generated!');
      openPreviewModal(resultOutput);

    } else if (activeMode === 'visual') {
      btn.textContent = 'Designing visual…';
      const aspectRatio = $('aspectRatioSelect').value;
      const style = $('artStyleSelect').value;
      resultOutput = await api('/api/generate/visual', {
        prompt: topic || 'Creative Studio Visual',
        style,
        aspectRatio
      });

      toast('Visual created and saved to Library!');
      openPreviewModal(resultOutput);

    } else {
      // Create Slides Mode
      const slideCount = Number($('slideCountSelect').value) || Number(preferences.slides) || 8;
      const slideTheme = $('slideThemeSelect').value || preferences.visual || 'forest';

      if (localStorage.getItem('dokie.creationEngine') === 'provider') {
        btn.textContent = 'Creating deck…';
        const deck = await api('/api/generate', {
          mode: 'ai',
          title: topic || 'Presentation Deck',
          prompt: assembledContext,
          count: slideCount,
          theme: slideTheme
        });
        localStorage.setItem('deck.lastDeck', deck.id);
        location.href = `/editor.html?id=${encodeURIComponent(deck.id)}`;
        return;
      } else {
        // Dokie Account / MCP mode
        btn.textContent = 'Starting Dokie task…';
        const res = await api('/api/dokie/create', {
          kind: 'presentation',
          topic,
          context: assembledContext
        });
        projects.unshift(res.project);
        renderRecentTasks();
        openTask(res.project);
        toast('Dokie task initiated!');
      }
    }

    // Reset composer state
    $('topicInput').value = '';
    attachedSources = [];
    showcaseDirectionBrief = '';
    renderAttachedSources();
    validateComposer();
    await refreshData();

  } catch (err) {
    toast(`Generation notice: ${err.message}`);
  } finally {
    btn.disabled = false;
    btn.textContent = '↑';
  }
}

// ================= LIBRARY MANAGEMENT =================
function setLibraryTab(tab) {
  currentLibraryTab = tab;
  $('libTabOutputs').classList.toggle('active', tab === 'outputs');
  $('libTabUploaded').classList.toggle('active', tab === 'uploaded');
  $('libTabOutputs').setAttribute('aria-selected', tab === 'outputs' ? 'true' : 'false');
  $('libTabUploaded').setAttribute('aria-selected', tab === 'uploaded' ? 'true' : 'false');
  renderLibrary();
}

function setLibraryViewLayout(view) {
  currentLibraryView = view;
  $('viewGridBtn').classList.toggle('active', view === 'grid');
  $('viewListBtn').classList.toggle('active', view === 'list');
  $('libraryGrid').hidden = view !== 'grid';
  $('libraryList').hidden = view !== 'list';
}

function renderLibrary() {
  const query = ($('searchInput')?.value || '').trim().toLowerCase();
  const typeFilter = $('typeFilter')?.value || 'all';
  const sortFilter = $('sortFilter')?.value || 'newest';

  const rawList = currentLibraryTab === 'outputs' ? libraryOutputs : libraryUploads;

  // Filter
  let filtered = rawList.filter(item => {
    const text = String(item.title || item.name || item.originalName || '').toLowerCase();
    const matchesQuery = !query || text.includes(query);
    if (!matchesQuery) return false;

    if (typeFilter !== 'all') {
      if (item.type !== typeFilter && item.format !== typeFilter && item.category !== typeFilter) {
        return false;
      }
    }
    return true;
  });

  // Sort
  filtered.sort((a, b) => {
    if (sortFilter === 'name') {
      const nameA = String(a.title || a.name || '').toLowerCase();
      const nameB = String(b.title || b.name || '').toLowerCase();
      return nameA.localeCompare(nameB);
    } else if (sortFilter === 'oldest') {
      return String(a.createdAt || a.updatedAt || '').localeCompare(String(b.createdAt || b.updatedAt || ''));
    } else {
      return String(b.createdAt || b.updatedAt || '').localeCompare(String(a.createdAt || a.updatedAt || ''));
    }
  });

  // Empty state handling
  const emptyWrap = $('libraryEmpty');
  if (!filtered.length) {
    emptyWrap.hidden = false;
    $('emptyTitle').textContent = query ? 'No matching items' : (currentLibraryTab === 'outputs' ? 'No outputs generated yet' : 'No uploaded files yet');
    $('emptySub').textContent = query ? 'Try adjusting your search or filters.' : (currentLibraryTab === 'outputs' ? 'Create a slide deck, draft, long scroll, or visual to see it here.' : 'Click "Upload file" to add reference documents or images.');
    $('libraryGrid').replaceChildren();
    $('libraryTableBody').replaceChildren();
    return;
  }
  emptyWrap.hidden = true;

  // Render Grid View
  const grid = $('libraryGrid');
  grid.replaceChildren();

  filtered.forEach(item => {
    const card = document.createElement('div');
    card.className = 'lib-card';

    const title = item.title || item.name || 'Untitled item';
    const typeLabel = item.format || item.type || item.category || 'File';
    const dateLabel = formatDate(item.updatedAt || item.createdAt);

    card.innerHTML = `
      <div class="lib-card-thumb">
        ${renderThumbnail(item)}
        <span class="lib-card-badge">${typeLabel}</span>
      </div>
      <div class="lib-card-info">
        <strong class="lib-card-title" title="${title}">${title}</strong>
        <div class="lib-card-meta">
          <span>${dateLabel}</span>
          <span>${item.count ? `${item.count} slides` : formatSize(item.size)}</span>
        </div>
      </div>
      <div class="lib-card-actions">
        <button class="lib-action-btn open-btn" type="button">${getPrimaryActionLabel(item)}</button>
        <button class="lib-more-btn" type="button" title="More options" aria-label="More options">•••</button>
      </div>
    `;

    card.querySelector('.open-btn').onclick = () => handleItemOpen(item);
    card.querySelector('.lib-more-btn').onclick = e => openItemContextMenu(e, item);

    grid.append(card);
  });

  // Render List View Table
  const tbody = $('libraryTableBody');
  tbody.replaceChildren();

  filtered.forEach(item => {
    const tr = document.createElement('tr');
    const title = item.title || item.name || 'Untitled item';
    const typeLabel = item.format || item.type || item.category || 'File';
    const dateLabel = formatDate(item.updatedAt || item.createdAt);
    const detailsLabel = item.count ? `${item.count} slides` : formatSize(item.size);

    tr.innerHTML = `
      <td class="col-thumb">
        <div class="table-thumb">${renderSmallIcon(item)}</div>
      </td>
      <td class="col-name"><strong>${title}</strong></td>
      <td class="col-type"><span class="card-cat-tag">${typeLabel}</span></td>
      <td class="col-date">${dateLabel}</td>
      <td class="col-size">${detailsLabel}</td>
      <td class="col-actions">
        <div class="table-actions">
          <button class="lib-action-btn open-table-btn" type="button">${getPrimaryActionLabel(item)}</button>
          <button class="lib-more-btn more-table-btn" type="button">•••</button>
        </div>
      </td>
    `;

    tr.querySelector('.open-table-btn').onclick = () => handleItemOpen(item);
    tr.querySelector('.more-table-btn').onclick = e => openItemContextMenu(e, item);

    tbody.append(tr);
  });
}

function renderThumbnail(item) {
  if (item.url && /\.(png|jpe?g|webp|svg)$/i.test(item.url)) {
    return `<img src="${item.url}" alt="${item.title || item.name}" loading="lazy">`;
  }
  if (item.coverImage) {
    return `<img src="${item.coverImage}" alt="${item.title || item.name}" loading="lazy">`;
  }
  // Styled fallback card
  const style = item.type === 'draft' ? 'art-red' : item.type === 'longscroll' ? 'art-green' : item.type === 'visual' ? 'art-purple' : 'art-blue';
  return `
    <div class="fallback-art ${style}">
      <span style="font-size:10px; opacity:0.8; letter-spacing:1px;">${(item.format || 'ITEM').toUpperCase()}</span>
      <strong style="font-size:14px; margin-top:4px; line-height:1.2;">${(item.title || item.name || '').slice(0, 36)}</strong>
    </div>
  `;
}

function renderSmallIcon(item) {
  if (item.url && /\.(png|jpe?g|webp|svg)$/i.test(item.url)) {
    return `<img src="${item.url}" alt="" style="width:100%; height:100%; object-fit:cover;">`;
  }
  const icons = { presentation: '▧', draft: '▤', longscroll: '☰', visual: '✧', export: '↓', Documents: '📄', Images: '🖼' };
  return icons[item.type] || icons[item.category] || '📁';
}

function getPrimaryActionLabel(item) {
  if (item.editorUrl || item.type === 'presentation') return 'Open Editor';
  if (item.type === 'draft') return 'Read Draft';
  if (item.type === 'longscroll') return 'View Scroll';
  if (item.type === 'visual') return 'View Image';
  if (item.type === 'export' || item.url) return 'Open / Download';
  return 'Preview';
}

function handleItemOpen(item) {
  if (item.editorUrl) {
    location.href = item.editorUrl;
  } else if (item.deckId) {
    location.href = `/editor.html?id=${encodeURIComponent(item.deckId)}`;
  } else if (item.type === 'presentation' && item.id) {
    location.href = `/editor.html?id=${encodeURIComponent(item.id)}`;
  } else if (item.projectId && item.projectUrl) {
    window.open(item.projectUrl, '_blank', 'noopener,noreferrer');
  } else if (item.type === 'draft' || item.type === 'longscroll' || item.type === 'visual' || item.draftData || item.scrollData) {
    openPreviewModal(item);
  } else if (item.url) {
    window.open(item.url, '_blank');
  } else {
    toast('No dedicated preview available.');
  }
}

function openItemContextMenu(event, item) {
  event.stopPropagation();
  selectedTaskItem = item;

  const menu = $('taskContextMenu');
  menu.hidden = false;
  menu.style.left = `${Math.min(event.clientX, window.innerWidth - 180)}px`;
  menu.style.top = `${Math.min(event.clientY, window.innerHeight - 150)}px`;

  // Tailor actions
  $('ctxOpenEditor').hidden = !(item.editorUrl || item.type === 'presentation');
  $('ctxOpenTask').textContent = '↗ Open item';
}

// ================= MODAL HANDLERS (PREVIEW, RENAME, DELETE) =================
function openPreviewModal(item) {
  const dlg = $('previewModal');
  const title = $('previewModalTitle');
  const overline = $('previewOverline');
  const body = $('previewModalBody');

  title.textContent = item.title || item.name || 'Preview';
  overline.textContent = (item.format || item.type || 'PREVIEW').toUpperCase();
  body.replaceChildren();

  if (item.type === 'draft' && item.draftData) {
    const d = item.draftData;
    let html = `
      <div style="margin-bottom:20px;">
        <h1 style="font-size:24px; margin-bottom:6px;">${d.title}</h1>
        ${d.subtitle ? `<p style="font-size:14px; color:#64748b; font-style:italic;">${d.subtitle}</p>` : ''}
      </div>
      ${d.executiveSummary ? `<div style="background:#f1f5f9; padding:14px; border-radius:8px; margin-bottom:20px;"><strong>Executive Summary:</strong><p style="margin:6px 0 0;">${d.executiveSummary}</p></div>` : ''}
    `;

    if (Array.isArray(d.sections)) {
      d.sections.forEach(s => {
        html += `
          <div style="margin-bottom:24px;">
            <h3 style="font-size:18px; border-bottom:1px solid #e2e8f0; padding-bottom:6px;">${s.heading}</h3>
            ${(s.paragraphs || []).map(p => `<p style="margin:8px 0;">${p}</p>`).join('')}
            ${s.keyTakeaway ? `<blockquote style="border-left:3px solid #2563eb; padding:6px 12px; margin:8px 0; background:#eff6ff;"><strong>Key Takeaway:</strong> ${s.keyTakeaway}</blockquote>` : ''}
          </div>
        `;
      });
    }

    if (d.conclusion) {
      html += `<div style="margin-top:20px;"><h4>Conclusion</h4><p>${d.conclusion}</p></div>`;
    }

    if (Array.isArray(d.recommendations) && d.recommendations.length) {
      html += `<h4>Recommendations</h4><ul>${d.recommendations.map(r => `<li>${r}</li>`).join('')}</ul>`;
    }

    body.innerHTML = html;

    $('copyPreviewBtn').hidden = false;
    $('copyPreviewBtn').onclick = () => {
      navigator.clipboard.writeText(item.content || body.innerText);
      toast('Draft text copied to clipboard!');
    };

    $('exportPreviewBtn').hidden = false;
    $('exportPreviewBtn').textContent = 'Download .md';
    $('exportPreviewBtn').onclick = () => {
      downloadBlob(new Blob([item.content || body.innerText], { type: 'text/markdown' }), `${(item.title || 'draft').replace(/[^\w-]/g, '_')}.md`);
    };

  } else if (item.type === 'longscroll' && item.scrollData) {
    const s = item.scrollData;
    let html = `
      <div style="padding:24px; border-radius:12px; background:${s.heroGradient || '#1e293b'}; color:#fff; margin-bottom:24px;">
        <span style="font-size:10px; letter-spacing:1px; opacity:0.8;">${s.eyebrow || 'LONG SCROLL GUIDE'}</span>
        <h1 style="font-size:26px; margin:8px 0 6px;">${s.title}</h1>
        <p style="font-size:13px; opacity:0.85;">${s.subtitle || ''} · ${s.readTime || ''}</p>
      </div>
    `;

    if (Array.isArray(s.chapters)) {
      s.chapters.forEach(ch => {
        html += `
          <div style="margin-bottom:32px; padding:18px; border:1px solid #e2e8f0; border-radius:10px; background:#fff;">
            <div style="display:flex; align-items:center; gap:8px; margin-bottom:8px;">
              <span style="font-size:12px; font-weight:700; background:#dbeafe; color:#1d4ed8; padding:2px 8px; border-radius:6px;">${ch.number || '01'}</span>
              <h2 style="font-size:18px; margin:0;">${ch.title}</h2>
            </div>
            <p style="color:#475569; font-size:13.5px;">${ch.lead || ''}</p>
            <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; margin:14px 0;">
              ${(ch.cards || []).map(c => `
                <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px;">
                  <div style="display:flex; justify-content:space-between; margin-bottom:4px;">
                    <strong style="font-size:13px;">${c.title}</strong>
                    <span style="font-size:12px; font-weight:700; color:#2563eb;">${c.stat || ''}</span>
                  </div>
                  <p style="font-size:11.5px; color:#64748b; margin:0;">${c.text}</p>
                </div>
              `).join('')}
            </div>
            ${ch.quote ? `<blockquote style="font-style:italic; border-left:3px solid #8b5cf6; padding:8px 12px; margin:10px 0; background:#faf5ff;">${ch.quote}</blockquote>` : ''}
            ${ch.takeaway ? `<div style="font-size:12px; font-weight:600; color:#059669; margin-top:8px;">✓ Key Takeaway: ${ch.takeaway}</div>` : ''}
          </div>
        `;
      });
    }

    body.innerHTML = html;
    $('copyPreviewBtn').hidden = false;
    $('copyPreviewBtn').onclick = () => {
      navigator.clipboard.writeText(body.innerText);
      toast('Guide text copied!');
    };
    $('exportPreviewBtn').hidden = false;
    $('exportPreviewBtn').textContent = 'Export HTML';
    $('exportPreviewBtn').onclick = () => {
      downloadBlob(new Blob([body.innerHTML], { type: 'text/html' }), `${(item.title || 'guide').replace(/[^\w-]/g, '_')}.html`);
    };

  } else if (item.type === 'visual' || (item.url && /\.(svg|png|jpe?g|webp)$/i.test(item.url))) {
    const imgUrl = item.url || item.coverImage;
    body.innerHTML = `
      <div class="preview-img-wrap">
        <img src="${imgUrl}" alt="${item.title || item.name}" style="max-height:65vh;">
      </div>
      <div style="text-align:center; margin-top:12px;">
        <span class="card-cat-tag">${item.metadata?.aspectRatio || 'Standard'}</span>
        <span class="card-cat-tag">${item.metadata?.style || 'Visual'}</span>
      </div>
    `;

    $('copyPreviewBtn').hidden = true;
    $('exportPreviewBtn').hidden = false;
    $('exportPreviewBtn').textContent = 'Download Image';
    $('exportPreviewBtn').onclick = () => {
      const a = document.createElement('a');
      a.href = imgUrl;
      a.download = item.filename || `${(item.title || 'visual').replace(/[^\w-]/g, '_')}.svg`;
      a.click();
    };

  } else {
    body.innerHTML = `
      <div style="padding:20px; background:#f8fafc; border-radius:8px;">
        <p><strong>Name:</strong> ${item.title || item.name}</p>
        <p><strong>Type:</strong> ${item.format || item.type || item.category}</p>
        <p><strong>Created:</strong> ${formatDate(item.createdAt)}</p>
        ${item.url ? `<p><a href="${item.url}" target="_blank" style="color:#2563eb; text-decoration:underline;">Direct link ↗</a></p>` : ''}
      </div>
    `;
    $('copyPreviewBtn').hidden = true;
    $('exportPreviewBtn').hidden = !item.url;
    if (item.url) {
      $('exportPreviewBtn').textContent = 'Download file';
      $('exportPreviewBtn').onclick = () => {
        const a = document.createElement('a');
        a.href = item.url;
        a.download = item.filename || item.name || 'file';
        a.click();
      };
    }
  }

  dlg.showModal();
}

function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

// Rename Item Action
function triggerRename(item) {
  selectedTaskItem = item;
  $('renameInput').value = item.title || item.name || item.topic || '';
  $('renameDialog').showModal();
  $('renameInput').focus();
}

async function handleRenameSubmit(e) {
  e.preventDefault();
  if (!selectedTaskItem) return;
  const newName = $('renameInput').value.trim();
  if (!newName) return;

  try {
    const isUpload = selectedTaskItem.filename && !selectedTaskItem.type;
    await api('/api/library/rename', {
      id: selectedTaskItem.id || selectedTaskItem.localId,
      newName,
      type: isUpload ? 'upload' : 'output'
    });

    toast('Item renamed successfully.');
    $('renameDialog').close();
    await refreshData();
  } catch (err) {
    toast(`Rename failed: ${err.message}`);
  }
}

// Delete Item Action
function triggerDelete(item) {
  selectedTaskItem = item;
  $('deleteConfirmMsg').textContent = `Are you sure you want to delete "${item.title || item.name || item.topic}"?`;
  $('deleteConfirmDialog').showModal();
}

async function handleDeleteConfirm() {
  if (!selectedTaskItem) return;
  try {
    const isUpload = selectedTaskItem.filename && !selectedTaskItem.type;
    await api('/api/library/delete', {
      id: selectedTaskItem.id || selectedTaskItem.localId,
      type: isUpload ? 'upload' : 'output'
    });

    toast('Item removed.');
    $('deleteConfirmDialog').close();
    await refreshData();
  } catch (err) {
    toast(`Delete failed: ${err.message}`);
  }
}

// ================= RECENT TASKS TREE & CONTEXT MENU =================
function renderRecentTasks() {
  const root = $('taskList');
  if (!root) return;
  root.replaceChildren();

  const allTasks = [...projects];
  $('taskCountBadge').textContent = String(allTasks.length);

  if (!allTasks.length) {
    const empty = document.createElement('div');
    empty.className = 'muted-task';
    empty.textContent = 'No recent tasks';
    root.append(empty);
    return;
  }

  allTasks.slice(0, 15).forEach(task => {
    const itemWrap = document.createElement('div');
    itemWrap.className = 'task-item-wrap';

    const row = document.createElement('div');
    const isSelected = activeProject?.localId === task.localId;
    row.className = `task-row ${isSelected ? 'active' : ''}`;
    row.title = task.topic || 'Workspace task';

    const hasOutputs = Array.isArray(task.outputs) && task.outputs.length > 0;
    const isExpanded = expandedTasks.has(task.localId);

    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'task-expand-btn';
    expandBtn.textContent = hasOutputs ? (isExpanded ? '▾' : '▸') : '';
    if (!hasOutputs) expandBtn.style.visibility = 'hidden';
    expandBtn.onclick = e => {
      e.stopPropagation();
      if (isExpanded) expandedTasks.delete(task.localId);
      else expandedTasks.add(task.localId);
      renderRecentTasks();
    };

    const typeGlyph = document.createElement('span');
    typeGlyph.className = 'task-type-glyph';
    typeGlyph.textContent = task.kind === 'image' ? '✧' : '▧';

    const nameText = document.createElement('span');
    nameText.className = 'task-name-text';
    nameText.textContent = task.topic || 'Untitled task';

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'task-more-btn';
    moreBtn.textContent = '•••';
    moreBtn.onclick = e => {
      e.stopPropagation();
      openItemContextMenu(e, task);
    };

    row.append(expandBtn, typeGlyph, nameText, moreBtn);
    row.onclick = () => openTask(task);

    itemWrap.append(row);

    // Expandable Children
    if (hasOutputs && isExpanded) {
      const childWrap = document.createElement('div');
      childWrap.className = 'task-children';

      task.outputs.forEach(out => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'task-child-pill';
        pill.innerHTML = `<span>▤</span> <span>${out.title || 'Generated Output'}</span>`;
        pill.onclick = e => {
          e.stopPropagation();
          handleItemOpen(out);
        };
        childWrap.append(pill);
      });
      itemWrap.append(childWrap);
    }

    root.append(itemWrap);
  });
}

function openTask(task) {
  activeProject = task;
  showView('task');

  $('taskTitle').textContent = (task.topic || 'Presentation task').slice(0, 60);
  $('taskPhase').textContent = task.status?.phase ? `Dokie · ${task.status.phase}` : 'Workspace task';

  // Render Chat Messages
  const msgRoot = $('taskMessages');
  msgRoot.replaceChildren();

  const userMsg = document.createElement('div');
  userMsg.className = 'message-user';
  userMsg.textContent = task.topic || 'Task prompt';
  msgRoot.append(userMsg);

  const status = task.status || {};
  let agentText = 'Your task is saved on this computer.';
  if (status.creditInsufficient) {
    agentText = 'Dokie reported insufficient credits on this provider account.';
  } else if (status.nextAction === 'wait_for_user') {
    agentText = 'Dokie is ready for your input or outline confirmation.';
  } else if (status.running) {
    agentText = 'Dokie is generating the presentation… Refresh status to inspect progress.';
  }

  const agentMsg = document.createElement('div');
  agentMsg.className = 'message-agent';
  agentMsg.textContent = agentText;
  msgRoot.append(agentMsg);

  // Render Output Area
  const outRoot = $('taskOutputBody');
  outRoot.replaceChildren();

  const link = safeUrl(task.projectUrl);
  if (link) {
    const a = document.createElement('a');
    a.className = 'btn primary-action';
    a.href = link;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'Open Dokie Project ↗';
    a.style.display = 'inline-block';
    a.style.marginBottom = '16px';
    outRoot.append(a);
  }

  const previewCard = document.createElement('div');
  previewCard.style.maxWidth = '640px';
  previewCard.style.aspectRatio = '16/9';
  previewCard.style.borderRadius = '12px';
  previewCard.style.background = 'linear-gradient(135deg, #0f172a, #1e293b)';
  previewCard.style.color = '#fff';
  previewCard.style.display = 'flex';
  previewCard.style.flexDirection = 'column';
  previewCard.style.justifyContent = 'center';
  previewCard.style.padding = '32px';
  previewCard.style.boxShadow = '0 10px 25px rgba(0,0,0,0.15)';

  previewCard.innerHTML = `
    <span style="font-size:10px; letter-spacing:1px; color:#93c5fd; font-weight:700;">LIVE PREVIEW</span>
    <h2 style="font-size:22px; margin:8px 0;">${task.topic || 'Presentation'}</h2>
    <p style="font-size:12px; color:#cbd5e1; margin:0;">${task.context ? task.context.slice(0, 140) + '…' : 'Structured presentation content.'}</p>
  `;
  outRoot.append(previewCard);

  renderRecentTasks();
}

// ================= DATA REFRESH & BOOTSTRAP =================
async function refreshData() {
  try {
    const [bootstrap, dokie, lib] = await Promise.all([
      api('/api/bootstrap'),
      api('/api/dokie/projects'),
      api('/api/library')
    ]);

    token = bootstrap.token;
    if ($('signOutBtn')) $('signOutBtn').hidden = !bootstrap.hosted;
    localStorage.setItem('dokie.frameToken', token);
    decks = bootstrap.decks || [];
    projects = dokie.projects || [];
    libraryOutputs = lib.outputs || [];
    libraryUploads = lib.uploads || [];

    // Update counts & badges
    const totalLib = libraryOutputs.length + libraryUploads.length;
    $('libraryBadge').textContent = String(totalLib);
    $('outputsCountBadge').textContent = String(libraryOutputs.length);
    $('uploadedCountBadge').textContent = String(libraryUploads.length);

    // Connection Status
    const connState = $('connectionText');
    const connDot = $('connectionDot');
    if (dokie.configured) {
      try {
        const health = await api('/api/dokie/health');
        const ready = health.tools && health.tools.includes('create_ppt');
        connDot.className = `status-dot ${ready ? 'on' : 'off'}`;
        connState.textContent = ready ? 'Dokie MCP connected' : 'Dokie offline';
      } catch {
        connDot.className = 'status-dot off';
        connState.textContent = 'Dokie connection failed';
      }
    } else {
      connDot.className = 'status-dot off';
      connState.textContent = 'Local only (No MCP token)';
    }

    renderRecentTasks();
    if (!$('libraryView').hidden) renderLibrary();

  } catch (err) {
    console.error('Refresh error:', err);
    $('connectionText').textContent = 'Workspace offline';
    $('connectionDot').className = 'status-dot off';
  }
}

// ================= MODELS, SOURCES & SETTINGS =================
function renderProviderProfiles() {
  const root = $('providerProfiles');
  root.replaceChildren();
  const activeId = localStorage.getItem('dokie.activeProvider');

  if (!providerProfiles.length) {
    root.innerHTML = '<div class="settings-empty">No custom models added yet. Add a local Ollama or OpenAI-compatible endpoint below.</div>';
    return;
  }

  providerProfiles.forEach(p => {
    const row = document.createElement('div');
    row.className = 'settings-row';
    const isActive = p.id === activeId;

    row.innerHTML = `
      <div class="settings-row-info">
        <strong>${p.name}</strong>
        <span>${p.model} · ${p.baseUrl}</span>
      </div>
      <div class="settings-row-actions">
        <button class="settings-small-button ${isActive ? 'selected' : ''}" type="button">${isActive ? 'Active' : 'Use'}</button>
        <button class="settings-small-button test-btn" type="button">Test</button>
        <button class="settings-small-button subtle-danger remove-btn" type="button">Remove</button>
      </div>
    `;

    row.querySelector('.settings-small-button:not(.test-btn):not(.remove-btn)').onclick = async () => {
      await activateProvider(p);
      renderProviderProfiles();
    };

    row.querySelector('.test-btn').onclick = async () => {
      const btn = row.querySelector('.test-btn');
      btn.textContent = 'Testing…';
      try {
        await activateProvider(p);
        await api('/api/provider/test');
        toast(`${p.name}: Connection verified successfully!`);
      } catch (e) {
        toast(`${p.name} test failed: ${e.message}`);
      } finally {
        btn.textContent = 'Test';
      }
    };

    row.querySelector('.remove-btn').onclick = () => {
      providerProfiles = providerProfiles.filter(x => x.id !== p.id);
      localStorage.setItem('dokie.providerProfiles', JSON.stringify(providerProfiles));
      if (isActive) {
        localStorage.removeItem('dokie.activeProvider');
        $('activeModelLabel').textContent = 'Local Model';
      }
      renderProviderProfiles();
      toast('Model profile removed.');
    };

    root.append(row);
  });
}

async function activateProvider(p) {
  const apiKey = sessionStorage.getItem(`dokie.key.${p.id}`) || '';
  await api('/api/provider', { baseUrl: p.baseUrl, model: p.model, apiKey });
  localStorage.setItem('dokie.activeProvider', p.id);
  $('activeModelLabel').textContent = p.name;
  toast(`${p.name} activated for generation.`);
}

function renderSourceProfiles() {
  const root = $('sourceProfiles');
  root.replaceChildren();

  if (!freeSources.length) {
    root.innerHTML = '<div class="settings-empty">No source connectors configured.</div>';
    return;
  }

  freeSources.forEach(s => {
    const row = document.createElement('div');
    row.className = 'settings-row source-row';

    row.innerHTML = `
      <label class="source-toggle">
        <input type="checkbox" ${s.enabled ? 'checked' : ''}>
        <span class="settings-row-info">
          <strong>${s.name}</strong>
          <span>${s.url}</span>
        </span>
      </label>
      <button class="settings-small-button subtle-danger remove-src-btn" type="button">Remove</button>
    `;

    row.querySelector('input').onchange = e => {
      s.enabled = e.target.checked;
      localStorage.setItem('dokie.freeSources', JSON.stringify(freeSources));
    };

    row.querySelector('.remove-src-btn').onclick = () => {
      freeSources = freeSources.filter(x => x.id !== s.id);
      localStorage.setItem('dokie.freeSources', JSON.stringify(freeSources));
      renderSourceProfiles();
    };

    root.append(row);
  });
}

// ================= EVENT LISTENERS & INITIALIZATION =================
function bindEvents() {
  // Navigation
  $('newTaskNav').onclick = () => showView('home');
  $('libraryNav').onclick = () => showView('library');
  $('collapseSidebar').onclick = () => document.body.classList.toggle('sidebar-collapsed');

  // Mode chips
  document.querySelectorAll('[data-create-mode]').forEach(btn => {
    btn.onclick = () => setMode(btn.dataset.createMode);
  });

  // Composer textarea
  $('topicInput').addEventListener('input', validateComposer);
  $('createForm').onsubmit = submitTask;
  $('inspireBtn').onclick = triggerInspiration;

  // Composer Attachment
  $('sourceUpload').onchange = e => {
    attachFiles([...e.target.files]);
    e.target.value = '';
  };

  // Source Shortcuts
  $('docShortcutBtn').onclick = () => $('sourceUpload').click();
  $('urlShortcutBtn').onclick = () => {
    $('urlImportTitle').textContent = `Import URL for ${activeMode}`;
    $('urlInput').value = '';
    $('urlImportStatus').textContent = '';
    $('urlImportDialog').showModal();
    $('urlInput').focus();
  };
  $('ytShortcutBtn').onclick = () => {
    $('urlImportTitle').textContent = `Import YouTube Video for ${activeMode}`;
    $('urlInput').value = '';
    $('urlImportStatus').textContent = '';
    $('urlImportDialog').showModal();
    $('urlInput').focus();
  };
  $('openSourcesShortcutBtn').onclick = () => {
    $('modelDialog').showModal();
    document.querySelector('[data-settings-tab="sources"]')?.click();
  };

  // URL Import Dialog Form
  $('urlImportForm').onsubmit = async e => {
    e.preventDefault();
    const url = $('urlInput').value.trim();
    if (!url) return;

    const btn = $('urlSubmitBtn');
    btn.textContent = 'Fetching…';
    btn.disabled = true;

    try {
      const data = await api('/api/sources/fetch-url', { url });
      attachedSources.push({
        id: crypto.randomUUID(),
        name: data.title || url,
        size: data.text?.length || 1024,
        text: data.text || ''
      });

      renderAttachedSources();
      validateComposer();
      $('urlImportDialog').close();
      toast(`Content extracted from "${data.title || url}".`);
    } catch (err) {
      $('urlImportStatus').textContent = err.message;
    } finally {
      btn.textContent = 'Extract content';
      btn.disabled = false;
    }
  };
  $('closeUrlDialog').onclick = () => $('urlImportDialog').close();
  $('urlCancelBtn').onclick = () => $('urlImportDialog').close();

  // Category horizontal scroll buttons
  $('catScrollLeft').onclick = () => { $('categoryRow').scrollBy({ left: -200, behavior: 'smooth' }); };
  $('catScrollRight').onclick = () => { $('categoryRow').scrollBy({ left: 200, behavior: 'smooth' }); };

  // Showcase Dialog
  $('closeShowcaseBtn').onclick = () => $('showcaseDialog').close();
  $('cancelShowcaseBtn').onclick = () => $('showcaseDialog').close();

  // Library Controls
  $('libTabOutputs').onclick = () => setLibraryTab('outputs');
  $('libTabUploaded').onclick = () => setLibraryTab('uploaded');
  $('viewGridBtn').onclick = () => setLibraryViewLayout('grid');
  $('viewListBtn').onclick = () => setLibraryViewLayout('list');
  $('searchInput').addEventListener('input', renderLibrary);
  $('typeFilter').addEventListener('change', renderLibrary);
  $('sortFilter').addEventListener('change', renderLibrary);

  // Library Upload Dialog
  $('libraryUploadBtn').onclick = () => $('libraryUploadDialog').showModal();
  $('closeLibUploadBtn').onclick = () => $('libraryUploadDialog').close();

  const dropZone = $('dropZone');
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('dragover'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    uploadLibraryFiles([...e.dataTransfer.files]);
  });
  $('libFileInput').onchange = e => {
    uploadLibraryFiles([...e.dataTransfer ? e.dataTransfer.files : e.target.files]);
    e.target.value = '';
  };

  // Preview Modal
  $('closePreviewBtn').onclick = () => $('previewModal').close();

  // Rename Dialog
  $('renameForm').onsubmit = handleRenameSubmit;
  $('closeRenameBtn').onclick = () => $('renameDialog').close();
  $('cancelRenameBtn').onclick = () => $('renameDialog').close();

  // Delete Confirm Dialog
  $('confirmDeleteBtn').onclick = handleDeleteConfirm;
  $('closeDeleteBtn').onclick = () => $('deleteConfirmDialog').close();
  $('cancelDeleteBtn').onclick = () => $('deleteConfirmDialog').close();

  // Context Menu Global Dismiss
  document.addEventListener('click', e => {
    const menu = $('taskContextMenu');
    if (menu && !menu.contains(e.target)) {
      menu.hidden = true;
    }
  });

  // Context Menu Actions
  $('ctxOpenTask').onclick = () => {
    $('taskContextMenu').hidden = true;
    if (selectedTaskItem) handleItemOpen(selectedTaskItem);
  };
  $('ctxOpenEditor').onclick = () => {
    $('taskContextMenu').hidden = true;
    if (selectedTaskItem) handleItemOpen(selectedTaskItem);
  };
  $('ctxRenameTask').onclick = () => {
    $('taskContextMenu').hidden = true;
    if (selectedTaskItem) triggerRename(selectedTaskItem);
  };
  $('ctxDeleteTask').onclick = () => {
    $('taskContextMenu').hidden = true;
    if (selectedTaskItem) triggerDelete(selectedTaskItem);
  };

  // Topbar Settings
  $('personalizeBtn').onclick = () => {
    $('prefAudience').value = preferences.audience || '';
    $('prefTone').value = preferences.tone || 'Clear and professional';
    $('prefVisual').value = preferences.visual || 'Let Dokie choose';
    $('prefSlides').value = preferences.slides || 8;
    $('personalizationDialog').showModal();
  };

  $('savePrefs').onclick = () => {
    preferences = {
      audience: $('prefAudience').value.trim(),
      tone: $('prefTone').value,
      visual: $('prefVisual').value,
      slides: $('prefSlides').value
    };
    localStorage.setItem('dokie.preferences', JSON.stringify(preferences));
    $('personalizationDialog').close();
    toast('Personalization preferences saved!');
  };

  $('resetPrefs').onclick = () => {
    preferences = {};
    localStorage.removeItem('dokie.preferences');
    $('prefAudience').value = '';
    $('prefTone').value = 'Clear and professional';
    $('prefVisual').value = 'Let Dokie choose';
    $('prefSlides').value = 8;
    toast('Preferences reset to default.');
  };

  // Model & Sources Dialog
  $('modelBtn').onclick = () => {
    renderProviderProfiles();
    renderSourceProfiles();
    $('modelDialog').showModal();
  };
  $('settingsBtn').onclick = () => $('modelBtn').click();
  $('signOutBtn').onclick = async () => {
    try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }); } finally { location.replace('/'); }
  };
  $('creditsBtn').onclick = () => $('modelBtn').click();
  $('closeIntegrations').onclick = () => $('modelDialog').close();

  $('helpBtn').onclick = () => {
    toast('Dokie Studio · Ctrl+B toggles sidebar, click cards for instant direction.');
  };

  document.querySelectorAll('[data-settings-tab]').forEach(btn => {
    btn.onclick = () => {
      document.querySelectorAll('[data-settings-tab]').forEach(x => x.classList.toggle('active', x === btn));
      $('modelsPanel').hidden = btn.dataset.settingsTab !== 'models';
      $('sourcesPanel').hidden = btn.dataset.settingsTab !== 'sources';
    };
  });

  $('providerProfileForm').onsubmit = async e => {
    e.preventDefault();
    const name = $('profileName').value.trim();
    const model = $('profileModel').value.trim();
    const baseUrl = $('profileUrl').value.trim();
    const key = $('profileKey').value.trim();

    try {
      const u = new URL(baseUrl);
      if (!['http:', 'https:'].includes(u.protocol)) throw new Error('Use HTTP or HTTPS');
    } catch {
      $('profileStatus').textContent = 'Please enter a valid URL.';
      return;
    }

    const id = crypto.randomUUID();
    const profile = { id, name, model, baseUrl };
    providerProfiles.push(profile);
    if (key) sessionStorage.setItem(`dokie.key.${id}`, key);
    localStorage.setItem('dokie.providerProfiles', JSON.stringify(providerProfiles));

    $('providerProfileForm').reset();
    renderProviderProfiles();
    await activateProvider(profile);
  };

  $('sourceProfileForm').onsubmit = e => {
    e.preventDefault();
    const name = $('sourceName').value.trim();
    const url = $('sourceUrl').value.trim();
    if (!name || !url) return;

    freeSources.push({ id: crypto.randomUUID(), name, url, enabled: true });
    localStorage.setItem('dokie.freeSources', JSON.stringify(freeSources));
    $('sourceProfileForm').reset();
    renderSourceProfiles();
    toast(`Source "${name}" added.`);
  };

  $('resetFreeSources').onclick = () => {
    freeSources = starterSources.map(s => ({ ...s }));
    localStorage.setItem('dokie.freeSources', JSON.stringify(freeSources));
    renderSourceProfiles();
    toast('Starter sources restored.');
  };

  // Task Details Navigation
  $('backToTasks').onclick = () => showView('home');
  $('openInEditorBtn').onclick = () => {
    if (decks[0]?.id) location.href = `/editor.html?id=${encodeURIComponent(decks[0].id)}`;
    else location.href = '/editor.html';
  };
  $('refreshTaskBtn').onclick = async () => {
    if (!activeProject?.projectId) return toast('Task updated.');
    try {
      const res = await api('/api/dokie/status', {
        projectId: activeProject.projectId,
        projectUrl: activeProject.projectUrl
      });
      if (res.project) Object.assign(activeProject, res.project);
      openTask(activeProject);
      toast('Status updated.');
    } catch (e) {
      toast(`Refresh: ${e.message}`);
    }
  };

  // Browser History popstate
  window.addEventListener('popstate', e => {
    const params = new URLSearchParams(location.search);
    const view = params.get('view');
    const tab = params.get('tab');
    const taskId = params.get('task');

    if (view === 'library') {
      if (tab === 'uploaded') setLibraryTab('uploaded');
      else setLibraryTab('outputs');
      showView('library', false);
    } else if (taskId) {
      const task = projects.find(p => p.localId === taskId || p.projectId === taskId);
      if (task) openTask(task);
      else showView('home', false);
    } else {
      showView('home', false);
    }
  });

  // Keyboard shortcut Ctrl+B for sidebar
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
      e.preventDefault();
      document.body.classList.toggle('sidebar-collapsed');
    }
  });
}

async function uploadLibraryFiles(files) {
  if (!files || !files.length) return;
  const progressWrap = $('uploadProgressContainer');
  const progressBar = $('uploadProgressBar');
  const statusText = $('uploadStatusText');

  progressWrap.hidden = false;
  progressBar.style.width = '30%';
  statusText.textContent = `Uploading ${files.length} file(s)…`;

  for (let i = 0; i < files.length; i++) {
    const file = files[i];
    try {
      const base64 = await fileToBase64(file);
      progressBar.style.width = `${Math.round(((i + 0.5) / files.length) * 100)}%`;
      await api('/api/library/upload', { name: file.name, data: base64 });
    } catch (err) {
      toast(`Upload error for ${file.name}: ${err.message}`);
    }
  }

  progressBar.style.width = '100%';
  statusText.textContent = 'Upload complete!';
  setTimeout(() => {
    progressWrap.hidden = true;
    progressBar.style.width = '0%';
    $('libraryUploadDialog').close();
    setLibraryTab('uploaded');
    refreshData();
    toast('File(s) uploaded to Library.');
  }, 600);
}

// Initial Bootstrapping
async function init() {
  // Restore preferences & profiles
  try { preferences = JSON.parse(localStorage.getItem('dokie.preferences') || '{}'); } catch {}
  try { providerProfiles = JSON.parse(localStorage.getItem('dokie.providerProfiles') || '[]'); } catch {}
  try { freeSources = JSON.parse(localStorage.getItem('dokie.freeSources') || 'null') || starterSources; } catch { freeSources = starterSources; }

  const activeProfile = providerProfiles.find(p => p.id === localStorage.getItem('dokie.activeProvider'));
  if (activeProfile) $('activeModelLabel').textContent = activeProfile.name;

  bindEvents();
  setMode('slides');
  renderGallery();

  await refreshData();

  // The backend provider lives in memory, so restore the selected profile after a server restart.
  if (activeProfile) {
    try {
      await api('/api/provider', {
        baseUrl: activeProfile.baseUrl,
        model: activeProfile.model,
        apiKey: sessionStorage.getItem(`dokie.key.${activeProfile.id}`) || ''
      });
    } catch (err) {
      console.warn('Could not restore the active model profile:', err);
    }
  }

  // Handle Initial Route
  const params = new URLSearchParams(location.search);
  if (params.get('view') === 'library') {
    if (params.get('tab') === 'uploaded') setLibraryTab('uploaded');
    showView('library', false);
  } else if (params.has('task')) {
    const taskId = params.get('task');
    const task = projects.find(p => p.localId === taskId || p.projectId === taskId);
    if (task) openTask(task);
    else showView('home', false);
  } else {
    showView('home', false);
  }
}

init();
