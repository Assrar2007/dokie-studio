import { fs } from './storage.mjs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export async function initLibraryStore(dataDir, publicDir) {
  const uploadsMetaFile = path.join(dataDir, 'library-uploads.json');
  const outputsMetaFile = path.join(dataDir, 'library-outputs.json');
  const draftsDir = path.join(dataDir, 'drafts');
  const longscrollsDir = path.join(dataDir, 'longscrolls');

  await fs.mkdir(draftsDir, { recursive: true });
  await fs.mkdir(longscrollsDir, { recursive: true });
  await fs.mkdir(path.join(publicDir, 'uploads'), { recursive: true });

  // Initialize uploads metadata if not exists, and seed with existing uploads
  let uploads = [];
  try {
    uploads = JSON.parse(await fs.readFile(uploadsMetaFile, 'utf8'));
  } catch {
    uploads = [];
  }

  // Scan public/uploads for existing files not yet registered
  try {
    const existingFiles = await fs.readdir(path.join(publicDir, 'uploads'));
    const registeredUrls = new Set(uploads.map(u => u.url));
    let added = false;
    for (const file of existingFiles) {
      const url = '/uploads/' + file;
      if (!registeredUrls.has(url)) {
        const ext = path.extname(file).toLowerCase();
        const stat = await fs.stat(path.join(publicDir, 'uploads', file)).catch(() => null);
        const isImg = ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext);
        uploads.push({
          id: randomUUID(),
          name: file.replace(/^[a-f0-9-]{36}\./i, ''),
          originalName: file,
          filename: file,
          url,
          size: stat?.size || 0,
          mimeType: isImg ? (ext === '.png' ? 'image/png' : ext === '.svg' ? 'image/svg+xml' : 'image/jpeg') : 'application/octet-stream',
          category: isImg ? 'Images' : 'Documents',
          createdAt: stat?.mtime ? stat.mtime.toISOString() : new Date().toISOString()
        });
        added = true;
      }
    }
    if (added || !uploads.length) {
      await fs.writeFile(uploadsMetaFile, JSON.stringify(uploads, null, 2));
    }
  } catch (err) {
    console.error('Error scanning public/uploads:', err.message);
  }

  // Initialize outputs metadata if not exists
  let outputs = [];
  try {
    outputs = JSON.parse(await fs.readFile(outputsMetaFile, 'utf8'));
  } catch {
    outputs = [];
    await fs.writeFile(outputsMetaFile, JSON.stringify(outputs, null, 2));
  }
}

