/**
 * OWL Analysis System v4.0
 * Main Application Logic
 */

// ===========================================
// STATE MANAGEMENT
// ===========================================
const state = {
    persons: [],
    statistics: {},
    sourceIndex: {},
    videoIndex: {},
    videoFilter: 'all',
    filteredPersons: [],
    currentFilter: 'all',
    searchQuery: '',
    networkData: null
};

// Share state across modules (command palette, network, vault) without duplicate fetches.
window.state = state;

// ===========================================
// ROLE COLOR MAPPING
// ===========================================
const ROLE_COLORS = {
    'principal': 'var(--red)',
    'defendant': 'var(--red)',
    'convicted': 'var(--purple)',
    'co-conspirator': 'var(--purple)',
    'associate': 'var(--cyan)',
    'mentioned': 'var(--cyan)',
    'defense': 'var(--blue)',
    'staff': 'var(--amber)',
    'employee': 'var(--amber)',
    'prosecutor': 'var(--green)',
    'political': 'var(--pink)'
};

// ===========================================
// INITIALIZATION
// ===========================================
document.addEventListener('DOMContentLoaded', async () => {
    await loadData();
    renderHeroStats();
    renderSourceDashboard();
    renderVideoBriefing();
    renderReleaseTimeline();
    renderPersons();
    renderTimeline();
    animateEvidenceBars();
    setupEventListeners();
    initializeNetwork();
});

// ===========================================
// DATA LOADING
// ===========================================
async function loadData() {
    try {
        // Load persons database
        const personsResponse = await fetch('data/persons-database.json');
        const personsData = await personsResponse.json();
        state.persons = personsData.persons || [];
        state.filteredPersons = [...state.persons];

        // Load statistics
        const statsResponse = await fetch('data/statistics.json');
        state.statistics = await statsResponse.json();

        // Load current source / media indexes. These fail soft so the core explorer still runs.
        try {
            const sourceResponse = await fetch('data/source-index.json');
            state.sourceIndex = await sourceResponse.json();
        } catch (sourceError) {
            console.warn('Source index unavailable:', sourceError);
            state.sourceIndex = {};
        }

        try {
            const videoResponse = await fetch('data/video-index.json');
            state.videoIndex = await videoResponse.json();
        } catch (videoError) {
            console.warn('Video index unavailable:', videoError);
            state.videoIndex = {};
        }

        console.log(`Loaded ${state.persons.length} persons`);
    } catch (error) {
        console.error('Error loading data:', error);
    }
}

// ===========================================
// HERO STATS RENDERING
// ===========================================
function renderHeroStats() {
    const statElements = document.querySelectorAll('.hero-stat-value');
    
    statElements.forEach(el => {
        const target = parseInt(el.getAttribute('data-target'));
        animateCounter(el, target, el.dataset.suffix || '');
    });
}

function animateCounter(element, target, suffix = '') {
    const duration = 2000;
    const steps = 60;
    const increment = target / steps;
    let current = 0;
    
    const timer = setInterval(() => {
        current += increment;
        if (current >= target) {
            current = target;
            clearInterval(timer);
        }
        element.textContent = formatNumber(Math.floor(current)) + suffix;
    }, duration / steps);
}

function formatNumber(num) {
    if (num == null || isNaN(num)) return '0';
    if (num >= 1000000) {
        return (num / 1000000).toFixed(2).replace(/\.00$/, '').replace(/(\.\d)0$/, '$1') + 'M';
    } else if (num >= 1000) {
        return (num / 1000).toFixed(0) + 'K';
    }
    return num.toString();
}

function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function getSourceIndexById() {
    const official = state.sourceIndex.official_sources || [];
    const reporting = state.sourceIndex.credible_reporting || [];
    const external = state.sourceIndex.external_sources || [];
    return [...official, ...reporting, ...external].reduce((index, source) => {
        if (source.id) index[source.id] = source;
        return index;
    }, {});
}

function getSourceUrlById(sourceId) {
    return getSourceIndexById()[sourceId]?.url || '';
}

