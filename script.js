'use strict';

// State
let nodes = [];
let connections = [];
let nextNodeId = 1;
let selectedNodeId = null;
let selectedConnection = null;
let isConnecting = false;
let connectSourceId = null;
let isDeleteMode = false;
let tempLine = null;
let dragStartX = 0, dragStartY = 0;
let nodeCounter = 0;

// DOM refs
const canvas = document.getElementById('canvas');
const connectionsSvg = document.querySelector('.connections-layer') || createConnectionsLayer();
const statusBar = document.getElementById('status-bar');

function createConnectionsLayer() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('connections-layer');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    canvas.appendChild(svg);
    return svg;
}

function createSVGElement(tag, attrs = {}) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs)) {
        el.setAttribute(k, v);
    }
    return el;
}

// --- Node operations ---
function createNode(x, y, data = {}) {
    const id = data.id || `node-${nextNodeId++}`;
    nodeCounter++;
    
    const node = {
        id,
        x: x || 100 + Math.random() * 200,
        y: y || 100 + Math.random() * 200,
        title: data.title || `タスク ${nodeCounter}`,
        description: data.description || '',
        deadline: data.deadline || '',
        priority: data.priority || 'medium',
        color: data.color || '#667eea',
        createdAt: data.createdAt || new Date().toISOString()
    };
    
    nodes.push(node);
    renderNode(node);
    updateStatus();
    return node;
}

function renderNode(node) {
    const el = document.createElement('div');
    el.className = 'node';
    el.id = node.id;
    el.dataset.id = node.id;
    el.style.left = `${node.x}px`;
    el.style.top = `${node.y}px`;
    el.style.borderColor = node.color;
    
    const priorityClass = `priority-${node.priority}`;
    el.classList.add(priorityClass);
    
    // HTML structure
    el.innerHTML = `
        <div class="node-header">
            <div class="node-title" contenteditable="true">${escapeHtml(node.title)}</div>
            <div class="node-actions">
                <button class="edit-btn" title="編集">✏️</button>
                <button class="connect-btn" title="接続開始">↗</button>
                <button class="delete-node-btn" title="削除">×</button>
            </div>
        </div>
        ${node.description ? `<div class="node-content">${escapeHtml(node.description)}</div>` : ''}
        <div class="node-meta">
            ${node.priority !== 'medium' ? `<span class="node-badge badge-${node.priority}">${getPriorityLabel(node.priority)}</span>` : ''}
            ${node.deadline ? `<span>📅 ${node.deadline}</span>` : ''}
        </div>
    `;
    
    // Event listeners
    el.addEventListener('mousedown', (e) => onNodeMouseDown(e, node));
    el.addEventListener('dblclick', () => openNodeEditor(node));
    
    const title = el.querySelector('.node-title');
    title.addEventListener('blur', () => {
        node.title = title.textContent.trim() || 'Untitled';
    });
    title.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); title.blur(); }
    });
    
    el.querySelector('.edit-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        openNodeEditor(node);
    });
    
    el.querySelector('.connect-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        startConnection(node);
    });
    
    el.querySelector('.delete-node-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteNode(node.id);
    });
    
    canvas.appendChild(el);
    renderConnections();
}

function removeNodeElement(id) {
    const el = document.getElementById(id);
    if (el) el.remove();
}

function deleteNode(id) {
    const idx = nodes.findIndex(n => n.id === id);
    if (idx === -1) return;
    
    nodes.splice(idx, 1);
    connections = connections.filter(c => c.source !== id && c.target !== id);
    removeNodeElement(id);
    renderConnections();
    updateStatus();
    
    if (selectedNodeId === id) selectedNodeId = null;
}