export async function getLibrary(dataDir, publicDir, rootDir) {
  const uploadsMetaFile = path.join(dataDir, 'library-uploads.json');
  const outputsMetaFile = path.join(dataDir, 'library-outputs.json');
  const dokieProjectsFile = path.join(dataDir, 'dokie-projects.json');

  let uploads = [];
  try {
    uploads = JSON.parse(await fs.readFile(uploadsMetaFile, 'utf8'));
  } catch {
    uploads = [];
  }

  let customOutputs = [];
  try {
    customOutputs = JSON.parse(await fs.readFile(outputsMetaFile, 'utf8'));
  } catch {
    customOutputs = [];
  }

  // Scan local slide decks
  const decks = [];
  try {
    const dataFiles = await fs.readdir(dataDir);
    for (const file of dataFiles) {
      if (file.endsWith('.json') && !['dokie-projects.json', 'library-uploads.json', 'library-outputs.json'].includes(file)) {
        try {
          const raw = JSON.parse(await fs.readFile(path.join(dataDir, file), 'utf8'));
          if (Array.isArray(raw.slides)) {
            decks.push({
              id: raw.id || file.replace('.json', ''),
              title: raw.title || 'Untitled presentation',
              type: 'presentation',
              format: 'Deck',
              count: raw.slides.length,
              theme: raw.theme || 'forest',
              coverImage: raw.slides[0]?.background || '/assets/campus.png',
              updatedAt: raw.updatedAt || new Date().toISOString(),
              createdAt: raw.createdAt || raw.updatedAt || new Date().toISOString(),
              editorUrl: `/editor.html?id=${encodeURIComponent(raw.id || file.replace('.json', ''))}`
            });
          }
        } catch {}
      }
    }
  } catch {}

  // Scan Dokie projects
  let dokieProjects = [];
  try {
    const rawProjects = JSON.parse(await fs.readFile(dokieProjectsFile, 'utf8'));
    dokieProjects = rawProjects.map(p => ({
      id: p.localId || randomUUID(),
      title: p.topic || 'Dokie project',
      type: p.kind === 'image' ? 'visual' : 'presentation',
      format: p.kind === 'image' ? 'Image' : 'Dokie Deck',
      projectId: p.projectId,
      projectUrl: p.projectUrl,
      status: p.status,
      count: p.status?.slidesCount || (p.kind === 'image' ? 1 : 8),
      coverImage: p.kind === 'image' ? '/assets/audit.png' : '/assets/campus.png',
      updatedAt: p.updatedAt || p.createdAt || new Date().toISOString(),
      createdAt: p.createdAt || new Date().toISOString()
    }));
  } catch {}

  // Scan exports folder for generated PPTX/HTML files
  const exportItems = [];
  try {
    const exportsDir = path.join(rootDir, 'exports');
    const exportFiles = await fs.readdir(exportsDir);
    for (const file of exportFiles) {
      if (file.endsWith('.pptx') || file.endsWith('.html') || file.endsWith('.pdf')) {
        const stat = await fs.stat(path.join(exportsDir, file)).catch(() => null);
        exportItems.push({
          id: 'export-' + file,
          title: file.replace(/\.[^.]+$/, '').replaceAll('-', ' '),
          type: 'export',
          format: file.endsWith('.pptx') ? 'PowerPoint' : file.endsWith('.html') ? 'Portable HTML' : 'PDF',
          url: `/exports/${encodeURIComponent(file)}`,
          filename: file,
          size: stat?.size || 0,
          updatedAt: stat?.mtime ? stat.mtime.toISOString() : new Date().toISOString(),
          createdAt: stat?.birthtime ? stat.birthtime.toISOString() : new Date().toISOString()
        });
      }
    }
  } catch {}

  // Combine outputs
  const allOutputs = [
    ...customOutputs,
    ...decks,
    ...dokieProjects,
    ...exportItems
  ].sort((a, b) => String(b.updatedAt || b.createdAt).localeCompare(String(a.updatedAt || a.createdAt)));

  return {
    outputs: allOutputs,
    uploads: uploads.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
  };
}