function resolveDocumentUrl(documentId) {
    const id = String(documentId || '').trim();
    if (!id || id.toLowerCase() === 'various') return getSourceUrlById('doj-disclosures') || 'https://www.justice.gov/epstein/doj-disclosures';
    if (/^https?:\/\//i.test(id)) return id;

    const sample = (state.sourceIndex.fbi_foia_sample_files || []).find(file => file.file_id === id);
    if (sample?.url) return sample.url;

    // Exact DOJ/FBI PDF paths vary by disclosure category. When the data only carries an
    // EFTA ID, link to the official DOJ disclosure hub instead of inventing a brittle URL.
    if (/^EFTA\d+/i.test(id) || /^EFTA\[/i.test(id) || id === 'NPA') {
        return getSourceUrlById('doj-disclosures') || 'https://www.justice.gov/epstein/doj-disclosures';
    }

    return getSourceUrlById('doj-epstein-library') || 'https://www.justice.gov/epstein';
}

function renderDocumentLink(documentId, label = documentId) {
    const url = resolveDocumentUrl(documentId);
    if (!url) return escapeHtml(label);
    return `<a class="document-ref-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="Open referenced source for ${escapeHtml(documentId)}">${escapeHtml(label)} ↗</a>`;
}

// ===========================================
// SOURCE DASHBOARD / MEDIA BRIEFING
// ===========================================
function renderSourceDashboard() {
    const officialGrid = document.getElementById('officialSourcesGrid');
    const externalGrid = document.getElementById('externalSourcesGrid');
    if (!officialGrid && !externalGrid) return;

    const sources = state.sourceIndex.official_sources || [];
    if (officialGrid) {
        officialGrid.innerHTML = sources.length
            ? sources.map(source => renderSourceCard(source)).join('')
            : '<div class="loading-card">Source index unavailable.</div>';
    }

    const externalSources = state.sourceIndex.external_sources || [];
    if (externalGrid) {
        externalGrid.innerHTML = externalSources.length
            ? externalSources.map(source => renderSourceCard(source, { external: true })).join('')
            : '<div class="loading-card">External source review unavailable.</div>';
    }

    document.querySelectorAll('.source-mirror-link').forEach(link => {
        link.addEventListener('click', (event) => {
            event.preventDefault();
            event.stopPropagation();
            window.open(link.dataset.url, '_blank', 'noopener,noreferrer');
        });
    });
}

function renderSourceCard(source, options = {}) {
    const owner = source.agency || source.maintainer || source.outlet || 'Source';
    const sourceType = source.source_type || source.evidence_role || 'source';
    const cardClass = options.external ? 'source-card clickable-source-card external-source-card' : 'source-card clickable-source-card';
    const metaItems = buildSourceMetaItems(source);
    const cautions = (source.cautions || []).slice(0, 3);
    const tags = (source.tags || []).slice(0, 5);

    return `
        <a class="${cardClass}" href="${escapeHtml(source.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open source: ${escapeHtml(source.title)}">
            <div class="source-card-topline">
                <span class="source-agency">${escapeHtml(owner)}</span>
                <span class="confidence-pill">${escapeHtml(sourceType)}</span>
            </div>
            <h3>${escapeHtml(source.title)}</h3>
            <p>${escapeHtml(source.summary)}</p>
            ${source.evidence_role ? `<p class="source-role"><strong>Role:</strong> ${escapeHtml(source.evidence_role)}</p>` : ''}
            ${source.use_case ? `<p class="source-use"><strong>Use:</strong> ${escapeHtml(source.use_case)}</p>` : ''}
            ${source.access_note ? `<p class="source-note">${escapeHtml(source.access_note)}</p>` : ''}
            ${cautions.length ? `
                <ul class="source-caution-list" aria-label="Handling rules">
                    ${cautions.map(caution => `<li>${escapeHtml(caution)}</li>`).join('')}
                </ul>
            ` : ''}
            <div class="source-meta">
                ${metaItems.map(item => `<span>${escapeHtml(item)}</span>`).join('')}
            </div>
            ${source.observed_languages ? `<p class="source-note source-language-note">${escapeHtml(source.observed_languages)}</p>` : ''}
            ${tags.length ? `<div class="source-tags">${tags.map(tag => `<span>${escapeHtml(tag)}</span>`).join('')}</div>` : ''}
            ${source.mirrors?.length ? `<div class="source-meta"><span>Mirrors: ${source.mirrors.map((mirror, index) => `<span class="source-mirror-link" data-url="${escapeHtml(mirror)}">Mirror ${index + 1}</span>`).join(' / ')}</span></div>` : ''}
            <span class="source-link">Open source -&gt;</span>
        </a>
    `;
}

function buildSourceMetaItems(source) {
    return [
        source.published ? `Published: ${source.published}` : '',
        source.last_modified ? `Modified: ${source.last_modified}` : '',
        source.last_checked ? `Checked: ${source.last_checked}` : '',
        source.updated_observed ? `Updated: ${source.updated_observed}` : '',
        source.language ? `Language: ${source.language}` : '',
        source.format ? `Format: ${source.format}` : '',
        source.license ? `License: ${source.license}` : '',
        source.indexed_entries_observed ? `Indexed: ${formatNumber(source.indexed_entries_observed)}` : '',
        source.hrefs_observed ? `Links: ${formatNumber(source.hrefs_observed)}` : '',
        source.page_sum_observed ? `Pages parsed: ${formatNumber(source.page_sum_observed)}` : '',
        source.folders_observed ? `Folders: ${formatNumber(source.folders_observed)}` : '',
        source.observed_repositories ? `Repos observed: ${formatNumber(source.observed_repositories)}` : '',
        source.rows_observed ? `Rows observed: ${formatNumber(source.rows_observed)}` : '',
        source.stars_observed ? `Stars observed: ${formatNumber(source.stars_observed)}` : '',
        source.forks_observed ? `Forks observed: ${formatNumber(source.forks_observed)}` : ''
    ].filter(Boolean);
}

function renderVideoBriefing() {
    const grid = document.getElementById('videoBriefingGrid');
    if (!grid) return;

    const videos = state.videoIndex.videos || [];
    if (!videos.length) {
        grid.innerHTML = '<div class="loading-card">Video briefing index unavailable.</div>';
        return;
    }

    renderVideoBriefingStats(videos);
    renderVideoFilters(videos);

    const filteredVideos = state.videoFilter === 'all'
        ? videos
        : videos.filter(video => video.briefing_group === state.videoFilter);

    if (!filteredVideos.length) {
        grid.innerHTML = '<div class="loading-card">No video entries match this filter.</div>';
        return;
    }

    grid.innerHTML = filteredVideos.map(video => {
        const referencePath = video.notes_path || video.transcript_path || '';
        const referenceLabel = video.notes_path ? 'Open notes' : 'Open transcript';
        const themes = (video.key_themes || []).slice(0, 4);
        const timelineThemes = (video.timeline_themes || []).slice(0, 5);
        const checklist = (video.verification_checklist || []).slice(0, 4);
        const riskClass = `risk-${String(video.risk_level || 'medium').toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
        return `
        <article class="video-card clickable-source-card ${riskClass}" aria-label="Video briefing: ${escapeHtml(video.title)}">
            <div class="video-thumb" aria-hidden="true">&#9658;</div>
            <div class="video-body">
                <div class="video-pill-row">
                    <span class="confidence-pill media-pill">${escapeHtml(video.source_type)}</span>
                    ${video.risk_level ? `<span class="confidence-pill video-risk-pill">${escapeHtml(video.risk_level)} risk</span>` : ''}
                    ${video.source_confidence ? `<span class="confidence-pill video-confidence-pill">${escapeHtml(video.source_confidence)}</span>` : ''}
                </div>
                <h3>${escapeHtml(video.title)}</h3>
                <p>${escapeHtml(video.why_it_matters)}</p>
                ${themes.length ? `<div class="video-tags">${themes.map(theme => `<span>${escapeHtml(theme)}</span>`).join('')}</div>` : ''}
                <div class="video-research-grid">
                    ${video.review_priority ? `<div><span>Priority</span><strong>${escapeHtml(video.review_priority)}</strong></div>` : ''}
                    ${video.next_step ? `<div><span>Next check</span><strong>${escapeHtml(video.next_step)}</strong></div>` : ''}
                </div>
                ${timelineThemes.length ? `
                    <details class="video-detail-panel">
                        <summary>Transcript themes</summary>
                        <ul>
                            ${timelineThemes.map(theme => `<li>${escapeHtml(theme)}</li>`).join('')}
                        </ul>
                    </details>
                ` : ''}
                ${checklist.length ? `
                    <details class="video-detail-panel">
                        <summary>Verification checklist</summary>
                        <ul>
                            ${checklist.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                        </ul>
                    </details>
                ` : ''}
                <div class="source-meta">
                    ${video.channel ? `<span>Channel: ${escapeHtml(video.channel)}</span>` : ''}
                    <span>Uploaded: ${escapeHtml(video.upload_date)}</span>
                    ${video.duration ? `<span>Duration: ${escapeHtml(video.duration)}</span>` : ''}
                    ${video.caption_status ? `<span>Status: ${escapeHtml(video.caption_status)}</span>` : ''}
                </div>
                <div class="video-actions">
                    <a class="source-link" href="${escapeHtml(video.url)}" target="_blank" rel="noopener noreferrer">Watch / verify &rarr;</a>
                    ${referencePath ? `<a class="source-link video-note-link" href="${escapeHtml(referencePath)}" target="_blank" rel="noopener noreferrer">${referenceLabel} &rarr;</a>` : ''}
                </div>
            </div>
        </article>
    `;
    }).join('');
}

function renderVideoBriefingStats(videos) {
    const stats = document.getElementById('videoBriefingStats');
    if (!stats) return;

    const captioned = videos.filter(video => /caption|transcript/i.test(`${video.caption_status || ''} ${video.transcript_path || ''}`)).length;
    const highRisk = videos.filter(video => ['high', 'critical'].includes(String(video.risk_level || '').toLowerCase())).length;
    const needsInput = videos.filter(video => video.briefing_group === 'needs-input').length;
    const groups = new Set(videos.map(video => video.briefing_group).filter(Boolean)).size;

    stats.innerHTML = `
        <article class="video-stat-card">
            <span>Total entries</span>
            <strong>${formatNumber(videos.length)}</strong>
            <p>Video records in the briefing board.</p>
        </article>
        <article class="video-stat-card">
            <span>Caption-backed</span>
            <strong>${formatNumber(captioned)}</strong>
            <p>Entries with retrieved captions or existing transcript files.</p>
        </article>
        <article class="video-stat-card video-stat-alert">
            <span>High-sensitivity</span>
            <strong>${formatNumber(highRisk)}</strong>
            <p>Needs exact source handling before evidence use.</p>
        </article>
        <article class="video-stat-card">
            <span>Research queues</span>
            <strong>${formatNumber(groups)}</strong>
            <p>Filters separate context, leads, and blocked items.</p>
        </article>
        ${needsInput ? `<article class="video-stat-card video-stat-blocked"><span>Needs input</span><strong>${formatNumber(needsInput)}</strong><p>One submitted URL appears truncated.</p></article>` : ''}
    `;
}

function renderVideoFilters(videos) {
    const filterBar = document.getElementById('videoFilterBar');
    if (!filterBar) return;

    const labels = {
        all: 'All',
        'official-context': 'Official Context',
        'visual-leads': 'Visual Leads',
        'network-leads': 'Network Leads',
        'science-leads': 'Science Leads',
        'high-sensitivity': 'High Sensitivity',
        'living-person': 'Living Person',
        'historical-context': 'Historical',
        'cultural-commentary': 'Commentary',
        'context-only': 'Context Only',
        'needs-input': 'Needs Input'
    };

    const groupCounts = videos.reduce((counts, video) => {
        const group = video.briefing_group || 'context-only';
        counts[group] = (counts[group] || 0) + 1;
        return counts;
    }, { all: videos.length });

    const groups = ['all', ...Object.keys(groupCounts)
        .filter(group => group !== 'all')
        .sort((a, b) => (labels[a] || a).localeCompare(labels[b] || b))];

    filterBar.innerHTML = groups.map(group => `
        <button class="video-filter-btn ${state.videoFilter === group ? 'active' : ''}" type="button" data-video-filter="${escapeHtml(group)}">
            ${escapeHtml(labels[group] || group)} <span>${formatNumber(groupCounts[group])}</span>
        </button>
    `).join('');

    filterBar.querySelectorAll('[data-video-filter]').forEach(button => {
        button.addEventListener('click', () => {
            state.videoFilter = button.dataset.videoFilter || 'all';
            renderVideoBriefing();
        });
    });
}

function renderReleaseTimeline() {
    const timeline = document.getElementById('releaseTimelineGrid');
    if (!timeline) return;

    const events = state.sourceIndex.release_timeline || [];
    if (!events.length) {
        timeline.innerHTML = '<div class="loading-card">Release timeline unavailable.</div>';
        return;
    }

    timeline.innerHTML = events.map(event => {
        const sourceUrl = getSourceUrlById(event.source_id);
        const tag = sourceUrl ? 'a' : 'article';
        const hrefAttrs = sourceUrl ? ` href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer" aria-label="Open timeline source: ${escapeHtml(event.source_id)}"` : '';
        return `
            <${tag} class="release-event clickable-source-card"${hrefAttrs}>
                <time datetime="${escapeHtml(event.date)}">${escapeHtml(event.date)}</time>
                <div>
                    <h3>${escapeHtml(event.event)}</h3>
                    <p>${escapeHtml(event.confidence)} · source: ${escapeHtml(event.source_id)} ${sourceUrl ? '↗' : ''}</p>
                </div>
            </${tag}>
        `;
    }).join('');
}

// ===========================================
// EVIDENCE BARS ANIMATION
// ===========================================
function animateEvidenceBars() {
    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                const bar = entry.target;
                const width = bar.getAttribute('data-width');
                bar.style.width = width + '%';
                observer.unobserve(bar);
            }
        });
    }, { threshold: 0.5 });

    document.querySelectorAll('.evidence-bar-fill').forEach(bar => {
        observer.observe(bar);
    });
}