function getPriorityLabel(p) {
    const map = { low: '低', medium: '中', high: '高', critical: '緊急' };
    return map[p] || '中';
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// --- Connection operations ---
function addConnection(sourceId, targetId) {
    if (sourceId === targetId) return false;
    if (connections.some(c => c.source === sourceId && c.target === targetId)) return false;
    
    connections.push({ source: sourceId, target: targetId });
    renderConnections();
    updateStatus();
    return true;
}

function removeConnection(sourceId, targetId) {
    connections = connections.filter(c => !(c.source === sourceId && c.target === targetId));
    renderConnections();
    updateStatus();
}

function renderConnections() {
    connectionsSvg.innerHTML = '';
    
    connections.forEach((conn, index) => {
        const srcEl = document.getElementById(conn.source);
        const tgtEl = document.getElementById(conn.target);
        if (!srcEl || !tgtEl) return;
        
        const srcRect = srcEl.getBoundingClientRect();
        const tgtRect = tgtEl.getBoundingClientRect();
        const canvasRect = canvas.getBoundingClientRect();
        
        const x1 = srcRect.left - canvasRect.left + srcRect.width / 2;
        const y1 = srcRect.top - canvasRect.top + srcRect.height;
        const x2 = tgtRect.left - canvasRect.left + tgtRect.width / 2;
        const y2 = tgtRect.top - canvasRect.top;
        
        // Control points for curved line
        const dy = Math.abs(y2 - y1);
        const cpOffset = Math.max(50, dy * 0.5);
        
        const path = createSVGElement('path', {
            class: 'connection-line',
            d: `M ${x1} ${y1} C ${x1} ${y1 + cpOffset}, ${x2} ${y2 - cpOffset}, ${x2} ${y2}`,
            'data-source': conn.source,
            'data-target': conn.target
        });
        
        path.addEventListener('click', (e) => {
            e.stopPropagation();
            selectedConnection = conn;
            document.querySelectorAll('.connection-line').forEach(l => l.classList.remove('selected'));
            path.classList.add('selected');
            
            if (isDeleteMode) {
                removeConnection(conn.source, conn.target);
                selectedConnection = null;
            }
        });
        
        connectionsSvg.appendChild(path);
    });
}

function startConnection(node) {
    isConnecting = !isConnecting;
    if (isConnecting) {
        connectSourceId = node.id;
        document.querySelectorAll('.node').forEach(el => el.style.cursor = 'crosshair');
        document.getElementById('connect-mode-btn').classList.add('active');
    } else {
        cancelConnection();
    }
}

function cancelConnection() {
    isConnecting = false;
    connectSourceId = null;
    document.querySelectorAll('.node').forEach(el => el.style.cursor = 'grab');
    document.getElementById('connect-mode-btn').classList.remove('active');
    if (tempLine) {
        tempLine.remove();
        tempLine = null;
    }
}

// --- Node dragging ---
function onNodeMouseDown(e, node) {
    if (e.button !== 0) return;
    if (e.target.closest('.node-actions')) return;
    if (e.target.closest('.node-title') && e.target.closest('.node-title')?.isContentEditable) return;
    
    if (isConnecting && connectSourceId) {
        if (connectSourceId !== node.id) {
            addConnection(connectSourceId, node.id);
        }
        cancelConnection();
        return;
    }
    
    if (isDeleteMode) {
        deleteNode(node.id);
        return;
    }
    
    // Select node
    selectNode(node.id);
    
    // Start dragging
    const el = document.getElementById(node.id);
    const rect = el.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const offsetX = startX - rect.left;
    const offsetY = startY - rect.top;
    
    el.classList.add('dragging');
    
    function onMouseMove(me) {
        const canvasRect = canvas.getBoundingClientRect();
        const newX = me.clientX - canvasRect.left - offsetX;
        const newY = me.clientY - canvasRect.top - offsetY;
        
        node.x = Math.max(0, newX);
        node.y = Math.max(0, newY);
        el.style.left = `${node.x}px`;
        el.style.top = `${node.y}px`;
        renderConnections();
    }
    
    function onMouseUp() {
        el.classList.remove('dragging');
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        autoSave();
    }
    
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
}

function selectNode(id) {
    selectedNodeId = id;
    selectedConnection = null;
    document.querySelectorAll('.node').forEach(el => el.classList.remove('selected'));
    document.querySelectorAll('.connection-line').forEach(l => l.classList.remove('selected'));
    
    if (id) {
        const el = document.getElementById(id);
        if (el) el.classList.add('selected');
    }
}

// --- Node Editor Modal ---
function openNodeEditor(node) {
    const modal = document.getElementById('node-modal');
    document.getElementById('node-title-input').value = node.title;
    document.getElementById('node-desc-input').value = node.description;
    document.getElementById('node-deadline-input').value = node.deadline;
    document.getElementById('node-priority-select').value = node.priority;
    document.getElementById('node-color-input').value = node.color;
    
    modal.classList.add('active');
    modal.dataset.nodeId = node.id;
}

document.getElementById('node-save-btn').addEventListener('click', () => {
    const modal = document.getElementById('node-modal');
    const nodeId = modal.dataset.nodeId;
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;
    
    node.title = document.getElementById('node-title-input').value.trim() || 'Untitled';
    node.description = document.getElementById('node-desc-input').value.trim();
    node.deadline = document.getElementById('node-deadline-input').value;
    node.priority = document.getElementById('node-priority-select').value;
    node.color = document.getElementById('node-color-input').value;
    
    modal.classList.remove('active');
    removeNodeElement(node.id);
    renderNode(node);
    autoSave();
});

// Modal close
document.querySelectorAll('.close-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.target.closest('.modal').classList.remove('active');
    });
});