export async function addUpload(dataDir, publicDir, { name, data, category }) {
  const uploadsMetaFile = path.join(dataDir, 'library-uploads.json');
  const buf = Buffer.from(String(data || ''), 'base64');
  if (buf.length > 25 * 1024 * 1024) {
    throw new Error('Keep upload files below 25 MB.');
  }

  const cleanName = path.basename(name || 'file').replace(/[^\w.-]/g, '_');
  const ext = path.extname(cleanName).toLowerCase();
  const id = randomUUID();
  const filename = `${id}${ext}`;
  const dest = path.join(publicDir, 'uploads', filename);

  await fs.writeFile(dest, buf);

  const isImg = ['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(ext);
  const mimeType = isImg
    ? (ext === '.png' ? 'image/png' : ext === '.svg' ? 'image/svg+xml' : 'image/jpeg')
    : (ext === '.pdf' ? 'application/pdf' : ext === '.docx' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : ext === '.pptx' ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation' : 'text/plain');

  const uploadItem = {
    id,
    name: cleanName,
    originalName: cleanName,
    filename,
    url: '/uploads/' + filename,
    size: buf.length,
    mimeType,
    category: category || (isImg ? 'Images' : 'Documents'),
    createdAt: new Date().toISOString()
  };

  let uploads = [];
  try {
    uploads = JSON.parse(await fs.readFile(uploadsMetaFile, 'utf8'));
  } catch {
    uploads = [];
  }
  uploads.unshift(uploadItem);
  await fs.writeFile(uploadsMetaFile, JSON.stringify(uploads, null, 2));

  return uploadItem;
}

export async function renameLibraryItem(dataDir, { id, newName, type }) {
  if (!newName || !newName.trim()) throw new Error('Name cannot be empty.');
  const trimmed = newName.trim().slice(0, 160);

  if (type === 'upload') {
    const uploadsMetaFile = path.join(dataDir, 'library-uploads.json');
    let uploads = JSON.parse(await fs.readFile(uploadsMetaFile, 'utf8'));
    const item = uploads.find(u => u.id === id);
    if (!item) throw new Error('Uploaded item not found.');
    item.name = trimmed;
    await fs.writeFile(uploadsMetaFile, JSON.stringify(uploads, null, 2));
    return item;
  } else {
    // Check if it's a slide deck
    const deckFile = path.join(dataDir, id + '.json');
    try {
      const deck = JSON.parse(await fs.readFile(deckFile, 'utf8'));
      deck.title = trimmed;
      deck.updatedAt = new Date().toISOString();
      await fs.writeFile(deckFile, JSON.stringify(deck, null, 2));
      return { id, title: trimmed };
    } catch {}

    // Check custom outputs
    const outputsMetaFile = path.join(dataDir, 'library-outputs.json');
    try {
      let outputs = JSON.parse(await fs.readFile(outputsMetaFile, 'utf8'));
      const item = outputs.find(o => o.id === id);
      if (item) {
        item.title = trimmed;
        item.updatedAt = new Date().toISOString();
        await fs.writeFile(outputsMetaFile, JSON.stringify(outputs, null, 2));
        return item;
      }
    } catch {}

    // Check Dokie projects
    const dokieProjectsFile = path.join(dataDir, 'dokie-projects.json');
    try {
      let projects = JSON.parse(await fs.readFile(dokieProjectsFile, 'utf8'));
      const project = projects.find(p => p.localId === id || p.projectId === id);
      if (project) {
        project.topic = trimmed;
        project.updatedAt = new Date().toISOString();
        await fs.writeFile(dokieProjectsFile, JSON.stringify(projects, null, 2));
        return { id, title: trimmed };
      }
    } catch {}

    throw new Error('Item not found.');
  }
}

export async function deleteLibraryItem(dataDir, publicDir, { id, type }) {
  if (type === 'upload') {
    const uploadsMetaFile = path.join(dataDir, 'library-uploads.json');
    let uploads = JSON.parse(await fs.readFile(uploadsMetaFile, 'utf8'));
    const item = uploads.find(u => u.id === id);
    if (item) {
      uploads = uploads.filter(u => u.id !== id);
      await fs.writeFile(uploadsMetaFile, JSON.stringify(uploads, null, 2));
      // Delete file from public/uploads if exists
      if (item.filename) {
        await fs.unlink(path.join(publicDir, 'uploads', item.filename)).catch(() => {});
      }
      return { success: true, id };
    }
  } else {
    // Check custom outputs
    const outputsMetaFile = path.join(dataDir, 'library-outputs.json');
    try {
      let outputs = JSON.parse(await fs.readFile(outputsMetaFile, 'utf8'));
      if (outputs.some(o => o.id === id)) {
        outputs = outputs.filter(o => o.id !== id);
        await fs.writeFile(outputsMetaFile, JSON.stringify(outputs, null, 2));
        return { success: true, id };
      }
    } catch {}

    // Check if it's a slide deck (except sustainability-example)
    if (id !== 'sustainability-example') {
      const deckFile = path.join(dataDir, id + '.json');
      try {
        await fs.unlink(deckFile);
        return { success: true, id };
      } catch {}
    }

    // Check Dokie projects
    const dokieProjectsFile = path.join(dataDir, 'dokie-projects.json');
    try {
      let projects = JSON.parse(await fs.readFile(dokieProjectsFile, 'utf8'));
      if (projects.some(p => p.localId === id || p.projectId === id)) {
        projects = projects.filter(p => p.localId !== id && p.projectId !== id);
        await fs.writeFile(dokieProjectsFile, JSON.stringify(projects, null, 2));
        return { success: true, id };
      }
    } catch {}
  }
  return { success: true, id };
}

export async function saveOutput(dataDir, outputItem) {
  const outputsMetaFile = path.join(dataDir, 'library-outputs.json');
  let outputs = [];
  try {
    outputs = JSON.parse(await fs.readFile(outputsMetaFile, 'utf8'));
  } catch {
    outputs = [];
  }
  outputs.unshift(outputItem);
  await fs.writeFile(outputsMetaFile, JSON.stringify(outputs, null, 2));
  return outputItem;
}

export async function generateDraft({ topic, tone = 'Clear and professional', format = 'Structured Article', audience = 'Professional', content = '', templateContext = '' }, callAIFn) {
  const id = randomUUID();
  const title = topic.trim();

  let generated = null;
  if (typeof callAIFn === 'function') {
    try {
      const prompt = `You are an expert executive speechwriter and content architect.
Create a structured, complete, high-impact draft for the following topic:
Topic: ${title}
Tone: ${tone}
Target Format: ${format}
Target Audience: ${audience}
${templateContext ? `Direction & Style Notes: ${templateContext}\n` : ''}
${content ? `Source reference material:\n${content.slice(0, 40000)}\n` : ''}

Return JSON with this schema:
{
  "title": string,
  "subtitle": string,
  "executiveSummary": string,
  "sections": [
    {
      "heading": string,
      "paragraphs": [ string ],
      "keyTakeaway": string
    }
  ],
  "conclusion": string,
  "recommendations": [ string ],
  "sources": [ string ]
}`;
      const raw = await callAIFn(prompt);
      if (raw && raw.sections) generated = raw;
    } catch (e) {
      console.warn('AI draft generation fallback triggered:', e.message);
    }
  }

  if (!generated) {
    // High-quality structured template generation
    const sections = [
      {
        heading: 'Strategic Foundation & Background',
        paragraphs: [
          `In evaluating "${title}", the primary priority is establishing clarity across both near-term objectives and long-term implications for ${audience.toLowerCase()}. Contemporary frameworks require agile alignment between core strategic pillars and practical day-to-day execution.`,
          `Evidence from current domain practices demonstrates that sustainable success relies heavily on transparent communication, grounded benchmarks, and purposeful resource allocation.`
        ],
        keyTakeaway: `Clear foundational principles reduce ambiguity and empower ${audience.toLowerCase()} to act with conviction.`
      },
      {
        heading: 'Key Opportunities & Operational Dynamics',
        paragraphs: [
          `Key initiatives must address operational friction points while identifying high-leverage growth vectors. Integrating automated feedback loops ensures consistent performance across diverse operational environments.`,
          `Furthermore, cross-disciplinary collaboration enhances resiliency and fosters an ecosystem where innovation thrives alongside rigorous governance.`
        ],
        keyTakeaway: 'Focusing on high-leverage levers creates compounding value over time.'
      },
      {
        heading: 'Implementation Roadmap & Risk Mitigation',
        paragraphs: [
          `Executing this initiative requires phased milestones, proactive risk assessments, and defined success metrics. By structuring rollout in incremental iterations, teams can validate assumptions before full-scale deployment.`,
          `Mitigation strategies should anticipate resource constraints, communication latency, and technological dependencies.`
        ],
        keyTakeaway: 'Phased execution with empirical checkpoints minimizes exposure and maximizes velocity.'
      }
    ];

    generated = {
      title,
      subtitle: `A strategic ${format.toLowerCase()} tailored for ${audience.toLowerCase()} in a ${tone.toLowerCase()} tone`,
      executiveSummary: `This executive draft synthesizes critical considerations surrounding ${title}. It outlines strategic drivers, core implementation milestones, and actionable recommendations to achieve measurable outcomes.`,
      sections,
      conclusion: `By aligning stakeholders around these structured priorities, organizations can turn strategic intent into repeatable, high-impact execution.`,
      recommendations: [
        'Establish a cross-functional working group to oversee primary deliverables.',
        'Define key performance indicators (KPIs) and report progress at bi-weekly checkpoints.',
        'Incorporate ongoing user and stakeholder feedback into quarterly review cycles.'
      ],
      sources: [
        'Internal Strategy Review & Domain Frameworks',
        'Industry Benchmark Guidelines & Best Practices'
      ]
    };
  }

  const output = {
    id,
    title: generated.title || title,
    type: 'draft',
    format: 'Draft',
    subtitle: generated.subtitle,
    draftData: generated,
    content: formatDraftMarkdown(generated),
    metadata: {
      tone,
      format,
      audience,
      wordCount: countWords(formatDraftMarkdown(generated))
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  return output;
}

export async function generateLongScroll({ topic, length = 'Standard guide (~6 min)', theme = 'Editorial magazine', audience = 'General audience', content = '' }, callAIFn) {
  const id = randomUUID();
  const title = topic.trim();

  let generated = null;
  if (typeof callAIFn === 'function') {
    try {
      const prompt = `Create a rich, beautiful, multi-chapter Long Scroll story and guide for the topic: "${title}".
Audience: ${audience}
Length: ${length}
Theme: ${theme}
${content ? `Source material:\n${content.slice(0, 40000)}\n` : ''}

Return JSON with this schema:
{
  "title": string,
  "eyebrow": string,
  "subtitle": string,
  "readTime": string,
  "heroGradient": string,
  "chapters": [
    {
      "number": string,
      "title": string,
      "lead": string,
      "cards": [
        { "title": string, "text": string, "stat": string, "badge": string }
      ],
      "quote": string,
      "takeaway": string
    }
  ],
  "summary": string,
  "footerCallout": string
}`;
      const raw = await callAIFn(prompt);
      if (raw && raw.chapters) generated = raw;
    } catch (e) {
      console.warn('Long scroll AI generation fallback:', e.message);
    }
  }

  if (!generated) {
    generated = {
      title,
      eyebrow: 'DEEP DIVE & COMPREHENSIVE GUIDE',
      subtitle: `A continuous, visually structured exploration designed for ${audience.toLowerCase()}`,
      readTime: length.includes('Short') ? '3 min read' : length.includes('In-depth') ? '10 min read' : '6 min read',
      heroGradient: theme.includes('Tech') ? 'linear-gradient(135deg, #0d1b2a, #1b263b)' : theme.includes('Product') ? 'linear-gradient(135deg, #1b4332, #2d6a4f)' : 'linear-gradient(135deg, #1f2937, #374151)',
      chapters: [
        {
          number: '01',
          title: 'The Landscape & Emerging Imperatives',
          lead: `Understanding the forces reshaping ${title} and why foundational principles matter now more than ever.`,
          cards: [
            {
              title: 'Shifting Paradigms',
              text: 'Modern workflows demand agility and high-bandwidth feedback loops between strategy and frontline teams.',
              stat: '84%',
              badge: 'Consensus'
            },
            {
              title: 'Efficiency Vectors',
              text: 'Streamlining communication and eliminating friction directly translates into accelerated project velocity.',
              stat: '3.2x',
              badge: 'Multiplier'
            }
          ],
          quote: '“Clarity of purpose is the catalyst that transforms complex ambiguity into focused forward momentum.”',
          takeaway: 'Begin with clear boundaries and unambiguous success criteria.'
        },
        {
          number: '02',
          title: 'Architecting Scalable Execution',
          lead: 'Transforming strategic concepts into robust, measurable operational workflows.',
          cards: [
            {
              title: 'Modular Components',
              text: 'Breaking objectives into self-contained workstreams fosters ownership and rapid troubleshooting.',
              stat: '100%',
              badge: 'Modular'
            },
            {
              title: 'Continuous Governance',
              text: 'Iterative audits ensure alignment with overarching compliance and quality benchmarks.',
              stat: '99.4%',
              badge: 'Integrity'
            }
          ],
          quote: '“Excellence is never an accident; it is the natural result of high intention, sincere effort, and intelligent execution.”',
          takeaway: 'Standardize the repeatable processes so creativity can focus where it matters most.'
        },
        {
          number: '03',
          title: 'Long-Term Impact & Future Outlook',
          lead: 'Sustaining competitive differentiation and community value through resilient design.',
          cards: [
            {
              title: 'Ecosystem Resonance',
              text: 'Sustainable solutions create compounding dividends across all participant touchpoints.',
              stat: '5yr+',
              badge: 'Horizon'
            },
            {
              title: 'Adaptability Factor',
              text: 'Architectures engineered for modular flexibility thrive through unforeseen market evolutions.',
              stat: 'Resilient',
              badge: 'Architecture'
            }
          ],
          quote: '“The best way to predict the future is to design an infrastructure capable of evolving with it.”',
          takeaway: 'Design today for the scale and complexity of tomorrow.'
        }
      ],
      summary: `In summary, mastering ${title} is a journey of disciplined synthesis, iterative execution, and clear communication.`,
      footerCallout: 'Ready to bring this vision to your team? Export or share this interactive guide.'
    };
  }

  const output = {
    id,
    title: generated.title || title,
    type: 'longscroll',
    format: 'Long Scroll',
    subtitle: generated.subtitle,
    scrollData: generated,
    metadata: {
      length,
      theme,
      audience,
      chapterCount: generated.chapters.length
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  return output;
}

export async function generateVisual({ prompt, style = 'Editorial photography', aspectRatio = '16:9', referenceImage = '' }, publicDir) {
  const id = randomUUID();
  const cleanTitle = prompt.trim().slice(0, 80);

  // Determine dimensions based on aspect ratio
  let width = 1280, height = 720;
  if (aspectRatio === '1:1') { width = 900; height = 900; }
  else if (aspectRatio === '9:16') { width = 720; height = 1280; }
  else if (aspectRatio === '4:3') { width = 960; height = 720; }

  // Select palette based on style
  let bg1 = '#0f172a', bg2 = '#1e293b', accent = '#38bdf8', textFill = '#f8fafc';
  if (style.includes('3D')) {
    bg1 = '#1e1b4b'; bg2 = '#312e81'; accent = '#a855f7';
  } else if (style.includes('Minimal')) {
    bg1 = '#f8fafc'; bg2 = '#e2e8f0'; accent = '#0284c7'; textFill = '#0f172a';
  } else if (style.includes('Cinematic')) {
    bg1 = '#090d16'; bg2 = '#1e293b'; accent = '#f59e0b';
  } else if (style.includes('Watercolor')) {
    bg1 = '#fef3c7'; bg2 = '#fde68a'; accent = '#d97706'; textFill = '#451a03';
  }

  // Generate crisp, beautiful standalone SVG visual
  const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bg1}" />
      <stop offset="100%" stop-color="${bg2}" />
    </linearGradient>
    <linearGradient id="accentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${accent}" />
      <stop offset="100%" stop-color="#ec4899" />
    </linearGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${textFill}" stroke-opacity="0.05" stroke-width="1"/>
    </pattern>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="30" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>

  <rect width="${width}" height="${height}" fill="url(#bgGrad)" />
  <rect width="${width}" height="${height}" fill="url(#grid)" />

  <!-- Atmospheric geometric elements -->
  <circle cx="${width * 0.82}" cy="${height * 0.28}" r="${Math.min(width, height) * 0.32}" fill="${accent}" opacity="0.18" filter="url(#glow)" />
  <circle cx="${width * 0.25}" cy="${height * 0.78}" r="${Math.min(width, height) * 0.25}" fill="#ec4899" opacity="0.12" filter="url(#glow)" />

  <g transform="translate(${width * 0.55}, ${height * 0.25})">
    <polygon points="0,${height * 0.45} ${width * 0.35},${height * 0.35} ${width * 0.25},0 -${width * 0.1},${height * 0.15}" fill="url(#accentGrad)" opacity="0.25" />
    <circle cx="${width * 0.15}" cy="${height * 0.22}" r="${Math.min(width, height) * 0.14}" fill="none" stroke="${accent}" stroke-width="2" opacity="0.4" />
    <circle cx="${width * 0.15}" cy="${height * 0.22}" r="${Math.min(width, height) * 0.08}" fill="none" stroke="#fff" stroke-dasharray="4 6" stroke-width="1.5" opacity="0.6" />
  </g>

  <!-- Content Card overlay -->
  <g transform="translate(${width * 0.08}, ${height * 0.18})">
    <rect width="${width * 0.75}" height="28" rx="6" fill="${accent}" opacity="0.15" />
    <text x="14" y="19" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="700" letter-spacing="2" fill="${accent}">
      ${escapeXml(style.toUpperCase())} · ${aspectRatio}
    </text>

    <text x="0" y="80" font-family="system-ui, -apple-system, sans-serif" font-size="${Math.min(42, Math.max(24, Math.floor(width / 32)))}" font-weight="800" fill="${textFill}">
      ${escapeXml(cleanTitle)}
    </text>

    <text x="0" y="125" font-family="system-ui, -apple-system, sans-serif" font-size="15" fill="${textFill}" opacity="0.75">
      Visual representation designed for creative workspace presentations &amp; media
    </text>

    <g transform="translate(0, 160)">
      <line x1="0" y1="0" x2="${width * 0.4}" y2="0" stroke="${accent}" stroke-width="2" opacity="0.6" />
      <circle cx="${width * 0.4}" cy="0" r="4" fill="${accent}" />
    </g>
  </g>

  <!-- Watermark badge -->
  <g transform="translate(${width - 150}, ${height - 40})">
    <circle cx="12" cy="12" r="8" fill="${accent}" />
    <text x="28" y="17" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="${textFill}" opacity="0.7">Dokie Studio</text>
  </g>
</svg>`;

  const filename = `visual-${id}.svg`;
  const destPath = path.join(publicDir, 'uploads', filename);
  await fs.writeFile(destPath, svgContent, 'utf8');

  const output = {
    id,
    title: cleanTitle,
    type: 'visual',
    format: 'Image',
    url: `/uploads/${filename}`,
    coverImage: `/uploads/${filename}`,
    metadata: {
      style,
      aspectRatio,
      width,
      height,
      prompt
    },
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  return output;
}

export async function fetchUrlContent(rawUrl) {
  let urlObj;
  try {
    urlObj = new URL(rawUrl.trim());
    if (!['http:', 'https:'].includes(urlObj.protocol)) {
      throw new Error('Only HTTP and HTTPS URLs are supported.');
    }
  } catch {
    throw new Error('Please enter a valid URL.');
  }

  // Handle YouTube links specifically
  const isYouTube = urlObj.hostname.includes('youtube.com') || urlObj.hostname.includes('youtu.be');
  if (isYouTube) {
    try {
      const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(rawUrl)}&format=json`;
      const res = await fetch(oembedUrl, { signal: AbortSignal.timeout(8000) });
      if (res.ok) {
        const data = await res.json();
        return {
          title: data.title || 'YouTube Video',
          author: data.author_name || 'YouTube Channel',
          source: 'YouTube',
          url: rawUrl,
          text: `YouTube Video: ${data.title}\nCreator: ${data.author_name}\nURL: ${rawUrl}\nReference: Video topic content for presentation grounding.`
        };
      }
    } catch (e) {
      console.warn('YouTube oembed fetch failed:', e.message);
    }
  }

  // Standard web page fetch
  try {
    const res = await fetch(urlObj.href, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) DokieStudio/1.0 Reference Reader',
        'Accept': 'text/html,application/xhtml+xml'
      },
      signal: AbortSignal.timeout(10000)
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    const html = await res.text();

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : urlObj.hostname;

    // Clean body text
    const cleanText = html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
      .replace(/<nav\b[^<]*(?:(?!<\/nav>)<[^<]*)*<\/nav>/gi, ' ')
      .replace(/<footer\b[^<]*(?:(?!<\/footer>)<[^<]*)*<\/footer>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 20000);

    return {
      title,
      source: urlObj.hostname,
      url: urlObj.href,
      text: `Source URL: ${urlObj.href}\nPage Title: ${title}\nContent:\n${cleanText}`
    };
  } catch (err) {
    throw new Error(`Could not fetch URL: ${err.message}`);
  }
}

function formatDraftMarkdown(draft) {
  let md = `# ${draft.title}\n\n`;
  if (draft.subtitle) md += `*${draft.subtitle}*\n\n`;
  if (draft.executiveSummary) {
    md += `## Executive Summary\n${draft.executiveSummary}\n\n`;
  }
  if (Array.isArray(draft.sections)) {
    for (const sec of draft.sections) {
      md += `## ${sec.heading}\n\n`;
      if (Array.isArray(sec.paragraphs)) {
        md += sec.paragraphs.join('\n\n') + '\n\n';
      }
      if (sec.keyTakeaway) {
        md += `> **Key Takeaway:** ${sec.keyTakeaway}\n\n`;
      }
    }
  }
  if (draft.conclusion) {
    md += `## Conclusion\n${draft.conclusion}\n\n`;
  }
  if (Array.isArray(draft.recommendations) && draft.recommendations.length) {
    md += `## Actionable Recommendations\n`;
    for (const rec of draft.recommendations) {
      md += `- ${rec}\n`;
    }
    md += '\n';
  }
  if (Array.isArray(draft.sources) && draft.sources.length) {
    md += `### References & Sources\n`;
    for (const src of draft.sources) {
      md += `- ${src}\n`;
    }
  }
  return md;
}

function countWords(str) {
  return (str || '').trim().split(/\s+/).filter(Boolean).length;
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