// ===========================================
// PERSONS RENDERING
// ===========================================
function renderPersons() {
    const grid = document.getElementById('personsGrid');
    if (!grid) return;

    grid.innerHTML = '';

    // Update person count
    const countEl = document.getElementById('personCount');
    if (countEl) {
        countEl.textContent = state.filteredPersons.length;
    }

    state.filteredPersons.forEach(person => {
        const card = createPersonCard(person);
        grid.appendChild(card);
    });
}

function createPersonCard(person) {
    const isFeatured = person.id === 'epstein' || person.id === 'maxwell';
    const card = document.createElement('div');
    card.className = `person-card ${isFeatured ? 'featured' : ''}`;
    card.setAttribute('data-role', getRoleCategory(person.role));
    card.setAttribute('data-id', person.id);

    const safeId = escapeHtml(person.id);
    const safeName = escapeHtml(person.name);
    const safeRole = escapeHtml(person.role);
    const safePhoto = escapeHtml(person.photo || '');
    const firstEvidence = person.key_evidence?.[0]?.quote;
    const firstRevelation = person['2026_revelations']?.[0];
    const quoteHtml = firstEvidence
        ? `<blockquote class="person-quote">&ldquo;${escapeHtml(firstEvidence)}&rdquo;</blockquote>`
        : firstRevelation
            ? `<div class="person-quote">${escapeHtml(firstRevelation)}</div>`
            : '';
    const sourceLabel = getPersonSourceLabel(person);
    const cautionNote = getPersonCautionNote(person);
    const sourcePill = `<span class="badge source-confidence-badge">${escapeHtml(sourceLabel)}</span>`;
    const cautionHtml = cautionNote ? `<p class="person-source-note">${escapeHtml(cautionNote)}</p>` : '';

    if (isFeatured) {
        card.innerHTML = `
            <img class="person-photo" src="${safePhoto}" alt="${safeName}"
                 onerror="this.outerHTML='<div class=&quot;person-photo no-photo&quot;>👤</div>'">
            <div class="person-info">
                <h3 class="person-name">${safeName}</h3>
                <div class="person-role">${safeRole}</div>
                <div class="person-badges">
                    ${getStatusBadge(person.status)}
                    ${sourcePill}
                    ${person.sentence ? `<span class="badge sentence-badge">${escapeHtml(person.sentence)}</span>` : ''}
                </div>
                <div class="doc-count">
                    <div class="doc-count-label">${formatNumber(person.document_count)} Source refs</div>
                    <div class="doc-count-bar">
                        <div class="doc-count-fill" style="width: ${getDocCountPercentage(person.document_count)}%"></div>
                    </div>
                </div>
                ${quoteHtml}
                ${cautionHtml}
                <a href="#" class="view-dossier" data-person-id="${safeId}">
                    View Dossier →
                </a>
            </div>
        `;
    } else {
        card.innerHTML = `
            <div class="person-header">
                <div class="person-photo-wrapper">
                    <img class="person-photo" src="${safePhoto}" alt="${safeName}"
                         onerror="this.outerHTML='<div class=&quot;person-photo no-photo&quot;>👤</div>'">
                </div>
                <div class="person-details">
                    <h3 class="person-name">${safeName}</h3>
                    <div class="person-role">${safeRole}</div>
                    <div class="person-badges">
                        ${getStatusBadge(person.status)}
                        ${sourcePill}
                    </div>
                </div>
            </div>
            <div class="doc-count">
                <div class="doc-count-label">${formatNumber(person.document_count)} Source refs</div>
                <div class="doc-count-bar">
                    <div class="doc-count-fill" style="width: ${getDocCountPercentage(person.document_count)}%"></div>
                </div>
            </div>
            ${quoteHtml}
            ${cautionHtml}
            <a href="#" class="view-dossier" data-person-id="${safeId}">
                View Dossier →
            </a>
        `;
    }

    card.addEventListener('click', (e) => {
        const dossierLink = e.target.closest('.view-dossier');
        if (dossierLink) e.preventDefault();
        openDossier(person.id);
    });

    return card;
}

