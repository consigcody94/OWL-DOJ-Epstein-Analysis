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
    currentDossierPerson: null,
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
    moveMethodSectionDown();
    renderHeroStats();
    renderCaseCommandCenter();
    renderSourceDashboard();
    renderVideoBriefing();
    renderReleaseTimeline();
    tagExploratoryLeadSections();
    rewriteStaticEftaLinks();
    linkInlineEftaReferences();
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
        state.persons = sortPersonsForReview(personsData.persons || []);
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

function getInitials(name) {
    const parts = String(name || '').replace(/,.*$/, '').replace(/\b(Prince|Crown|Princess|Sir|Lord|Dr\.?)\b/gi, '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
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

function normalizeEftaDocumentId(documentId) {
    const raw = String(documentId || '').trim();
    const match = raw.match(/EFTA\s*\[.*?\]|EFTA\s*\d+/i);
    if (!match || /\[.*?\]/.test(match[0])) return '';
    const digits = match[0].replace(/[^0-9]/g, '');
    if (!digits) return '';
    return `efta${digits}`;
}

function getGithubBackupDocumentUrl(documentId) {
    const rawId = String(documentId || '').trim();
    const archiveSource = getSourceIndexById()['epstein-archive-all-documents'] || {};
    const overrides = archiveSource.document_url_overrides || {};
    const directOverrideUrl = overrides[rawId] || overrides[rawId.toUpperCase()];
    if (directOverrideUrl) return directOverrideUrl;

    const normalizedId = normalizeEftaDocumentId(documentId);
    if (!normalizedId) return '';

    const overrideUrl = overrides[normalizedId.toUpperCase()] || overrides[normalizedId] || overrides[String(documentId || '').trim()];
    if (overrideUrl) return overrideUrl;

    const pattern = archiveSource.document_url_pattern;
    if (pattern && archiveSource.document_url_pattern_verified !== false) {
        return pattern.replace('{normalized_efta_id}', normalizedId);
    }

    return archiveSource.url || 'https://epstein-docs.github.io/all-documents/';
}

function resolveDocumentUrl(documentId) {
    const id = String(documentId || '').trim();
    if (!id || id.toLowerCase() === 'various') return getSourceUrlById('epstein-archive-all-documents') || 'https://epstein-docs.github.io/all-documents/';

    const backupUrl = getGithubBackupDocumentUrl(id);
    if (backupUrl) return backupUrl;
    if (/^https?:\/\//i.test(id)) return id;

    const sample = (state.sourceIndex.fbi_foia_sample_files || []).find(file => file.file_id === id);
    if (sample?.url) return sample.url;

    // Exact DOJ/FBI PDF paths vary by disclosure category. When the data only carries a
    // broad release marker, link to the GitHub-backed public archive index for browsing.
    if (/^EFTA\d+/i.test(id) || /^EFTA\[/i.test(id) || id === 'NPA') {
        return getSourceUrlById('epstein-archive-all-documents') || 'https://epstein-docs.github.io/all-documents/';
    }

    return getSourceUrlById('epstein-archive-all-documents') || 'https://epstein-docs.github.io/all-documents/';
}

function renderDocumentLink(documentId, label = documentId) {
    const url = resolveDocumentUrl(documentId);
    if (!url) return escapeHtml(label);
    return `<a class="document-ref-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" title="Open GitHub backup document for ${escapeHtml(documentId)}">${escapeHtml(label)} ↗</a>`;
}

function rewriteStaticEftaLinks() {
    document.querySelectorAll('a.efta-source, a[data-efta-id]').forEach(link => {
        const localContext = link.closest('.coded-term-card, .scandal-card, .accordion-item, .evidence-card, li, article, section');
        const eftaId = [
            link.dataset.eftaId,
            link.textContent,
            link.getAttribute('href'),
            localContext?.textContent
        ].find(value => normalizeEftaDocumentId(value)) || '';
        const backupUrl = getGithubBackupDocumentUrl(eftaId);
        if (!backupUrl) return;

        const originalHref = link.getAttribute('href') || '';
        if (originalHref && !link.dataset.originalSourceUrl) {
            link.dataset.originalSourceUrl = originalHref;
        }
        link.href = backupUrl;
        link.rel = 'noopener noreferrer';
        link.target = '_blank';
        const normalizedLabel = normalizeEftaDocumentId(eftaId).toUpperCase();
        link.title = `Open ${normalizedLabel} in GitHub backup`;
        if (/DOJ disclosure index|FBI|Official source/i.test(link.textContent || '')) {
            link.textContent = `GitHub backup: ${normalizedLabel}`;
        }
        link.classList.add('github-backup-link');
    });
}

function linkInlineEftaReferences() {
    const root = document.getElementById('main-content');
    if (!root || root.dataset.eftaLinked === 'true') return;
    root.dataset.eftaLinked = 'true';

    const eftaPattern = /\bEFTA\s*0*\d{4,}\b/g;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
        acceptNode(node) {
            if (!eftaPattern.test(node.nodeValue || '')) return NodeFilter.FILTER_REJECT;
            eftaPattern.lastIndex = 0;
            const parent = node.parentElement;
            if (!parent) return NodeFilter.FILTER_REJECT;
            if (parent.closest('a, button, script, style, textarea, input, select, .document-ref-link, .github-backup-link')) {
                return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
        }
    });

    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);

    nodes.forEach(node => {
        const text = node.nodeValue || '';
        const fragment = document.createDocumentFragment();
        let lastIndex = 0;

        text.replace(eftaPattern, (match, offset) => {
            fragment.append(document.createTextNode(text.slice(lastIndex, offset)));
            const link = document.createElement('a');
            link.className = 'inline-efta-link github-backup-link';
            link.href = getGithubBackupDocumentUrl(match);
            link.target = '_blank';
            link.rel = 'noopener noreferrer';
            link.title = `Open ${normalizeEftaDocumentId(match).toUpperCase()} in GitHub backup`;
            link.textContent = match;
            fragment.append(link);
            lastIndex = offset + match.length;
            return match;
        });

        fragment.append(document.createTextNode(text.slice(lastIndex)));
        node.parentNode.replaceChild(fragment, node);
    });
}

function moveMethodSectionDown() {
    const capabilities = document.getElementById('capabilities');
    const releaseTimeline = document.getElementById('release-timeline');
    if (!capabilities || !releaseTimeline || capabilities.dataset.moved === 'true') return;
    releaseTimeline.insertAdjacentElement('afterend', capabilities);
    capabilities.dataset.moved = 'true';
}

function isExactEftaDocumentId(documentId) {
    return /^EFTA\s*0*\d{4,}$/i.test(String(documentId || '').trim());
}

function getPinnedDocumentCount(person) {
    return (person.key_documents || []).filter(doc => isExactEftaDocumentId(doc.id || doc.document_id)).length;
}

function getEvidenceAnchorCount(person) {
    return (person.key_evidence || []).filter(item => isExactEftaDocumentId(item.document_id)).length;
}

function getTotalAnchorCount(person) {
    return getPinnedDocumentCount(person) + getEvidenceAnchorCount(person);
}

function getComputedSourceTodos(person) {
    const todos = [...(person.source_review_todos || [])];
    const refs = Number(person.document_count || 0);
    const pinnedDocuments = getPinnedDocumentCount(person);
    const evidenceAnchors = getEvidenceAnchorCount(person);
    const timelineKeys = person.timeline ? Object.keys(person.timeline).length : 0;

    if (refs > 0 && !pinnedDocuments) {
        todos.push(`Pin exact GitHub backup file paths for the ${formatNumber(refs)} local source refs.`);
    }
    if (pinnedDocuments > 0 && !evidenceAnchors) {
        todos.push('Attach evidence excerpts or claim-status notes to the pinned document cards.');
    }
    if (!timelineKeys) {
        todos.push('Add primary dated milestones, then keep auto-generated review events as secondary context.');
    }
    if (!todos.length) {
        todos.push('Keep checking source-image/page anchors before upgrading any claim-level finding.');
    }

    return [...new Set(todos)];
}

function getDossierReadiness(person) {
    const refs = Number(person.document_count || 0);
    const pinnedDocuments = getPinnedDocumentCount(person);
    const evidenceAnchors = getEvidenceAnchorCount(person);
    const timelineEntries = getDossierTimelineCount(person);
    const todos = getComputedSourceTodos(person);
    const isCourtCore = person.id === 'epstein' || person.id === 'maxwell';

    let score = refs > 0 ? 10 : 0;
    score += pinnedDocuments ? 28 : 0;
    score += Math.min(pinnedDocuments, 5) * 4;
    score += evidenceAnchors ? 18 : 0;
    score += Math.min(evidenceAnchors, 4) * 3;
    score += Math.min(timelineEntries, 8) * 3;
    score += isCourtCore ? 14 : 0;
    score -= Math.min(todos.length * 3, 12);
    score = Math.max(refs ? 8 : 3, Math.min(100, Math.round(score)));

    let stage = 'needs source discovery';
    if (isCourtCore) stage = 'court core';
    else if (pinnedDocuments && evidenceAnchors && timelineEntries >= 5) stage = 'anchored timeline';
    else if (pinnedDocuments && evidenceAnchors) stage = 'anchored evidence';
    else if (pinnedDocuments) stage = 'file pinned';
    else if (refs > 0) stage = 'needs exact IDs';

    return {
        refs,
        pinnedDocuments,
        evidenceAnchors,
        timelineEntries,
        todos,
        score,
        stage,
        sourceDebtRefs: refs ? Math.max(0, refs - pinnedDocuments) : 0
    };
}

function hasSourceRefCoverage(person) {
    return Number(person.document_count || 0) > 0 || (person.key_evidence || []).length > 0 || (person.key_documents || []).length > 0;
}

function getDossierTimelineCount(person) {
    return buildDossierTimeline(person).length;
}

function getDossierPriorityScore(person) {
    const docCount = Number(person.document_count || 0);
    let score = Math.log10(docCount + 1) * 1200;
    score += getPinnedDocumentCount(person) * 4200;
    score += getEvidenceAnchorCount(person) * 1800;
    score += Math.min(getDossierTimelineCount(person), 12) * 220;

    if (person.id === 'epstein') score += 50000;
    if (person.id === 'maxwell') score += 47000;
    if (getPinnedDocumentCount(person) === 0 && docCount >= 100) score += 3200;
    if ((person.source_review_todos || []).length) score += 1200;

    return score;
}

function sortPersonsForReview(persons) {
    return [...persons].sort((a, b) => {
        const scoreDelta = getDossierPriorityScore(b) - getDossierPriorityScore(a);
        if (scoreDelta) return scoreDelta;
        return String(a.name || '').localeCompare(String(b.name || ''));
    });
}

function getReviewDebtLabel(person) {
    const docCount = Number(person.document_count || 0);
    const anchorCount = getTotalAnchorCount(person);
    if (!docCount && !anchorCount) return 'Needs source discovery';
    if (!anchorCount) return 'Needs exact IDs';
    if (!getPinnedDocumentCount(person)) return 'Needs document cards';
    return 'Anchors started';
}

function personMatchesFilter(person, category) {
    if (category === 'all') return true;
    if (category === 'pinned') return getTotalAnchorCount(person) > 0;
    if (category === 'needs-id') return hasSourceRefCoverage(person) && getPinnedDocumentCount(person) === 0;

    const roleCategory = getRoleCategory(person.role);
    const tags = person.tags || [];
    return roleCategory === category || tags.includes(category);
}

function renderCaseCommandCenter() {
    const metricsEl = document.getElementById('caseCommandMetrics');
    const pulseEl = document.getElementById('caseCommandPulse');
    const lanesEl = document.getElementById('caseCommandLanes');
    const completionEl = document.getElementById('dossierCompletionBoard');
    const debtEl = document.getElementById('sourceDebtBoard');
    const matrixEl = document.getElementById('dossierProgressMatrix');
    if (!metricsEl && !pulseEl && !lanesEl && !completionEl && !debtEl && !matrixEl) return;

    const persons = state.persons || [];
    const exactDocuments = persons.reduce((sum, person) => sum + getPinnedDocumentCount(person), 0);
    const evidenceAnchors = persons.reduce((sum, person) => sum + getEvidenceAnchorCount(person), 0);
    const timelineEntries = persons.reduce((sum, person) => sum + getDossierTimelineCount(person), 0);
    const anchoredPeople = persons.filter(person => getTotalAnchorCount(person) > 0);
    const needsExactIds = persons.filter(person => hasSourceRefCoverage(person) && getPinnedDocumentCount(person) === 0);
    const completionPercent = persons.length ? Math.round((anchoredPeople.length / persons.length) * 100) : 0;
    const readinessRows = persons.map(person => ({ person, readiness: getDossierReadiness(person) }));
    const openTodoCount = readinessRows.reduce((sum, row) => sum + row.readiness.todos.length, 0);
    const sourceDebtRefs = readinessRows.reduce((sum, row) => sum + row.readiness.sourceDebtRefs, 0);

    if (metricsEl) {
        metricsEl.innerHTML = [
            ['Dossiers', formatNumber(persons.length), 'All people currently in the local index'],
            ['Pinned EFTA anchors', formatNumber(exactDocuments + evidenceAnchors), 'Exact document IDs attached to dossiers'],
            ['Timeline entries', formatNumber(timelineEntries), 'Generated chronology items across all dossiers'],
            ['Open review steps', formatNumber(openTodoCount), 'Computed page, image, excerpt, and date checks still visible']
        ].map(([label, value, detail]) => `
            <article class="case-metric-card">
                <span>${escapeHtml(label)}</span>
                <strong>${escapeHtml(value)}</strong>
                <p>${escapeHtml(detail)}</p>
            </article>
        `).join('');
    }

    if (pulseEl) {
        renderCaseCommandPulse(pulseEl, persons, {
            exactDocuments,
            evidenceAnchors,
            timelineEntries,
            anchoredPeople,
            needsExactIds,
            sourceDebtRefs,
            openTodoCount
        });
    }

    const courtCore = persons.filter(person => ['epstein', 'maxwell'].includes(person.id));
    const pinnedAnchors = persons
        .filter(person => getTotalAnchorCount(person) > 0 && !['epstein', 'maxwell'].includes(person.id))
        .slice(0, 6);
    const heavyDebt = needsExactIds
        .slice()
        .sort((a, b) => getDossierReadiness(b).sourceDebtRefs - getDossierReadiness(a).sourceDebtRefs)
        .slice(0, 8);

    if (lanesEl) {
        lanesEl.innerHTML = [
            {
                label: 'Court-proven core',
                detail: 'Convictions, charges, statutes, and core victim-testimony context stay separated from association claims.',
                people: courtCore
            },
            {
                label: 'Pinned anchor dossiers',
                detail: 'People with exact EFTA document IDs or excerpt anchors already attached.',
                people: pinnedAnchors
            },
            {
                label: 'Source-heavy ID queue',
                detail: 'Large reference surfaces that need exact file IDs, pages, and images before stronger findings.',
                people: heavyDebt
            }
        ].map(lane => renderCaseLane(lane)).join('');
    }

    if (completionEl) {
        completionEl.innerHTML = `
            <div class="completion-ring" style="--completion:${completionPercent}%">
                <strong>${completionPercent}%</strong>
                <span>anchored</span>
            </div>
            <div class="completion-copy">
                <p class="source-radar-label">Dossier completion</p>
                <h3>${formatNumber(anchoredPeople.length)} of ${formatNumber(persons.length)} dossiers have at least one pinned anchor.</h3>
                <p>Every dossier now has a generated timeline path, but many still need exact document cards, page numbers, images, and source excerpts before the site can call them finished.</p>
            </div>
            <div class="completion-steps">
                <div><span>Exact document cards</span><strong>${formatNumber(exactDocuments)}</strong></div>
                <div><span>Evidence anchors</span><strong>${formatNumber(evidenceAnchors)}</strong></div>
                <div><span>Open ID queues</span><strong>${formatNumber(needsExactIds.length)}</strong></div>
            </div>
        `;
    }

    if (debtEl) {
        debtEl.innerHTML = `
            <p class="source-radar-label">Next research queue</p>
            <h3>Finish these first.</h3>
            <p class="source-debt-copy">Sorted by source-reference weight and missing exact document anchors.</p>
            <div class="source-debt-list">
                ${heavyDebt.map(person => renderSourceDebtRow(person)).join('')}
            </div>
        `;
    }

    if (matrixEl) {
        renderDossierProgressMatrix(matrixEl, persons);
    }

    const section = document.getElementById('case-command');
    if (section && section.dataset.bound !== 'true') {
        section.addEventListener('click', event => {
            const trigger = event.target.closest('[data-open-dossier]');
            if (!trigger) return;
            event.preventDefault();
            openDossier(trigger.dataset.openDossier);
        });
        section.dataset.bound = 'true';
    }
}

function renderCaseCommandPulse(container, persons, totals) {
    const archive = getSourceIndexById()['epstein-archive-all-documents'] || {};
    const overrideCount = Object.keys(archive.document_url_overrides || {}).length;
    const readinessRows = persons.map(person => ({ person, readiness: getDossierReadiness(person) }));
    const debtHotlist = readinessRows
        .filter(row => row.readiness.sourceDebtRefs > 0)
        .sort((a, b) => b.readiness.sourceDebtRefs - a.readiness.sourceDebtRefs)
        .slice(0, 5);
    const bestAnchored = readinessRows
        .filter(row => row.readiness.pinnedDocuments > 0)
        .sort((a, b) => b.readiness.score - a.readiness.score)
        .slice(0, 4);
    const timelineGaps = readinessRows.filter(row => row.readiness.timelineEntries < 5).length;
    const percentAnchored = persons.length ? Math.round((totals.anchoredPeople.length / persons.length) * 100) : 0;

    container.innerHTML = `
        <article class="command-pulse-card command-pulse-card-primary">
            <div>
                <p class="source-radar-label">Site-wide finish line</p>
                <h3>${formatNumber(totals.anchoredPeople.length)} of ${formatNumber(persons.length)} dossiers have pinned anchors; ${formatNumber(totals.needsExactIds.length)} still need exact IDs.</h3>
                <p>Use this as the working order: court-proven core first, verified backup paths second, source-heavy unpinned dossiers third, media claims last.</p>
            </div>
            <div class="pulse-readiness-gauge" style="--completion:${percentAnchored}%">
                <strong>${percentAnchored}%</strong>
                <span>anchor coverage</span>
            </div>
        </article>
        <article class="command-pulse-card">
            <p class="source-radar-label">High-source debt</p>
            <div class="pulse-hotlist">
                ${debtHotlist.map(row => `
                    <button type="button" data-open-dossier="${escapeHtml(row.person.id)}">
                        <span><strong>${escapeHtml(row.person.name)}</strong><small>${escapeHtml(row.readiness.stage)}</small></span>
                        <b>${formatNumber(row.readiness.sourceDebtRefs)}</b>
                    </button>
                `).join('')}
            </div>
        </article>
        <article class="command-pulse-card">
            <p class="source-radar-label">Best anchored now</p>
            <div class="pulse-hotlist pulse-hotlist-anchored">
                ${bestAnchored.map(row => `
                    <button type="button" data-open-dossier="${escapeHtml(row.person.id)}">
                        <span><strong>${escapeHtml(row.person.name)}</strong><small>${formatNumber(row.readiness.pinnedDocuments)} docs / ${formatNumber(row.readiness.evidenceAnchors)} evidence anchors</small></span>
                        <b>${row.readiness.score}%</b>
                    </button>
                `).join('')}
            </div>
        </article>
        <article class="command-pulse-card command-pulse-card-checklist">
            <p class="source-radar-label">Done means</p>
            <ul>
                <li><strong>${formatNumber(overrideCount)}</strong> verified GitHub backup paths are live.</li>
                <li><strong>${formatNumber(totals.openTodoCount)}</strong> review steps remain visible in dossier modals.</li>
                <li><strong>${formatNumber(timelineGaps)}</strong> dossiers need richer primary-date timelines.</li>
                <li><strong>${formatNumber(totals.sourceDebtRefs)}</strong> source refs still need classification or page/image pinning.</li>
            </ul>
        </article>
    `;
}

function renderCaseLane(lane) {
    return `
        <article class="case-lane">
            <div class="case-lane-heading">
                <h3>${escapeHtml(lane.label)}</h3>
                <p>${escapeHtml(lane.detail)}</p>
            </div>
            <div class="case-lane-list">
                ${lane.people.length ? lane.people.map(person => renderCasePersonRow(person)).join('') : '<p class="case-lane-empty">No dossiers in this lane yet.</p>'}
            </div>
        </article>
    `;
}

function renderCasePersonRow(person) {
    const pinnedCount = getPinnedDocumentCount(person);
    const anchorCount = getTotalAnchorCount(person);
    const timelineCount = getDossierTimelineCount(person);
    const readiness = getDossierReadiness(person);
    return `
        <button type="button" class="case-person-row" data-open-dossier="${escapeHtml(person.id)}">
            <span>
                <strong>${escapeHtml(person.name)}</strong>
                <small>${escapeHtml(person.role || 'Dossier')}</small>
            </span>
            <span class="case-person-meta">
                <b>${formatNumber(person.document_count || 0)}</b> refs
                <b>${formatNumber(anchorCount)}</b> anchors
                <b>${formatNumber(timelineCount)}</b> timeline
                <b>${readiness.score}%</b> triaged
            </span>
            <em>${escapeHtml(pinnedCount ? 'Open dossier' : getReviewDebtLabel(person))}</em>
        </button>
    `;
}

function renderSourceDebtRow(person) {
    const readiness = getDossierReadiness(person);
    return `
        <button type="button" class="source-debt-row" data-open-dossier="${escapeHtml(person.id)}">
            <span>
                <strong>${escapeHtml(person.name)}</strong>
                <small>${escapeHtml(readiness.stage)} / ${readiness.score}% triaged</small>
            </span>
            <b>${formatNumber(readiness.sourceDebtRefs)}</b>
        </button>
    `;
}

function renderDossierProgressMatrix(container, persons) {
    if (!container) return;
    const rows = persons.map(person => {
        const refs = Number(person.document_count || 0);
        const anchors = getTotalAnchorCount(person);
        const timeline = getDossierTimelineCount(person);
        const readiness = getDossierReadiness(person);
        const progress = readiness.score;
        return `
            <button type="button" class="dossier-progress-row" data-open-dossier="${escapeHtml(person.id)}" style="--dossier-progress:${progress}%">
                <span class="dossier-progress-name">
                    <strong>${escapeHtml(person.name)}</strong>
                    <small>${escapeHtml(person.role || 'Dossier')}</small>
                </span>
                <span class="dossier-progress-metrics">
                    <b>${formatNumber(refs)}</b><small>refs</small>
                    <b>${formatNumber(anchors)}</b><small>anchors</small>
                    <b>${formatNumber(timeline)}</b><small>timeline</small>
                </span>
                <span class="dossier-progress-track" aria-hidden="true"><i></i></span>
                <span class="dossier-progress-status">${escapeHtml(readiness.stage)} / ${progress}%</span>
            </button>
        `;
    }).join('');

    container.innerHTML = `
        <div class="dossier-progress-heading">
            <div>
                <p class="source-radar-label">Every-dossier progress map</p>
                <h3>All people stay in the work queue until anchors, pages, images, and timelines are pinned.</h3>
            </div>
            <span>${formatNumber(persons.length)} dossiers</span>
        </div>
        <div class="dossier-progress-table" role="list">
            ${rows}
        </div>
    `;
}

// ===========================================
// SOURCE DASHBOARD / MEDIA BRIEFING
// ===========================================
function renderSourceDashboard() {
    const officialGrid = document.getElementById('officialSourcesGrid');
    const externalGrid = document.getElementById('externalSourcesGrid');
    const backupBoard = document.getElementById('githubBackupBoard');
    if (!officialGrid && !externalGrid && !backupBoard) return;

    renderGithubBackupBoard(backupBoard);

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

function renderGithubBackupBoard(container) {
    if (!container) return;

    const archive = getSourceIndexById()['epstein-archive-all-documents'] || {};
    const overrides = archive.document_url_overrides || {};
    const overrideEntries = Object.entries(overrides);
    const verifiedPattern = archive.document_url_pattern_verified !== false;
    const sampleEntries = overrideEntries.slice(0, 5);

    container.innerHTML = `
        <div class="github-backup-copy">
            <p class="source-radar-label">GitHub backup routing</p>
            <h3>Document links prefer verified backup files before falling back to the archive index.</h3>
            <p>${escapeHtml(archive.document_url_pattern_note || 'When exact backup files are known, OWL routes directly to them; otherwise it keeps the broader document index visible for discovery.')}</p>
        </div>
        <div class="github-backup-metrics">
            <div><strong>${formatNumber(overrideEntries.length)}</strong><span>verified overrides</span></div>
            <div><strong>${verifiedPattern ? 'on' : 'off'}</strong><span>direct pattern</span></div>
            <div><strong>${archive.last_checked ? escapeHtml(archive.last_checked) : 'pending'}</strong><span>last checked</span></div>
        </div>
        ${sampleEntries.length ? `
            <div class="github-backup-files" aria-label="Verified backup file examples">
                ${sampleEntries.map(([id, url]) => `
                    <a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">
                        <strong>${escapeHtml(id)}</strong>
                        <span>${escapeHtml(url.replace(/^https?:\/\/(raw\.)?githubusercontent\.com\//, '').replace(/^https?:\/\/github\.com\//, ''))}</span>
                    </a>
                `).join('')}
            </div>
        ` : ''}
    `;
}

function tagExploratoryLeadSections() {
    const exploratorySections = [
        'coded-language',
        'secret-societies',
        'cross-scandal',
        'recruitment-pipeline',
        'pr-machine',
        'cipher-diary',
        'death-coverup',
        'the-redacted',
        'network-expands'
    ];

    exploratorySections.forEach(sectionId => {
        const section = document.getElementById(sectionId);
        if (!section || section.querySelector('.exploratory-lead-banner')) return;
        section.classList.add('exploratory-lead-section');
        section.insertAdjacentHTML('afterbegin', `
            <div class="exploratory-lead-banner">
                <span>Exploratory lead module</span>
                <strong>Use for research direction, not standalone proof.</strong>
                <p>Promote anything from this section only after exact files, pages, images, court records, or source transcripts are pinned.</p>
            </div>
        `);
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
    const safeInitials = escapeHtml(getInitials(person.name));
    const noPhotoHtml = `<div class="person-photo no-photo" role="img" aria-label="No licensed photo available for ${safeName}">${safeInitials}</div>`;
    const photoHtml = person.photo
        ? `<img class="person-photo" src="${safePhoto}" alt="${safeName}" loading="lazy" decoding="async" data-initials="${safeInitials}" onerror="this.outerHTML='<div class=&quot;person-photo no-photo&quot;>'+this.dataset.initials+'</div>'">`
        : noPhotoHtml;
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
    const anchorCount = getTotalAnchorCount(person);
    const timelineCount = getDossierTimelineCount(person);
    const reviewDebt = getReviewDebtLabel(person);
    const reviewState = getPinnedDocumentCount(person) > 0 ? 'is-started' : 'needs-work';
    const readiness = getDossierReadiness(person);
    card.setAttribute('data-review', reviewState);
    card.style.setProperty('--dossier-readiness', `${readiness.score}%`);
    const reviewStripHtml = `
        <div class="person-review-strip" aria-label="Dossier review status">
            <span><strong>${formatNumber(anchorCount)}</strong><small>Anchors</small></span>
            <span><strong>${formatNumber(timelineCount)}</strong><small>Timeline</small></span>
            <span class="person-review-state ${reviewState}">${escapeHtml(reviewDebt)}</span>
            <span class="person-readiness-meter" aria-label="${readiness.score}% triaged"><i></i></span>
            <span class="person-readiness-label">${readiness.score}% triaged</span>
        </div>
    `;

    if (isFeatured) {
        card.innerHTML = `
            ${photoHtml}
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
                ${reviewStripHtml}
                <a href="#" class="view-dossier" data-person-id="${safeId}">
                    View Dossier →
                </a>
            </div>
        `;
    } else {
        card.innerHTML = `
            <div class="person-header">
                <div class="person-photo-wrapper">
                    ${photoHtml}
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
            ${reviewStripHtml}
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
    state.filteredPersons = state.persons.filter(person => personMatchesFilter(person, category));
    applySearch();
}

function applySearch() {
    // First apply category filter
    state.filteredPersons = state.persons.filter(person => personMatchesFilter(person, state.currentFilter));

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
    state.currentDossierPerson = person;

    const overlay = document.getElementById('dossierOverlay');
    const photo = document.getElementById('dossierPhoto');
    const name = document.getElementById('dossierName');
    const role = document.getElementById('dossierRole');
    const badges = document.getElementById('dossierBadges');

    // Set photo (rebuild the element each time: a previous fallback may have replaced the <img>)
    const dossierInitials = `<div id="dossierPhoto" class="dossier-photo no-photo">${escapeHtml(getInitials(person.name))}</div>`;
    if (person.photo) {
        const img = document.createElement('img');
        img.id = 'dossierPhoto';
        img.className = 'dossier-photo';
        img.alt = person.name || 'Person dossier photo';
        img.onerror = () => { img.outerHTML = dossierInitials; };
        img.src = person.photo;
        photo.replaceWith(img);
    } else {
        photo.outerHTML = dossierInitials;
    }

    // Set name and role
    name.textContent = person.name || '';
    role.textContent = person.role || '';

    // Set badges
    badges.innerHTML = getStatusBadge(person.status);

    document.querySelectorAll('.dossier-panel').forEach(panel => {
        panel.removeAttribute('data-loaded');
    });

    // Populate all panels from the same active person record.
    populateDossierOverview(person);
    populateDossierDocuments(person);
    populateDossierConnections(person);
    populateDossierTimeline(person);
    switchDossierTab('overview');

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

    const readiness = getDossierReadiness(person);
    const sourceTodos = getComputedSourceTodos(person);
    let html = '<div class="dossier-overview-stack">';

    // Document count and source posture
    html += `
        <div class="dossier-readiness-snapshot" style="--dossier-readiness:${readiness.score}%">
            <div class="dossier-readiness-main">
                <p class="source-radar-label">Dossier readiness</p>
                <h3>${escapeHtml(readiness.stage)}</h3>
                <div class="dossier-readiness-bar" aria-hidden="true"><i></i></div>
                <p class="dossier-source-note"><strong>Source posture:</strong> ${escapeHtml(getPersonSourceLabel(person))}. ${escapeHtml(getPersonCautionNote(person) || 'Primary allegations are tied to court/DOJ records where available; inferences remain labelled.')}</p>
            </div>
            <div class="dossier-readiness-score">
                <strong>${readiness.score}%</strong>
                <span>triaged</span>
            </div>
            <div class="dossier-readiness-grid">
                <div><span>Source refs</span><strong>${formatNumber(person.document_count || 0)}</strong></div>
                <div><span>Document cards</span><strong>${formatNumber(readiness.pinnedDocuments)}</strong></div>
                <div><span>Evidence anchors</span><strong>${formatNumber(readiness.evidenceAnchors)}</strong></div>
                <div><span>Timeline items</span><strong>${formatNumber(readiness.timelineEntries)}</strong></div>
                <div><span>Open steps</span><strong>${formatNumber(sourceTodos.length)}</strong></div>
                <div><span>Source debt</span><strong>${formatNumber(readiness.sourceDebtRefs)}</strong></div>
            </div>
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

function populateDossierDocuments(person = state.currentDossierPerson) {
    const panel = document.getElementById('dossierDocumentsPanel');
    if (!panel || !person) return;

    const documents = person.key_documents || [];
    const evidence = person.key_evidence || [];
    const sourceTodos = getComputedSourceTodos(person);

    panel.innerHTML = `
        <div class="dossier-panel-stack">
            <div class="dossier-panel-heading">
                <span class="source-radar-label">Document review</span>
                <h3>${escapeHtml(person.name)} source references</h3>
                <p>Document IDs and evidence excerpts are shown as review anchors. Counts are source-reference signals, not proof by themselves.</p>
            </div>
            ${documents.length ? `
                <ul class="dossier-document-list dossier-document-list-detailed">
                    ${documents.map(doc => `
                        <li>
                            <div>
                                <strong>${escapeHtml(doc.title || doc.id || 'Referenced document')}</strong>
                                <small>${escapeHtml(doc.type || 'source')} ${doc.id ? ` / ${escapeHtml(doc.id)}` : ''}</small>
                                ${doc.source_posture ? `<small>${escapeHtml(doc.source_posture)}</small>` : ''}
                                ${doc.claim_status ? `<p class="document-claim-status">${escapeHtml(doc.claim_status)}</p>` : ''}
                                ${doc.notes ? `<p class="document-claim-status">${escapeHtml(doc.notes)}</p>` : ''}
                            </div>
                            ${renderDocumentLink(doc.url || doc.source_url || doc.id, doc.id || 'Open source')}
                        </li>
                    `).join('')}
                </ul>
            ` : `
                <div class="dossier-empty-state">
                    <strong>No specific document IDs are attached yet.</strong>
                    <p>This dossier still carries ${formatNumber(person.document_count || 0)} source refs in the local index. The next research pass should pin exact file IDs, pages, or images before adding claim-level findings.</p>
                </div>
            `}
            ${evidence.length ? `
                <div class="dossier-evidence-list">
                    <h4>Evidence excerpts to verify</h4>
                    ${evidence.map(item => `
                        <blockquote>
                            <p>&ldquo;${escapeHtml(item.quote)}&rdquo;</p>
                            <cite>
                                ${escapeHtml(item.source || 'source pending')}
                                ${item.document_id ? ` / ${renderDocumentLink(item.document_id, item.document_id)}` : ''}
                            </cite>
                            ${item.significance ? `<small>${escapeHtml(item.significance)}</small>` : ''}
                        </blockquote>
                    `).join('')}
                </div>
            ` : ''}
            ${sourceTodos.length ? `
                <div class="dossier-source-todo-list">
                    <h4>Source review TODOs</h4>
                    <ul>
                        ${sourceTodos.map(item => `<li>${escapeHtml(item)}</li>`).join('')}
                    </ul>
                </div>
            ` : ''}
        </div>
    `;

    panel.setAttribute('data-loaded', 'true');
}

function populateDossierConnections(person = state.currentDossierPerson) {
    const panel = document.getElementById('dossierConnectionsPanel');
    if (!panel || !person) return;

    const groups = [
        ['Tags', person.tags],
        ['Role in enterprise / case', person.role_in_enterprise || person.role_in_case ? arrayify(person.role_in_enterprise || person.role_in_case) : []],
        ['Key actions', person.key_actions],
        ['Key facts', person.key_facts],
        ['Testimony', person.testimony],
        ['Charges convicted', person.charges_convicted]
    ].filter(([, values]) => values && values.length);

    panel.innerHTML = `
        <div class="dossier-panel-stack">
            <div class="dossier-panel-heading">
                <span class="source-radar-label">Connection review</span>
                <h3>How this dossier is connected in the local index</h3>
                <p>Connections are navigation aids. A tag, contact, mention, flight-log appearance, or email reference is not treated as proof of wrongdoing.</p>
            </div>
            ${groups.length ? `
                <div class="dossier-connection-grid">
                    ${groups.map(([label, values]) => `
                        <article>
                            <h4>${escapeHtml(label)}</h4>
                            <ul>
                                ${values.map(value => `<li>${escapeHtml(value)}</li>`).join('')}
                            </ul>
                        </article>
                    `).join('')}
                </div>
            ` : `
                <div class="dossier-empty-state">
                    <strong>No structured connection tags beyond role/status yet.</strong>
                    <p>Next pass: attach this person to specific documents, entities, properties, aircraft, or communications where the source record supports it.</p>
                </div>
            `}
            ${person.context || person.notes ? `
                <div class="dossier-context-note">
                    ${person.context ? `<p><strong>Context:</strong> ${escapeHtml(person.context)}</p>` : ''}
                    ${person.notes ? `<p><strong>Notes:</strong> ${escapeHtml(person.notes)}</p>` : ''}
                </div>
            ` : ''}
        </div>
    `;

    panel.setAttribute('data-loaded', 'true');
}

function populateDossierTimeline(person = state.currentDossierPerson) {
    const panel = document.getElementById('dossierTimelinePanel');
    if (!panel || !person) return;

    const events = buildDossierTimeline(person);
    const datedCount = events.filter(event => event.date_quality !== 'needs-source-date').length;
    const todoCount = events.filter(event => event.date_quality === 'needs-source-date').length;

    panel.innerHTML = `
        <div class="dossier-panel-stack">
            <div class="dossier-panel-heading">
                <span class="source-radar-label">Person timeline</span>
                <h3>${escapeHtml(person.name)} chronology</h3>
                <p>${formatNumber(events.length)} timeline entries generated from the current dossier data: ${formatNumber(datedCount)} dated/date-range entries and ${formatNumber(todoCount)} source-date TODOs.</p>
            </div>
            <div class="dossier-timeline-summary" aria-label="Timeline summary">
                <div><span>Total entries</span><strong>${formatNumber(events.length)}</strong></div>
                <div><span>Dated entries</span><strong>${formatNumber(datedCount)}</strong></div>
                <div><span>Needs source-date check</span><strong>${formatNumber(todoCount)}</strong></div>
            </div>
            <ol class="dossier-timeline-list">
                ${events.map(event => `
                    <li class="dossier-timeline-event ${escapeHtml(event.date_quality)}">
                        <div class="dossier-timeline-date">
                            <span>${escapeHtml(event.date_label)}</span>
                            <small>${escapeHtml(event.type)}</small>
                        </div>
                        <div class="dossier-timeline-card">
                            <div class="dossier-timeline-card-topline">
                                <h4>${escapeHtml(event.title)}</h4>
                                <span>${escapeHtml(event.confidence)}</span>
                            </div>
                            <p>${escapeHtml(event.description)}</p>
                            ${event.source ? `<small>${escapeHtml(event.source)}</small>` : ''}
                            ${event.document_id ? `<div class="timeline-source-link">${renderDocumentLink(event.document_id, event.document_id)}</div>` : ''}
                        </div>
                    </li>
                `).join('')}
            </ol>
            <div class="dossier-context-note">
                <p><strong>Next research pass:</strong> replace generic review items with exact dates, file IDs, page numbers, and source images where available. Undated relationship, role, or note entries stay visible so the missing work is easy to assign.</p>
            </div>
        </div>
    `;

    panel.setAttribute('data-loaded', 'true');
}

function buildDossierTimeline(person) {
    const events = [];
    const addEvent = (event) => {
        if (!event?.title || !event.description) return;
        const dateInfo = getTimelineDateInfo(event.date || event.text || event.description);
        const dateLabel = event.date_label || dateInfo.label || 'Needs source date';
        events.push({
            title: event.title,
            description: event.description,
            source: event.source || '',
            document_id: event.document_id || '',
            type: event.type || 'Review item',
            confidence: event.confidence || (dateInfo.quality === 'needs-source-date' ? 'Needs date check' : 'Dossier-derived'),
            date_label: dateLabel,
            date_quality: event.date_quality || dateInfo.quality,
            sort_key: event.sort_key || dateInfo.sort || 99999999
        });
    };

    Object.entries(person.timeline || {}).forEach(([key, value]) => {
        addEvent({
            date: value,
            date_label: value,
            type: 'Recorded timeline',
            confidence: 'Structured dossier date',
            title: formatTimelineKey(key),
            description: `${formatTimelineKey(key)} recorded for ${person.name}.`
        });
    });

    if (person.conviction_date) {
        addEvent({
            date: person.conviction_date,
            date_label: person.conviction_date,
            type: 'Court outcome',
            confidence: 'Structured dossier date',
            title: 'Conviction date',
            description: `${person.name} conviction date recorded in the dossier.${person.sentence ? ` Sentence listed as ${person.sentence}.` : ''}`
        });
    }

    if (person.death_date && !person.timeline?.death) {
        addEvent({
            date: person.death_date,
            date_label: person.death_date,
            type: 'Biographical',
            confidence: 'Structured dossier date',
            title: 'Death date',
            description: `${person.name} death date recorded in the dossier.`
        });
    }

    if (person.relationship_period) {
        addEvent({
            date: person.relationship_period,
            date_label: person.relationship_period,
            type: 'Relationship period',
            confidence: 'Structured dossier period',
            title: 'Relationship period',
            description: `${person.name} relationship period recorded as ${person.relationship_period}.`
        });
    }

    (person.key_evidence || []).forEach((evidence, index) => {
        const dateInfo = getTimelineDateInfo(`${evidence.source || ''} ${evidence.quote || ''}`);
        addEvent({
            date: dateInfo.label,
            date_label: dateInfo.label || 'Needs source date',
            date_quality: dateInfo.quality,
            sort_key: dateInfo.sort || 70000000 + index,
            type: 'Evidence excerpt',
            confidence: evidence.document_id ? 'Document-linked excerpt' : 'Excerpt needs file check',
            title: evidence.significance || `Evidence excerpt ${index + 1}`,
            description: evidence.quote || evidence.source || 'Evidence excerpt requires source review.',
            source: evidence.source || '',
            document_id: evidence.document_id || ''
        });
    });

    (person['2026_revelations'] || []).forEach((item, index) => {
        const dateInfo = getTimelineDateInfo(item);
        addEvent({
            date: dateInfo.label,
            date_label: dateInfo.label || '2026 release note',
            date_quality: dateInfo.quality === 'needs-source-date' ? 'needs-source-date' : dateInfo.quality,
            sort_key: dateInfo.sort || 80000000 + index,
            type: '2026 disclosure',
            confidence: dateInfo.quality === 'needs-source-date' ? 'Needs source-date check' : 'Date extracted from note',
            title: summarizeTimelineText(item),
            description: item
        });
    });

    [
        ['Key fact', person.key_facts],
        ['Key action', person.key_actions],
        ['Role / case context', person.role_in_enterprise || person.role_in_case ? arrayify(person.role_in_enterprise || person.role_in_case) : []],
        ['Testimony', person.testimony],
        ['Convicted charge', person.charges_convicted],
        ['Source review TODO', getComputedSourceTodos(person)]
    ].forEach(([type, values], groupIndex) => {
        (values || []).forEach((item, index) => {
            const dateInfo = getTimelineDateInfo(item);
            addEvent({
                date: dateInfo.label,
                date_label: dateInfo.label || 'Needs source date',
                date_quality: dateInfo.quality,
                sort_key: dateInfo.sort || 90000000 + (groupIndex * 100) + index,
                type,
                confidence: dateInfo.quality === 'needs-source-date' ? 'Needs source-date check' : 'Date extracted from note',
                title: summarizeTimelineText(item),
                description: item
            });
        });
    });

    if (person.context) {
        const dateInfo = getTimelineDateInfo(person.context);
        addEvent({
            date: dateInfo.label,
            date_label: dateInfo.label || 'Context note',
            date_quality: dateInfo.quality,
            sort_key: dateInfo.sort || 95000000,
            type: 'Context',
            confidence: dateInfo.quality === 'needs-source-date' ? 'Needs source-date check' : 'Date extracted from note',
            title: 'Context note',
            description: person.context
        });
    }

    if (person.notes) {
        const dateInfo = getTimelineDateInfo(person.notes);
        addEvent({
            date: dateInfo.label,
            date_label: dateInfo.label || 'Notes / caution',
            date_quality: dateInfo.quality,
            sort_key: dateInfo.sort || 96000000,
            type: 'Caution',
            confidence: 'Dossier note',
            title: 'Caution note',
            description: person.notes
        });
    }

    addEvent({
        date_label: 'Current index',
        date_quality: 'needs-source-date',
        sort_key: 99000000,
        type: 'Research TODO',
        confidence: 'Coverage gap',
        title: 'Pin exact source chronology',
        description: `Review ${formatNumber(person.document_count || 0)} source refs for exact file IDs, dates, pages, and document images connected to ${person.name}.`
    });

    return dedupeTimelineEvents(events).sort((a, b) => a.sort_key - b.sort_key || a.title.localeCompare(b.title));
}

function getTimelineDateInfo(value) {
    const text = String(value || '').trim();
    if (!text) return { label: '', sort: 0, quality: 'needs-source-date' };

    const iso = text.match(/\b(19|20)\d{2}-\d{2}-\d{2}\b/);
    if (iso) return { label: iso[0], sort: Number(iso[0].replace(/-/g, '')), quality: 'exact-date' };

    const monthNames = '(January|February|March|April|May|June|July|August|September|October|November|December|Jan\\.?|Feb\\.?|Mar\\.?|Apr\\.?|Jun\\.?|Jul\\.?|Aug\\.?|Sept\\.?|Sep\\.?|Oct\\.?|Nov\\.?|Dec\\.?)';
    const monthDayYear = text.match(new RegExp(`\\b${monthNames}\\s+\\d{1,2},\\s*(19|20)\\d{2}\\b`, 'i'));
    if (monthDayYear) return { label: monthDayYear[0], sort: sortFromDateLabel(monthDayYear[0]), quality: 'exact-date' };

    const monthYear = text.match(new RegExp(`\\b${monthNames}\\s+(19|20)\\d{2}\\b`, 'i'));
    if (monthYear) return { label: monthYear[0], sort: sortFromDateLabel(monthYear[0]), quality: 'month-year' };

    const yearRange = text.match(/\b((?:19|20)\d{2})\s*[-–]\s*((?:19|20)?\d{2})\b/);
    if (yearRange) {
        const end = yearRange[2].length === 2 ? `${yearRange[1].slice(0, 2)}${yearRange[2]}` : yearRange[2];
        return { label: `${yearRange[1]}-${end}`, sort: Number(yearRange[1]) * 10000, quality: 'date-range' };
    }

    const year = text.match(/\b(19|20)\d{2}\b/);
    if (year) return { label: year[0], sort: Number(year[0]) * 10000, quality: 'year' };

    const monthDay = text.match(new RegExp(`\\b${monthNames}\\s+\\d{1,2}\\b`, 'i'));
    if (monthDay) return { label: monthDay[0], sort: 85000000 + sortFromDateLabel(monthDay[0]), quality: 'needs-year' };

    return { label: '', sort: 0, quality: 'needs-source-date' };
}

function sortFromDateLabel(label) {
    const text = String(label || '').replace(/\./g, '');
    const months = {
        january: 1, jan: 1,
        february: 2, feb: 2,
        march: 3, mar: 3,
        april: 4, apr: 4,
        may: 5,
        june: 6, jun: 6,
        july: 7, jul: 7,
        august: 8, aug: 8,
        september: 9, sept: 9, sep: 9,
        october: 10, oct: 10,
        november: 11, nov: 11,
        december: 12, dec: 12
    };
    const year = Number((text.match(/\b(19|20)\d{2}\b/) || ['0'])[0]);
    const monthMatch = text.match(/[A-Za-z]+/);
    const month = monthMatch ? months[monthMatch[0].toLowerCase()] || 1 : 1;
    const day = Number((text.match(/\b\d{1,2}\b/) || ['1'])[0]);
    return (year || 0) * 10000 + month * 100 + day;
}

function summarizeTimelineText(text) {
    const value = String(text || '').trim();
    if (value.length <= 72) return value;
    return `${value.slice(0, 69).trim()}...`;
}

function formatTimelineKey(key) {
    return String(key || '')
        .replace(/_/g, ' ')
        .replace(/\b\w/g, char => char.toUpperCase());
}

function arrayify(value) {
    if (Array.isArray(value)) return value;
    if (value == null || value === '') return [];
    return [String(value)];
}

function dedupeTimelineEvents(events) {
    const seen = new Set();
    return events.filter(event => {
        const key = `${event.date_label}|${event.title}|${event.description}`.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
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