// Close modals on outside click
document.querySelectorAll('.modal').forEach(m => {
    m.addEventListener('click', (e) => {
        if (e.target === m) m.classList.remove('active');
    });
});

// --- Save / Load ---
const STORAGE_KEY = 'taskflow_data';

function autoSave() {
    try {
        const data = { nodes, connections, nextNodeId, nodeCounter };
        localStorage.setItem(STORAGE_KEY + '_autosave', JSON.stringify(data));
    } catch (e) {}
}

function saveToLocal(name) {
    const saves = getSaves();
    const data = { nodes, connections, nextNodeId, nodeCounter };
    saves.push({
        name: name || `フローチャート ${new Date().toLocaleDateString('ja-JP')}`,
        data,
        savedAt: new Date().toISOString()
    });
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saves));
    showToast('保存しました 💾');
}

function getSaves() {
    try {
        return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch { return []; }
}

function loadFromSave(save) {
    nodes = save.data.nodes || [];
    connections = save.data.connections || [];
    nextNodeId = save.data.nextNodeId || nodes.length + 1;
    nodeCounter = save.data.nodeCounter || nodes.length;
    
    clearCanvas();
    nodes.forEach(node => renderNode(node));
    renderConnections();
    updateStatus();
    showToast('読み込みました 📂');
}

function clearCanvas() {
    document.querySelectorAll('.node').forEach(el => el.remove());
    connectionsSvg.innerHTML = '';
}

// Save/Load button handlers
document.getElementById('save-btn').addEventListener('click', () => {
    const name = prompt('保存名を入力:', `フローチャート ${new Date().toLocaleString('ja-JP')}`);
    if (name) saveToLocal(name);
});

document.getElementById('load-btn').addEventListener('click', () => {
    const modal = document.getElementById('load-modal');
    const list = document.getElementById('save-list');
    list.innerHTML = '';
    
    const saves = getSaves();
    if (saves.length === 0) {
        list.innerHTML = '<p style="color:var(--text-secondary)">保存データがありません</p>';
    } else {
        saves.forEach((save, index) => {
            const item = document.createElement('div');
            item.className = 'save-item';
            item.innerHTML = `
                <div class="save-item-info">
                    <div class="save-item-title">${escapeHtml(save.name)}</div>
                    <div class="save-item-meta">${new Date(save.savedAt).toLocaleString('ja-JP')} | ${save.data?.nodes?.length || 0} ノード</div>
                </div>
                <div class="save-item-actions">
                    <button data-index="${index}" class="load-save-btn" title="読み込み">📂</button>
                    <button data-index="${index}" class="delete-save-btn" title="削除">🗑</button>
                </div>
            `;
            list.appendChild(item);
        });
        
        list.querySelectorAll('.load-save-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(e.target.dataset.index);
                const saves = getSaves();
                if (saves[idx]) {
                    loadFromSave(saves[idx]);
                    document.getElementById('load-modal').classList.remove('active');
                }
            });
        });
        
        list.querySelectorAll('.delete-save-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const idx = parseInt(e.target.dataset.index);
                const saves = getSaves();
                saves.splice(idx, 1);
                localStorage.setItem(STORAGE_KEY, JSON.stringify(saves));
                document.getElementById('load-btn').click(); // Refresh
            });
        });
        
        // Also click on item to load
        list.querySelectorAll('.save-item').forEach((item, idx) => {
            item.addEventListener('click', () => {
                const saves = getSaves();
                if (saves[idx]) {
                    loadFromSave(saves[idx]);
                    document.getElementById('load-modal').classList.remove('active');
                }
            });
        });
    }
    
    modal.classList.add('active');
});

// File import
document.getElementById('json-file-input').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
        try {
            const data = JSON.parse(ev.target.result);
            if (data.nodes && data.connections !== undefined) {
                loadFromSave({ data });
                document.getElementById('load-modal').classList.remove('active');
            } else {
                alert('無効なファイル形式です');
            }
        } catch {
            alert('ファイルの読み込みに失敗しました');
        }
    };
    reader.readAsText(file);
    e.target.value = '';
});