function getPersonSourceLabel(person) {
    const role = (person.role || '').toLowerCase();
    const status = (person.status || '').toLowerCase();
    if (person.id === 'epstein') return 'court / DOJ record';
    if (person.id === 'maxwell' || status.includes('incarcerated') || role.includes('convicted')) return 'court-proven conviction';
    if (role.includes('victim')) return 'privacy-protected record';
    if (role.includes('attorney') || role.includes('prosecutor') || role.includes('pilot') || role.includes('staff')) return 'documented role/context';
    return 'reported contact/context';
}

function getPersonCautionNote(person) {
    const status = (person.status || '').toLowerCase();
    const role = (person.role || '').toLowerCase();
    if (person.id === 'epstein' || person.id === 'maxwell') return '';
    if (status.includes('living') || status === '') {
        if (person.notes) return `Context note: ${person.notes} Contact, mention, or appearance in records is not proof of wrongdoing.`;
        return 'Presence in records, travel logs, correspondence, or reporting is not proof of wrongdoing. Review the dossier/source record before drawing conclusions.';
    }
    if (role.includes('defense') || role.includes('prosecutor')) {
        return 'Legal-system participant; listed for case context, not as an allegation of criminal conduct.';
    }
    return '';
}

function getRoleCategory(role) {
    if (!role) return 'associate';
    const roleLower = role.toLowerCase();
    if (roleLower.includes('principal') || roleLower.includes('defendant')) return 'principal';
    if (roleLower.includes('convicted') || roleLower.includes('co-conspirator')) return 'convicted';
    if (roleLower.includes('defense') || roleLower.includes('attorney')) return 'defense';
    if (roleLower.includes('staff') || roleLower.includes('employee') || roleLower.includes('assistant')) return 'staff';
    if (roleLower.includes('prosecutor')) return 'prosecutor';
    if (roleLower.includes('political') || roleLower.includes('minister') || roleLower.includes('president')) return 'political';
    return 'associate';
}

