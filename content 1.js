// Questa è una vecchia versione, non esente da problemi, e non controllata. Il problema principale è che google non tollera la rinomina delle conversazioni da api

(function() {
    if (!window.__GEMINI_CHAT_MAP__) window.__GEMINI_CHAT_MAP__ = new Map();
    if (!window.__GEMINI_GROUP_SET__) window.__GEMINI_GROUP_SET__ = new Set();
    window.__GEMINI_ACTIVE_GROUP__ = window.__GEMINI_ACTIVE_GROUP__ || 'Tutti';
    window.__GEMINI_LAST_CONTEXT_CHAT__ = window.__GEMINI_LAST_CONTEXT_CHAT__ || null;
    window.__GEMINI_LAST_ROW__ = window.__GEMINI_LAST_ROW__ || null;

    // 1. INIEZIONE CSS FORZATO E PERMANENTE
    if (!document.getElementById('gemini-custom-styles')) {
        const style = document.createElement('style');
        style.id = 'gemini-custom-styles';
        style.textContent = `
            a[data-gm-colored="true"] {
                background-color: var(--gm-bg) !important;
                border-left: 4px solid var(--gm-color) !important;
            }
            a[data-gm-colored="true"] *:not(mat-icon):not(svg):not([class*="icon"]):not([class*="symbol"]):not([fontIcon]) {
                color: var(--gm-color) !important;
            }
            a[data-gm-colored="true"] div, a[data-gm-colored="true"] span, a[data-gm-colored="true"] p {
                background-color: transparent !important;
                background: transparent !important;
            }
            a[data-gm-colored="true"][data-gm-active="true"] {
                border-left: 8px solid var(--gm-color) !important;
                background-image: linear-gradient(90deg, rgba(128,128,128,0.2) 0%, transparent 100%) !important;
            }
            a[data-gm-colored="true"][data-gm-active="true"] *:not(mat-icon):not(svg):not([class*="icon"]):not([class*="symbol"]):not([fontIcon]) {
                font-family: "Comic Sans MS", "Comic Sans", "Marker Felt", cursive !important;
                font-weight: bold !important;
                font-style: italic !important;
                font-variation-settings: normal !important;
            }
        `;
        document.head.appendChild(style);
    }
    
    if (window.__GEMINI_OBSERVER__) {
        window.__GEMINI_OBSERVER__.disconnect();
    }

    function buildFormattedTitle(group, cT, cB, cTxt) {
        let prefix = "";
        if (cT || (cB && cB !== 'transparent')) {
            const textPart = cT || 'inherit';
            const bgPart = cB && cB !== 'transparent' ? ',' + cB : '';
            prefix += `[COLORE:${textPart}${bgPart}]`;
        }
        if (group && group !== 'Senza gruppo') {
            prefix += `[GRUPPO:${group}]`;
        }
        return `${prefix}${cTxt.trim()}`;
    }

    function showGeminiModal(title, type, options, callback) {
        const oldModal = document.getElementById('gemini-custom-modal');
        if (oldModal) oldModal.remove();

        const modal = document.createElement('div');
        modal.id = 'gemini-custom-modal';
        modal.style.cssText = 'position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); z-index:100001; background:#1e1e1e; color:#e3e3e3; border:1px solid #444; padding:20px; border-radius:12px; box-shadow:0 4px 20px rgba(0,0,0,0.5); font-family:inherit; min-width:320px; box-sizing:border-box;';

        const h3 = document.createElement('h3');
        h3.textContent = title;
        h3.style.cssText = 'margin:0 0 15px 0; font-size:15px; font-weight:500; color:#fff;';
        modal.appendChild(h3);

        let inputEl;
        let textInput;

        if (type === 'text') {
            inputEl = document.createElement('input');
            inputEl.type = 'text';
            inputEl.style.cssText = 'width:100%; padding:10px; border-radius:6px; background:#2a2a2a; color:#fff; border:1px solid #555; margin-bottom:15px; box-sizing:border-box; outline:none; font-family:inherit;';
            if (options && options.defaultValue) inputEl.value = options.defaultValue;
            modal.appendChild(inputEl);
        } else if (type === 'select') {
            inputEl = document.createElement('select');
            inputEl.style.cssText = 'width:100%; padding:10px; border-radius:6px; background:#2a2a2a; color:#fff; border:1px solid #555; margin-bottom:10px; box-sizing:border-box; outline:none; font-family:inherit; cursor:pointer;';
            
            options.groups.forEach(g => {
                const opt = document.createElement('option');
                opt.value = g;
                opt.textContent = g;
                inputEl.appendChild(opt);
            });

            const optNew = document.createElement('option');
            optNew.value = '__NEW__';
            optNew.textContent = '+ Crea nuovo gruppo...';
            inputEl.appendChild(optNew);
            modal.appendChild(inputEl);

            textInput = document.createElement('input');
            textInput.type = 'text';
            textInput.placeholder = 'Inserisci nome nuovo gruppo';
            textInput.style.cssText = 'width:100%; padding:10px; border-radius:6px; background:#2a2a2a; color:#fff; border:1px solid #555; margin-bottom:15px; box-sizing:border-box; display:none; outline:none; font-family:inherit; cursor:pointer;';
            modal.appendChild(textInput);

            inputEl.addEventListener('change', () => {
                if (inputEl.value === '__NEW__') textInput.style.display = 'block';
                else textInput.style.display = 'none';
            });
        }

        const btnContainer = document.createElement('div');
        btnContainer.style.cssText = 'display:flex; justify-content:flex-end; gap:10px;';

        const btnCancel = document.createElement('button');
        btnCancel.textContent = 'Annulla';
        btnCancel.style.cssText = 'padding:8px 12px; border-radius:6px; background:transparent; color:#aaa; border:none; cursor:pointer; font-family:inherit; font-size:13px;';

        const btnOk = document.createElement('button');
        btnOk.textContent = 'OK';
        btnOk.style.cssText = 'padding:8px 16px; border-radius:6px; background:#a8c7fa; color:#041e49; border:none; cursor:pointer; font-weight:500; font-family:inherit; font-size:13px;';
        
        const overlay = document.createElement('div');
        overlay.id = 'gemini-custom-modal-overlay';
        overlay.style.cssText = 'position:fixed; top:0; left:0; width:100%; height:100%; background:rgba(0,0,0,0.5); z-index:100000;';

        const removeAll = () => { modal.remove(); overlay.remove(); };
        
        btnCancel.addEventListener('click', removeAll);
        overlay.addEventListener('click', removeAll);
        
        btnOk.addEventListener('click', () => {
            let finalValue = '';
            if (type === 'text') {
                finalValue = inputEl.value.trim();
            } else if (type === 'select') {
                if (inputEl.value === '__NEW__') finalValue = textInput.value.trim();
                else finalValue = inputEl.value;
            }
            callback(finalValue);
            removeAll();
        });

        btnContainer.appendChild(btnCancel);
        btnContainer.appendChild(btnOk);
        modal.appendChild(btnContainer);

        document.body.appendChild(overlay);
        document.body.appendChild(modal);
    }

    function executeFullRenamePipeline(row, newTitle) {
        row.style.setProperty('opacity', '0.001', 'important');

        const menuBtn = row.querySelector('button[aria-haspopup="true"]') || 
                        Array.from(row.querySelectorAll('button')).find(b => b.querySelector('svg'));

        if (!menuBtn) {
            row.style.removeProperty('opacity');
            return;
        }
        menuBtn.click();

        let menuAttempts = 0;
        const menuInterval = setInterval(() => {
            menuAttempts++;
            const openMenus = document.querySelectorAll('div[role="menu"], [class*="menu-panel"]');
            const menu = Array.from(openMenus).find(m => m.getBoundingClientRect().width > 0) || openMenus[0];
            
            if (menu) {
                const nativeBtn = Array.from(menu.querySelectorAll('button, [role="menuitem"]')).find(btn => {
                    const t = btn.textContent.toLowerCase();
                    return t.includes('rinomina') || t.includes('rename');
                });

                if (nativeBtn) {
                    clearInterval(menuInterval);
                    nativeBtn.click();

                    let inputAttempts = 0;
                    const inputInterval = setInterval(() => {
                        inputAttempts++;
                        const inputEl = row.querySelector('input');
                        
                        if (inputEl) {
                            clearInterval(inputInterval);
                            
                            if (inputEl._valueTracker) {
                                inputEl._valueTracker.setValue('');
                            }
                            
                            inputEl.focus();
                            inputEl.select();
                            
                            const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
                            setter.call(inputEl, newTitle);
                            
                            inputEl.dispatchEvent(new Event('input', { bubbles: true }));
                            inputEl.dispatchEvent(new Event('change', { bubbles: true }));

                            setTimeout(() => {
                                const containerForm = inputEl.closest('form') || inputEl.parentElement;
                                if (containerForm) {
                                    const localButtons = Array.from(containerForm.querySelectorAll('button'));
                                    const confirmBtn = localButtons.find(b => {
                                        const label = (b.getAttribute('aria-label') || b.title || b.textContent || '').toLowerCase();
                                        return label.includes('salva') || label.includes('conferma') || label.includes('save') || label.includes('done') || label.includes('check') || b.querySelector('svg');
                                    }) || localButtons[0];

                                    if (confirmBtn) {
                                        confirmBtn.click();
                                    }
                                    containerForm.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
                                }
                                
                                setTimeout(() => { row.style.removeProperty('opacity'); }, 100);
                            }, 50); 
                        } else if (inputAttempts > 40) {
                            clearInterval(inputInterval);
                            row.style.removeProperty('opacity');
                        }
                    }, 30);
                }
            } else if (menuAttempts > 40) {
                clearInterval(menuInterval);
                row.style.removeProperty('opacity');
            }
        }, 30);
    }

    function startRenameFlow(type, menuElement) {
        if (!menuElement) return;

        const row = window.__GEMINI_LAST_ROW__;
        const cleanKey = window.__GEMINI_LAST_CONTEXT_CHAT__;
        if (!row || !cleanKey) return;

        const cached = window.__GEMINI_CHAT_MAP__.get(cleanKey) || { group: 'Senza gruppo', cT: null, cB: 'transparent', cTxt: row.innerText || row.textContent || '' };

        document.body.click();

        if (type === 'bg') {
            showGeminiModal('Imposta colore sfondo', 'text', { defaultValue: cached.cB !== 'transparent' ? cached.cB : '' }, (newVal) => {
                const bg = newVal || 'transparent';
                const newTitle = buildFormattedTitle(cached.group, cached.cT, bg, cached.cTxt);
                executeFullRenamePipeline(row, newTitle);
            });
        } else if (type === 'text') {
            showGeminiModal('Imposta colore testo', 'text', { defaultValue: cached.cT || '' }, (newVal) => {
                const txtColor = newVal || null;
                const newTitle = buildFormattedTitle(cached.group, txtColor, cached.cB, cached.cTxt);
                executeFullRenamePipeline(row, newTitle);
            });
        } else if (type === 'group') {
            const currentGroups = Array.from(window.__GEMINI_GROUP_SET__);
            showGeminiModal('Imposta gruppo', 'select', { groups: ['Senza gruppo', ...currentGroups] }, (newVal) => {
                const grp = newVal || 'Senza gruppo';
                const newTitle = buildFormattedTitle(grp, cached.cT, cached.cB, cached.cTxt);
                executeFullRenamePipeline(row, newTitle);
            });
        }
    }

    function insertDropdown() {
        let el = document.getElementById('gemini-group-filter');
        if (el) return el;

        el = document.createElement('select');
        el.id = 'gemini-group-filter';
        el.style.cssText = 'width: 85%; margin: 10px auto 16px auto; display: block; background: rgba(128, 128, 128, 0.15); color: inherit; border: 1px solid rgba(128, 128, 128, 0.3); border-radius: 8px; padding: 10px; font-family: inherit; font-size: 14px; cursor: pointer; outline: none; appearance: menulist;';
        
        el.addEventListener('change', (e) => {
            window.__GEMINI_ACTIVE_GROUP__ = e.target.value;
            applyRules();
        });

        const firstLink = document.querySelector('a[href*="/app/"], a[href*="/chat/"]');
        if (firstLink) {
            const listContainer = firstLink.closest('ul') || firstLink.closest('[role="list"]') || firstLink.parentElement;
            if (listContainer && listContainer.parentNode) {
                listContainer.parentNode.insertBefore(el, listContainer);
                return el;
            }
        }
        return el;
    }

    function applyRules() {
        if (window.__GEMINI_OBSERVER__) window.__GEMINI_OBSERVER__.disconnect();

        const links = document.querySelectorAll('a[href*="/app/"], a[href*="/chat/"]');
        const el = insertDropdown();
        const currentUrlClean = window.location.href.split('?')[0].split('#')[0];
        const currentChatId = currentUrlClean.split('/').pop();

        links.forEach(link => {
            const url = link.href || '';
            const cleanKey = url.split('?')[0].split('#')[0];
            if (!cleanKey) return;

            const rowContainer = link.closest('li') || link.parentElement;
            if (rowContainer && !rowContainer.dataset.gmTracked) {
                rowContainer.dataset.gmTracked = "true";
                rowContainer.addEventListener('click', (e) => {
                    if (e.target.closest('button')) {
                        window.__GEMINI_LAST_CONTEXT_CHAT__ = cleanKey;
                        window.__GEMINI_LAST_ROW__ = rowContainer;
                    }
                });
            }

            let currentTxtVal = link.innerText || link.textContent || "";
            currentTxtVal = currentTxtVal.replace(/Opzioni|Options|Rinomina|Rename/gi, '').trim();

            let cached = window.__GEMINI_CHAT_MAP__.get(cleanKey);
            const gM = currentTxtVal.match(/\[GRUPPO:[\s\xA0]*([^\]]+)\]/i);
            const cM = currentTxtVal.match(/\[COLORE:[\s\xA0]*([^,\]]+),?[\s\xA0]*([^\]]+)?\]/i);

            if (gM || cM) {
                if (!cached) cached = { group: 'Senza gruppo', cT: null, cB: 'transparent', cTxt: '' };
                if (gM) cached.group = gM[1].trim();
                if (cM) {
                    cached.cT = cM[1].trim();
                    cached.cB = cM[2] ? cM[2].trim() : 'transparent';
                }
                let cleanTextVal = currentTxtVal;
                if (gM) cleanTextVal = cleanTextVal.replace(/\[GRUPPO:[\s\xA0]*[^\]]+\]/i, '').trim();
                if (cM) cleanTextVal = cleanTextVal.replace(/\[COLORE:[\s\xA0]*[^\]]+\]/i, '').trim();
                cached.cTxt = cleanTextVal;
                
                window.__GEMINI_CHAT_MAP__.set(cleanKey, cached);
            }

            if (!cached) {
                cached = { group: 'Senza gruppo', cT: null, cB: 'transparent', cTxt: currentTxtVal.trim() };
                window.__GEMINI_CHAT_MAP__.set(cleanKey, cached);
            }

            if (cached.group && cached.group !== 'Senza gruppo') {
                window.__GEMINI_GROUP_SET__.add(cached.group);
            }

            const walk = document.createTreeWalker(link, NodeFilter.SHOW_TEXT, null, false);
            let n;
            while (n = walk.nextNode()) {
                let val = n.nodeValue;
                if (val) {
                    let mod = false;
                    if (/\[GRUPPO:[\s\xA0]*[^\]]+\]/i.test(val)) {
                        val = val.replace(/\[GRUPPO:[\s\xA0]*[^\]]+\]/i, '');
                        mod = true;
                    }
                    if (/\[COLORE:[\s\xA0]*[^\]]+\]/i.test(val)) {
                        val = val.replace(/\[COLORE:[\s\xA0]*[^\]]+\]/i, '');
                        mod = true;
                    }
                    if (mod) n.nodeValue = val;
                }
            }

            let dynamicCSS = '';
            
            window.__GEMINI_CHAT_MAP__.forEach((cachedVal, cachedKey) => {
                const chatId = cachedKey.split('/').pop();
                if (!chatId || chatId.length < 5) return;
                const selector = `a[href*="/${chatId}"]`;

                if (window.__GEMINI_ACTIVE_GROUP__ !== 'Tutti' && window.__GEMINI_ACTIVE_GROUP__ !== cachedVal.group) {
                    dynamicCSS += `\n li:has(${selector}), ${selector} { display: none !important; }`;
                    return;
                }

                if (cachedVal.cT) {
                    const isActive = (chatId === currentChatId);
                    if (isActive) {
                        dynamicCSS += `
                            ${selector} {
                                background-color: rgba(128,128,128,0.2) !important;
                                border-left: 8px solid ${cachedVal.cT} !important;
                            }
                            ${selector} *:not(mat-icon):not(svg):not([class*="icon"]):not([class*="symbol"]):not([fontIcon]) {
                                color: ${cachedVal.cT} !important;
                                font-family: "Comic Sans MS", "Comic Sans", cursive !important;
                                font-weight: 900 !important;
                                font-style: italic !important;
                                font-variation-settings: normal !important;
                                letter-spacing: 0.5px !important;
                            }
                            ${selector} div, ${selector} span, ${selector} p {
                                background-color: transparent !important;
                                background: transparent !important;
                            }
                        `;
                    } else {
                        dynamicCSS += `
                            ${selector} {
                                background-color: ${cachedVal.cB} !important;
                                border-left: 4px solid ${cachedVal.cT} !important;
                            }
                            ${selector} *:not(mat-icon):not(svg):not([class*="icon"]):not([class*="symbol"]):not([fontIcon]) {
                                color: ${cachedVal.cT} !important;
                            }
                            ${selector} div, ${selector} span, ${selector} p {
                                background-color: transparent !important;
                                background: transparent !important;
                            }
                        `;
                    }
                }
            });

            let styleEl = document.getElementById('gemini-dynamic-styles');
            if (!styleEl) {
                styleEl = document.createElement('style');
                styleEl.id = 'gemini-dynamic-styles';
                document.head.appendChild(styleEl);
            }
            if (styleEl.textContent !== dynamicCSS) {
                styleEl.textContent = dynamicCSS;
            }
        });

        const openMenus = document.querySelectorAll('div[role="menu"], [class*="menu-panel"]');
        openMenus.forEach(menu => {
            if (menu.classList.contains('gm-menu-patched')) return;

            const buttons = Array.from(menu.querySelectorAll('button, [role="menuitem"]'));
            const hasRename = buttons.some(b => {
                const t = b.textContent.toLowerCase();
                return t.includes('rinomina') || t.includes('rename');
            });

            if (hasRename) {
                menu.classList.add('gm-menu-patched');
                const btnStyle = 'width:100%; text-align:left; padding:10px 16px; background:transparent; color:inherit; border:none; font-family:inherit; font-size:14px; cursor:pointer; display:flex; align-items:center; gap:8px; transition:background 0.2s;';

                const btnBg = document.createElement('button');
                btnBg.type = 'button';
                btnBg.textContent = '🎨 Imposta colore sfondo';
                btnBg.style.cssText = btnStyle;
                btnBg.addEventListener('mouseover', () => btnBg.style.background = 'rgba(128,128,128,0.1)');
                btnBg.addEventListener('mouseout', () => btnBg.style.background = 'transparent');
                btnBg.addEventListener('click', () => startRenameFlow('bg', menu));

                const btnText = document.createElement('button');
                btnText.type = 'button';
                btnText.textContent = '✏️ Imposta colore testo';
                btnText.style.cssText = btnStyle;
                btnText.addEventListener('mouseover', () => btnText.style.background = 'rgba(128,128,128,0.1)');
                btnText.addEventListener('mouseout', () => btnText.style.background = 'transparent');
                btnText.addEventListener('click', () => startRenameFlow('text', menu));

                const btnGroup = document.createElement('button');
                btnGroup.type = 'button';
                btnGroup.textContent = '📁 Imposta gruppo';
                btnGroup.style.cssText = btnStyle;
                btnGroup.addEventListener('mouseover', () => btnGroup.style.background = 'rgba(128,128,128,0.1)');
                btnGroup.addEventListener('mouseout', () => btnGroup.style.background = 'transparent');
                btnGroup.addEventListener('click', () => startRenameFlow('group', menu));

                menu.appendChild(btnBg);
                menu.appendChild(btnText);
                menu.appendChild(btnGroup);
            }
        });

        const sortedArray = Array.from(window.__GEMINI_GROUP_SET__).sort();
        const groupsSignature = sortedArray.join('|');

        if (el && el.dataset.groupsSignature !== groupsSignature) {
            el.dataset.groupsSignature = groupsSignature;
            el.length = 0;

            const oT = document.createElement('option');
            oT.value = 'Tutti';
            oT.textContent = 'Tutti i gruppi';
            el.appendChild(oT);

            const oS = document.createElement('option');
            oS.value = 'Senza gruppo';
            oS.textContent = 'Senza gruppo';
            el.appendChild(oS);

            sortedArray.forEach(g => {
                const o = document.createElement('option');
                o.value = g;
                o.textContent = g;
                el.appendChild(o);
            });

            el.value = window.__GEMINI_ACTIVE_GROUP__;
        }

        if (window.__GEMINI_OBSERVER__) window.__GEMINI_OBSERVER__.observe(document.body, { childList: true, subtree: true });
    }

    // --- NUOVA LOGICA IGIENIZZAZIONE DEL TITOLO DELLA SCHEDA ---
    function sanitizeTabTitle() {
        let t = document.title || "";
        
        // Se c'è già l'emoji, abbiamo già elaborato questo titolo. 
        // Interrompiamo per non innescare un loop infinito nel MutationObserver.
        if (t.startsWith('🏷️')) return;

        const hasTag = /\[(GRUPPO|COLORE):[\s\xA0]*[^\]]+\]/i.test(t);

        if (hasTag) {
            // 1. Sgancia il sensore (observer) per non auto-intercettarsi
            if (window.__GEMINI_TITLE_OBSERVER__) {
                window.__GEMINI_TITLE_OBSERVER__.disconnect();
            }

            // 2. Pulisce via brutalmente tutti i marcatori e gli spazi adiacenti
            let clean = t.replace(/\[(GRUPPO|COLORE):[\s\xA0]*[^\]]+\]/gi, '').trim();
            
            // 3. Applica l'emoji
            document.title = '🏷️ ' + clean;

            // 4. Riattacca il sensore per il prossimo vero cambio pagina fatto da Gemini
            const titleNode = document.querySelector('title');
            if (titleNode && window.__GEMINI_TITLE_OBSERVER__) {
                window.__GEMINI_TITLE_OBSERVER__.observe(titleNode, { childList: true, characterData: true, subtree: true });
            }
        }
    }

    // Inizializza l'osservatore esclusivo per il tag <title>
    const titleNode = document.querySelector('title');
    if (titleNode) {
        if (window.__GEMINI_TITLE_OBSERVER__) window.__GEMINI_TITLE_OBSERVER__.disconnect();
        
        window.__GEMINI_TITLE_OBSERVER__ = new MutationObserver(() => {
            sanitizeTabTitle();
        });
        
        window.__GEMINI_TITLE_OBSERVER__.observe(titleNode, { childList: true, characterData: true, subtree: true });
    }
    
    // Esecuzione istantanea al primo caricamento
    sanitizeTabTitle();

    window.__GEMINI_OBSERVER__ = new MutationObserver(() => applyRules());
    applyRules();
})();