/**
 * OWL Analysis System v4.1
 * Evidence Vault - source-labelled static evidence browser
 */

let evidenceIndex = {};

document.addEventListener('DOMContentLoaded', () => {
    initVault();
});

async function initVault() {
    const tabs = document.querySelectorAll('.vault-tab');
    const grid = document.getElementById('vaultGrid');
    
    if (!tabs.length || !grid) {
        console.error('Vault elements not found');
        return;
    }

    try {
        const response = await fetch('data/evidence-index.json');
        evidenceIndex = await response.json();
    } catch (error) {
        console.error('Evidence index unavailable:', error);
        grid.innerHTML = '<div class="loading-card">Evidence index unavailable.</div>';
        return;
    }

    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            tabs.forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            loadVaultCategory(tab.getAttribute('data-category'), grid);
        });
    });

    loadVaultCategory('flight', grid);
}

function loadVaultCategory(category, container) {
    const evidence = evidenceIndex.categories?.[category] || [];
    container.innerHTML = '';
    
    if (evidence.length === 0) {
        container.innerHTML = '<div style="grid-column: 1/-1; text-align: center; padding: 2rem; color: var(--text-muted);">No evidence in this category</div>';
        return;
    }

    evidence.forEach(item => container.appendChild(createEvidenceCard(item)));
}

function evidenceEscape(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

function evidenceDocumentUrl(documentId) {
    if (typeof resolveDocumentUrl === 'function') {
        return resolveDocumentUrl(documentId);
    }

    const match = String(documentId || '').match(/\bEFTA\s*0*\d{4,}\b/i);
    if (!match) return 'https://epstein-docs.github.io/all-documents/';
    const normalized = match[0].replace(/[^0-9]/g, '');
    return `https://epstein-docs.github.io/document/efta${normalized}/`;
}

function evidencePrimaryUrl(evidence) {
    const firstDocumentId = (evidence.document_ids || []).find(id => /\bEFTA/i.test(id));
    if (firstDocumentId) return evidenceDocumentUrl(firstDocumentId);
    if (/justice\.gov|vault\.fbi\.gov/i.test(evidence.source_url || '')) {
        return 'https://epstein-docs.github.io/all-documents/';
    }
    return evidence.source_url || evidence.local_path || '#';
}

function createEvidenceCard(evidence) {
    const card = document.createElement('article');
    card.className = 'evidence-card source-evidence-card clickable-source-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'link');
    card.setAttribute('aria-label', `Open referenced evidence source: ${evidence.title || 'evidence item'}`);
    const primaryUrl = evidencePrimaryUrl(evidence);
    const documentLinks = (evidence.document_ids || []).map(id => {
        const label = evidenceEscape(id);
        if (!/\bEFTA/i.test(id)) return `<span>${label}</span>`;
        return `<a href="${evidenceEscape(evidenceDocumentUrl(id))}" target="_blank" rel="noopener noreferrer" class="inline-efta-link github-backup-link">${label}</a>`;
    }).join(' <span aria-hidden="true">/</span> ');
    
    card.innerHTML = `
        <div class="classification-badge classification-confidential">${evidenceEscape(evidence.confidence)}</div>
        <h3 class="evidence-title">${evidenceEscape(evidence.title)}</h3>
        <div class="evidence-date">${evidenceEscape(evidence.date)}</div>
        <div class="evidence-excerpt">${evidenceEscape(evidence.excerpt)}</div>
        ${documentLinks ? `<div class="evidence-docids">${documentLinks}</div>` : ''}
        <div class="evidence-actions">
            ${evidence.local_path ? `<a href="${evidenceEscape(evidence.local_path)}" class="source-link">Local brief →</a>` : ''}
            ${primaryUrl ? `<a href="${evidenceEscape(primaryUrl)}" target="_blank" rel="noopener noreferrer" class="source-link">GitHub backup ↗</a>` : ''}
        </div>
    `;

    const openPrimaryLink = () => {
        const primaryLink = card.querySelector('a[target="_blank"]') || card.querySelector('a');
        if (primaryLink) primaryLink.click();
    };

    card.addEventListener('click', (event) => {
        if (event.target.closest('a')) return;
        openPrimaryLink();
    });
    
    card.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openPrimaryLink();
        }
    });
    
    return card;
}