function getStatusBadge(status) {
    if (!status) return '<span class="badge badge-living">Unknown</span>';
    const statusLower = status.toLowerCase();
    if (status === 'Deceased?') {
        return '<span class="badge badge-deceased">Deceased?</span>';
    } else if (statusLower.includes('deceased')) {
        return '<span class="badge badge-deceased">Deceased</span>';
    } else if (statusLower.includes('incarcerated')) {
        return '<span class="badge badge-incarcerated">Incarcerated</span>';
    } else {
        return '<span class="badge badge-living">Living</span>';
    }
}

function getDocCountPercentage(count) {
    if (!count || count == null) return 0;
    if (!state.persons || state.persons.length === 0) return 0;
    const maxCount = Math.max(...state.persons.map(p => p.document_count || 0));
    if (!maxCount || maxCount === 0) return 0;
    return Math.min((count / maxCount) * 100, 100);
}

// ===========================================
// FILTERING & SEARCH
// ===========================================
function filterPersons(category) {
    state.currentFilter = category;
    
    if (category === 'all') {
        state.filteredPersons = [...state.persons];
    } else {
        state.filteredPersons = state.persons.filter(person => {
            const roleCategory = getRoleCategory(person.role);
            const tags = person.tags || [];
            
            return roleCategory === category || tags.includes(category);
        });
    }
    
    applySearch();
}