// --- Export ---
document.getElementById('export-json-btn').addEventListener('click', () => {
    const data = { nodes, connections, nextNodeId, nodeCounter, exportedAt: new Date().toISOString() };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `taskflow-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('JSON出力しました 📄');
});

document.getElementById('export-png-btn').addEventListener('click', () => {
    const canvasEl = canvas.cloneNode(true);
    canvasEl.style.position = 'absolute';
    canvasEl.style.left = '0';
    canvasEl.style.top = '0';
    
    // Find bounds
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodes.forEach(n => {
        minX = Math.min(minX, n.x);
        minY = Math.min(minY, n.y);
        maxX = Math.max(maxX, n.x + 200);
        maxY = Math.max(maxY, n.y + 100);
    });
    
    minX = Math.max(0, minX - 40);
    minY = Math.max(0, minY - 40);
    maxX += 40;
    maxY += 40;
    
    const width = maxX - minX;
    const height = maxY - minY;
    
    // Create SVG for export
    const svgNs = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('viewBox', `${minX} ${minY} ${width} ${height}`);
    svg.style.background = '#ffffff';
    
    // Add nodes
    nodes.forEach(node => {
        const g = document.createElementNS(svgNs, 'g');
        const rect = document.createElementNS(svgNs, 'rect');
        rect.setAttribute('x', node.x);
        rect.setAttribute('y', node.y);
        rect.setAttribute('width', 200);
        rect.setAttribute('height', 70);
        rect.setAttribute('rx', 8);
        rect.setAttribute('fill', '#ffffff');
        rect.setAttribute('stroke', node.color);
        rect.setAttribute('stroke-width', '2');
        g.appendChild(rect);
        
        const text = document.createElementNS(svgNs, 'text');
        text.setAttribute('x', node.x + 15);
        text.setAttribute('y', node.y + 30);
        text.setAttribute('font-size', '13');
        text.setAttribute('font-weight', 'bold');
        text.setAttribute('fill', '#333');
        text.textContent = node.title;
        g.appendChild(text);
        
        if (node.description) {
            const desc = document.createElementNS(svgNs, 'text');
            desc.setAttribute('x', node.x + 15);
            desc.setAttribute('y', node.y + 50);
            desc.setAttribute('font-size', '11');
            desc.setAttribute('fill', '#666');
            desc.textContent = node.description.slice(0, 25);
            g.appendChild(desc);
        }
        
        svg.appendChild(g);
    });
    
    // Add connections
    connections.forEach(conn => {
        const srcNode = nodes.find(n => n.id === conn.source);
        const tgtNode = nodes.find(n => n.id === conn.target);
        if (!srcNode || !tgtNode) return;
        
        const x1 = srcNode.x + 100;
        const y1 = srcNode.y + 70;
        const x2 = tgtNode.x + 100;
        const y2 = tgtNode.y;
        
        const dy = Math.abs(y2 - y1);
        const cp = Math.max(50, dy * 0.5);
        
        const path = document.createElementNS(svgNs, 'path');
        path.setAttribute('d', `M ${x1} ${y1} C ${x1} ${y1 + cp}, ${x2} ${y2 - cp}, ${x2} ${y2}`);
        path.setAttribute('stroke', '#95a5a6');
        path.setAttribute('stroke-width', '2');
        path.setAttribute('fill', 'none');
        path.setAttribute('marker-end', 'url(#p-arrow)');
        svg.appendChild(path);
    });
    
    // Arrow marker
    const defs = document.createElementNS(svgNs, 'defs');
    const marker = document.createElementNS(svgNs, 'marker');
    marker.setAttribute('id', 'p-arrow');
    marker.setAttribute('markerWidth', '10');
    marker.setAttribute('markerHeight', '7');
    marker.setAttribute('refX', '10');
    marker.setAttribute('refY', '3.5');
    marker.setAttribute('orient', 'auto');
    const polygon = document.createElementNS(svgNs, 'polygon');
    polygon.setAttribute('points', '0 0, 10 3.5, 0 7');
    polygon.setAttribute('fill', '#95a5a6');
    marker.appendChild(polygon);
    defs.appendChild(marker);
    svg.insertBefore(defs, svg.firstChild);
    
    // Convert to canvas for PNG
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const img = new Image();
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    
    img.onload = () => {
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0);
        
        c.toBlob((blob) => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `taskflow-${new Date().toISOString().slice(0, 10)}.png`;
            a.click();
            URL.revokeObjectURL(a.href);
        });
        URL.revokeObjectURL(url);
        showToast('PNG出力しました 🖼');
    };
    img.src = url;
});

// --- Toolbar button handlers ---
document.getElementById('add-node-btn').addEventListener('click', () => {
    const node = createNode(200 + Math.random() * 300, 200 + Math.random() * 300);
    openNodeEditor(node);
});

document.getElementById('connect-mode-btn').addEventListener('click', () => {
    if (isConnecting) {
        cancelConnection();
    } else {
        if (!nodes.length) {
            showToast('ノードを作成してください');
            return;
        }
        // Start connection mode - click first node to start
        isConnecting = true;
        connectSourceId = null;
        document.querySelectorAll('.node').forEach(el => el.style.cursor = 'crosshair');
        document.getElementById('connect-mode-btn').classList.add('active');
        showToast('接続元のノードをクリックしてください');
    }
});

document.getElementById('delete-mode-btn').addEventListener('click', () => {
    isDeleteMode = !isDeleteMode;
    document.getElementById('delete-mode-btn').classList.toggle('active');
    document.querySelectorAll('.node').forEach(el => {
        el.style.cursor = isDeleteMode ? 'not-allowed' : 'grab';
    });
    if (isDeleteMode) {
        showToast('削除モード：ノードをクリックして削除');
    }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.target.closest('.modal') || e.target.closest('[contenteditable]')) return;
    
    if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedNodeId) {
            deleteNode(selectedNodeId);
            selectedNodeId = null;
        }
        if (selectedConnection) {
            removeConnection(selectedConnection.source, selectedConnection.target);
            selectedConnection = null;
        }
    }
    
    if (e.key === 'n' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        document.getElementById('add-node-btn').click();
    }
    
    if (e.key === 's' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        document.getElementById('save-btn').click();
    }
    
    if (e.key === 'o' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        document.getElementById('load-btn').click();
    }
    
    if (e.key === 'Escape') {
        if (isConnecting) cancelConnection();
        if (isDeleteMode) isDeleteMode = false;
        document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active'));
        document.getElementById('connect-mode-btn').classList.remove('active');
        document.getElementById('delete-mode-btn').classList.remove('active');
        document.querySelectorAll('.node').forEach(el => el.style.cursor = 'grab');
    }
});

// Click on canvas to deselect
canvas.addEventListener('click', (e) => {
    if (e.target === canvas || e.target === connectionsSvg) {
        selectNode(null);
        selectedConnection = null;
        document.querySelectorAll('.connection-line').forEach(l => l.classList.remove('selected'));
    }
});

// --- Theme toggle ---
document.getElementById('theme-toggle').addEventListener('click', () => {
    const html = document.documentElement;
    const current = html.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    localStorage.setItem('taskflow_theme', next);
});

// Load saved theme
const savedTheme = localStorage.getItem('taskflow_theme');
if (savedTheme) {
    document.documentElement.setAttribute('data-theme', savedTheme);
}

// --- Toast notifications ---
function showToast(message) {
    let toast = document.querySelector('.toast');
    if (!toast) {
        toast = document.createElement('div');
        toast.className = 'toast';
        toast.style.cssText = `
            position: fixed; bottom: 24px; right: 24px;
            background: var(--surface); color: var(--text);
            padding: 0.8rem 1.2rem; border-radius: 8px;
            box-shadow: 0 4px 16px rgba(0,0,0,0.15);
            font-size: 0.9rem; z-index: 2000;
            border: 1px solid var(--border);
            transition: opacity 0.3s, transform 0.3s;
            opacity: 0; transform: translateY(10px);
        `;
        document.body.appendChild(toast);
    }
    
    toast.textContent = message;
    toast.classList.add('visible');
    
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
        toast.classList.remove('visible');
    }, 2000);
}

function updateStatus() {
    if (statusBar) {
        statusBar.textContent = `ノード: ${nodes.length} | 接続: ${connections.length}`;
    }
}

// --- Auto-load ---
function loadAutoSave() {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEY + '_autosave'));
        if (data && data.nodes && data.nodes.length > 0) {
            nodes = data.nodes;
            connections = data.connections || [];
            nextNodeId = data.nextNodeId || nodes.length + 1;
            nodeCounter = data.nodeCounter || nodes.length;
            
            nodes.forEach(node => renderNode(node));
            renderConnections();
            updateStatus();
        }
    } catch (e) {}
}

// Initialize
loadAutoSave();

// Help button
document.getElementById('help-btn').addEventListener('click', () => {
    alert(`🚀 task-flow ヘルプ

📝 ノード追加: 「+ ノード追加」ボタン または Ctrl+N
✏️ 編集: ダブルクリック or ✏️ボタン
↗ 接続: 「接続」ボタン → 接続元 → 接続先
🗑 削除: 「削除」ボタン or 選択して Delete
💾 保存: Ctrl+S / メニューの保存
📂 開く: Ctrl+O
📤 出力: JSON / PNG でエクスポート
🌓 テーマ: 右上のアイコンで切替`);
});