function applySearch() {
    // First apply category filter
    if (state.currentFilter === 'all') {
        state.filteredPersons = [...state.persons];
    } else {
        state.filteredPersons = state.persons.filter(person => {
            const roleCategory = getRoleCategory(person.role);
            const tags = person.tags || [];
            return roleCategory === state.currentFilter || tags.includes(state.currentFilter);
        });
    }

    // Then apply search query
    if (state.searchQuery) {
        const query = state.searchQuery.toLowerCase();
        state.filteredPersons = state.filteredPersons.filter(person => {
            return (person.name || '').toLowerCase().includes(query) ||
                   (person.role && person.role.toLowerCase().includes(query)) ||
                   (person.key_evidence && person.key_evidence.some(e => e.quote && e.quote.toLowerCase().includes(query))) ||
                   (person['2026_revelations'] && person['2026_revelations'].some(r => r && r.toLowerCase().includes(query)));
        });
    }

    renderPersons();
}

// ===========================================
// TIMELINE RENDERING
// ===========================================
function renderTimeline() {
    const container = document.getElementById('timelineContent');
    if (!container) return;

    const events = [
        { year: '1994', title: 'Enterprise Established', description: 'Maxwell involvement begins. Initial grooming and abuse activities. New York and Palm Beach operations established.', type: 'event' },
        { year: '2001–2006', title: 'Peak Activity Period', description: 'Highest volume of documented abuse. Multiple victims per month. Systematic scheduling across all properties. Flight logs show hundreds of trips.', type: 'event' },
        { year: 'Mar 2005', title: 'First Police Report', description: 'Palm Beach Police Department receives complaint from victim\'s mother. Investigation begins.', type: 'event' },
        { year: 'Oct 2005', title: 'Search Warrant Executed', description: '358 El Brillo Way searched. Massage equipment, photographs, and contact books seized.', type: 'arrest' },
        { year: 'May 2007', title: 'Grand Jury Testimony', description: 'FBI agent testifies. "Younger, the better" statement documented. 53+ count indictment drafted but never filed.', type: 'event' },
        { year: 'Sep 24, 2007', title: 'Non-Prosecution Agreement Signed', description: 'Federal charges declined in exchange for state guilty plea. Victims not notified — a violation of the Crime Victims\' Rights Act.', type: 'death' },
        { year: 'Jun 2008', title: 'State Plea Deal', description: 'Pleads to state prostitution charges. 18-month sentence with work release. Serves only 13 months.', type: 'conviction' },
        { year: 'Nov 2018', title: 'Miami Herald Investigation', description: 'Julie K. Brown\'s "Perversion of Justice" series exposes NPA terms and scope of abuse. Public outcry intensifies.', type: 'event' },
        { year: 'Feb 2019', title: 'Judge Marra Ruling', description: 'Federal judge rules government violated Crime Victims\' Rights Act in NPA process.', type: 'event' },
        { year: 'Jul 6, 2019', title: 'SDNY Arrest', description: 'Arrested at Teterboro Airport on federal sex trafficking charges. "Vast trove" of photos and CDs found in Manhattan townhouse.', type: 'arrest' },
        { year: 'Aug 10, 2019', title: 'Death in Custody', description: 'Found dead at Metropolitan Correctional Center. Official ruling: suicide. Both cameras outside cell malfunctioned. Guards falsified logs.', type: 'death' },
        { year: 'Jul 2, 2020', title: 'Maxwell Arrested', description: 'Ghislaine Maxwell arrested in Bradford, New Hampshire after months in hiding.', type: 'arrest' },
        { year: 'Dec 29, 2021', title: 'Maxwell Convicted', description: 'Guilty on 5 of 6 federal counts including sex trafficking of a minor. Sentenced to 20 years.', type: 'conviction' },
        { year: 'Nov 19, 2025', title: 'Transparency Act Signed', description: 'Epstein Files Transparency Act becomes law, mandating release of all DOJ documents within 90 days.', type: 'event' },
        { year: 'Dec–Jan 2026', title: 'DOJ Document Releases', description: '5 waves of releases: Dec 19, 20, 22, 23, and Jan 30. Public corpus baseline: 3.5M+ official pages, plus archive/index surfaces that continue expanding practical OSINT review.', type: 'event' },
        { year: 'May 25, 2026', title: 'Independent Archive Linked', description: 'OWL adds the Epstein Archive all-documents index observed with 8,184 document entries for discovery and cross-reference coverage.', type: 'event' },
        { year: 'Feb 2026', title: '6 Names Unredacted', description: 'Congressional pressure forces unredaction of 6 previously hidden names. FBI labels Wexner "co-conspirator." Bin Sulayem resigns from DP World.', type: 'arrest' },
        { year: 'Feb 18, 2026', title: 'Wexner Deposition', description: 'Leslie Wexner deposed. FBI labeled him co-conspirator at least 4 times. Gave Epstein power of attorney and $77M NYC townhouse.', type: 'arrest' }
    ];

    container.innerHTML = '';

    events.forEach((event, index) => {
        const eventEl = document.createElement('div');
        eventEl.className = `timeline-event ${event.type}`;
        
        eventEl.innerHTML = `
            <div class="timeline-marker"></div>
            <div class="timeline-card">
                <div class="timeline-year">${event.year}</div>
                <div class="timeline-title">${event.title}</div>
                <div class="timeline-description">${event.description}</div>
            </div>
        `;
        
        container.appendChild(eventEl);
    });
}

// ===========================================
// EVENT LISTENERS
// ===========================================
function setupEventListeners() {
    // Filter tabs
    const filterTabs = document.querySelectorAll('.filter-tab');
    filterTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            // Update active state
            filterTabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            
            // Apply filter
            const filter = tab.getAttribute('data-filter');
            filterPersons(filter);
        });
    });

    // Search input
    const searchInput = document.getElementById('personSearch');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            state.searchQuery = e.target.value;
            applySearch();
        });
    }

    // Dossier close button
    const dossierClose = document.getElementById('dossierClose');
    if (dossierClose) {
        dossierClose.addEventListener('click', closeDossier);
    }

    // Close dossier on overlay click
    const dossierOverlay = document.getElementById('dossierOverlay');
    if (dossierOverlay) {
        dossierOverlay.addEventListener('click', (e) => {
            if (e.target === dossierOverlay) {
                closeDossier();
            }
        });
    }

    // Dossier tabs
    const dossierTabs = document.querySelectorAll('.dossier-tab');
    dossierTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const tabName = tab.getAttribute('data-tab');
            switchDossierTab(tabName);
        });
    });

    // ESC key to close dossier
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeDossier();
            closeCommandPalette();
            closeGlossary();
        }
    });


    // Accordion cards
    const accordionHeaders = document.querySelectorAll('.accordion-header');
    accordionHeaders.forEach(header => {
        header.addEventListener('click', () => {
            const card = header.closest('.accordion-card');
            const isActive = card.classList.contains('active');
            
            // Close all other accordions in the same section
            const section = card.closest('.secret-societies-grid, .coded-terms-grid');
            if (section) {
                section.querySelectorAll('.accordion-card.active').forEach(activeCard => {
                    if (activeCard !== card) {
                        activeCard.classList.remove('active');
                        const icon = activeCard.querySelector('.accordion-icon');
                        if (icon) icon.textContent = '+';
                    }
                });
            }
            
            // Toggle current accordion
            card.classList.toggle('active');
            const icon = header.querySelector('.accordion-icon');
            if (icon) {
                icon.textContent = isActive ? '+' : '−';
            }
        });
    });
}

// ===========================================
// DOSSIER FUNCTIONS
// ===========================================
function openDossier(personId) {
    const person = state.persons.find(p => p.id === personId);
    if (!person) return;

    const overlay = document.getElementById('dossierOverlay');
    const photo = document.getElementById('dossierPhoto');
    const name = document.getElementById('dossierName');
    const role = document.getElementById('dossierRole');
    const badges = document.getElementById('dossierBadges');

    // Set photo
    if (person.photo) {
        photo.src = person.photo;
        photo.alt = person.name || 'Person dossier photo';
        photo.classList.remove('no-photo');
        photo.onerror = () => {
            photo.outerHTML = '<div id="dossierPhoto" class="dossier-photo no-photo">👤</div>';
        };
    } else {
        photo.outerHTML = '<div id="dossierPhoto" class="dossier-photo no-photo">👤</div>';
    }

    // Set name and role
    name.textContent = person.name || '';
    role.textContent = person.role || '';

    // Set badges
    badges.innerHTML = getStatusBadge(person.status);

    // Populate overview panel
    populateDossierOverview(person);

    // Show overlay
    overlay.classList.add('active');
    document.body.style.overflow = 'hidden';
}

function closeDossier() {
    const overlay = document.getElementById('dossierOverlay');
    overlay.classList.remove('active');
    document.body.style.overflow = '';
}

function switchDossierTab(tabName) {
    // Update tab active states
    document.querySelectorAll('.dossier-tab').forEach(tab => {
        tab.classList.toggle('active', tab.getAttribute('data-tab') === tabName);
    });

    // Update panel active states
    document.querySelectorAll('.dossier-panel').forEach(panel => {
        panel.classList.remove('active');
    });

    const panel = document.getElementById(`dossier${capitalize(tabName)}Panel`);
    if (panel) {
        panel.classList.add('active');
    }
}

function populateDossierOverview(person) {
    const panel = document.getElementById('dossierOverviewPanel');
    if (!panel) return;

    let html = '<div style="display: flex; flex-direction: column; gap: 1.5rem;">';

    // Document count and source posture
    html += `
        <div>
            <h3 style="color: var(--cyan); margin-bottom: 0.5rem;">Document References</h3>
            <p style="font-size: 2rem; font-weight: 700;">${formatNumber(person.document_count)}</p>
            <p class="dossier-source-note"><strong>Source posture:</strong> ${escapeHtml(getPersonSourceLabel(person))}. ${escapeHtml(getPersonCautionNote(person) || 'Primary allegations are tied to court/DOJ records where available; inferences remain labelled.')}</p>
        </div>
    `;

    // Charges (if any)
    if (person.charges && person.charges.length > 0) {
        html += `
            <div>
                <h3 style="color: var(--cyan); margin-bottom: 0.5rem;">Charges</h3>
                <ul style="list-style: none; display: flex; flex-direction: column; gap: 0.5rem;">
                    ${person.charges.map(charge => `<li style="padding-left: 1rem; border-left: 2px solid var(--red);">${escapeHtml(charge)}</li>`).join('')}
                </ul>
            </div>
        `;
    }

    // Key Evidence
    if (person.key_evidence && person.key_evidence.length > 0) {
        html += `
            <div>
                <h3 style="color: var(--cyan); margin-bottom: 0.5rem;">Key Evidence</h3>
                ${person.key_evidence.map(evidence => `
                    <blockquote style="margin: 1rem 0; padding: 1rem; background: rgba(6, 182, 212, 0.1); border-left: 3px solid var(--cyan); border-radius: 8px;">
                        <p style="font-style: italic; margin-bottom: 0.5rem;">&ldquo;${escapeHtml(evidence.quote)}&rdquo;</p>
                        <cite style="font-size: 0.875rem; color: var(--text-secondary);">
                            ${escapeHtml(evidence.source)}
                            ${evidence.document_id ? ` · ${renderDocumentLink(evidence.document_id, evidence.document_id)}` : ''}
                        </cite>
                    </blockquote>
                `).join('')}
            </div>
        `;
    }

    // Referenced Documents
    if (person.key_documents && person.key_documents.length > 0) {
        html += `
            <div>
                <h3 style="color: var(--cyan); margin-bottom: 0.5rem;">Referenced Documents</h3>
                <ul class="dossier-document-list">
                    ${person.key_documents.map(doc => `
                        <li>
                            <span>${escapeHtml(doc.title || doc.id)}</span>
                            <small>${escapeHtml(doc.type || 'source')}</small>
                            ${renderDocumentLink(doc.url || doc.source_url || doc.id, doc.id || 'Open source')}
                        </li>
                    `).join('')}
                </ul>
            </div>
        `;
    }

    // 2026 Revelations
    if (person['2026_revelations'] && person['2026_revelations'].length > 0) {
        html += `
            <div>
                <h3 style="color: var(--cyan); margin-bottom: 0.5rem;">2026 Revelations</h3>
                <ul style="list-style: none; display: flex; flex-direction: column; gap: 0.5rem;">
                    ${person['2026_revelations'].map(rev => `
                        <li style="padding: 0.75rem; background: rgba(245, 158, 11, 0.1); border-left: 3px solid var(--amber); border-radius: 8px;">
                            ${escapeHtml(rev)}
                        </li>
                    `).join('')}
                </ul>
            </div>
        `;
    }

    html += '</div>';
    panel.innerHTML = html;
}

// ===========================================
// COMMAND PALETTE
// ===========================================
function openCommandPalette() {
    const palette = document.getElementById('commandPalette');
    const input = document.getElementById('commandInput');
    
    palette.classList.add('active');
    input.focus();
    input.value = '';
}

function closeCommandPalette() {
    const palette = document.getElementById('commandPalette');
    palette.classList.remove('active');
}

// ===========================================
// GLOSSARY
// ===========================================
function toggleGlossary() {
    const panel = document.getElementById('glossaryPanel');
    panel.classList.toggle('active');
}

function closeGlossary() {
    const panel = document.getElementById('glossaryPanel');
    panel.classList.remove('active');
}

// ===========================================
// NETWORK VISUALIZATION
// ===========================================
function initializeNetwork() {
    // Network is initialized by network.js
    // Make persons data available globally for network.js
    if (window.state) {
        window.state.persons = state.persons;
    }
}

// ===========================================
// UTILITY FUNCTIONS
// ===========================================
function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}

// ===========================================
// SUB-ACCORDION TOGGLE
// ===========================================
function toggleSubAccordion(header) {
    const body = header.nextElementSibling;
    const icon = header.querySelector('.sub-accordion-icon');
    const isOpen = body.classList.contains('active');
    
    if (isOpen) {
        body.classList.remove('active');
        icon.textContent = '▼';
    } else {
        body.classList.add('active');
        icon.textContent = '▲';
    }
}

// ===========================================
// GLOBAL FUNCTIONS (for inline event handlers)
// ===========================================
window.openDossier = openDossier;
window.closeDossier = closeDossier;
window.openCommandPalette = openCommandPalette;
window.closeCommandPalette = closeCommandPalette;
window.toggleGlossary = toggleGlossary;
window.toggleSubAccordion = toggleSubAccordion;
