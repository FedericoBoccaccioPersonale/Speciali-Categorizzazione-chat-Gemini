(function()
{
	// ==========================================================================
	// 1. MOTORE MULTILINGUA ESTERNO (chrome.i18n)
	// ==========================================================================
	// Cerca la traduzione nei file _locales/xx/messages.json.
	// Se l'API di Chrome non è disponibile o la chiave manca, usa il testo 'fallback' in italiano.
	const t = (key, fallback) =>
	{
		if (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getMessage)
		{
			const translated = chrome.i18n.getMessage(key);
			if (translated) return translated;
		}
		return fallback;
	};

	// ==========================================================================
	// 2. INIZIALIZZAZIONE MEMORIA GLOBALE
	// ==========================================================================
	if (!window.__GEMINI_CHAT_MAP__) window.__GEMINI_CHAT_MAP__ = new Map(); // Cache chat processate {url -> dati}
	if (!window.__GEMINI_GROUP_SET__) window.__GEMINI_GROUP_SET__ = new Set(); // Elenco univoco di tutti i gruppi trovati
	window.__GEMINI_ACTIVE_GROUP__ = window.__GEMINI_ACTIVE_GROUP__ || 'Tutti'; // Filtro attualmente selezionato
	window.__GEMINI_LAST_CONTEXT_CHAT__ = window.__GEMINI_LAST_CONTEXT_CHAT__ || null; // ID della chat su cui si è cliccato "Opzioni"

	// ==========================================================================
	// 3. INIEZIONE STRUTTURA TOOLTIP AGGIUNTIVO (non essendo possibile modificare quello esistente)
	// ==========================================================================
	// Crea il div fisico per il tooltip se non esiste. Lo stile è in style.css.
	let customTooltip = document.getElementById('gm-custom-tooltip');
	if (!customTooltip)
	{
		customTooltip = document.createElement('div');
		customTooltip.id = 'gm-custom-tooltip';
		document.body.appendChild(customTooltip);
	}
	
	// Disconnette eventuali observer precedenti per evitare loop infiniti durante i ricaricamenti caldi
	if (window.__GEMINI_OBSERVER__) window.__GEMINI_OBSERVER__.disconnect();

		// ==========================================================================
	// 3b. INDIVIDUAZIONE DELLA RIGA COMPLETA DI UNA CHAT
	// ==========================================================================
	// Risale dal link della chat fino al contenitore piu' esterno che contiene soltanto quella chat.
	// Comprende quindi anche i pulsanti fratelli del link (pin, opzioni), che altrimenti restano visibili.
	function trovaRiga(link)
	{
		const selettoreLink = 'a[href*="/app/"], a[href*="/chat/"]';
		const selettoreContenitore = 'ul, ol, nav, [role="list"], [role="navigation"], [role="listbox"], body';
		const filtro = document.getElementById('gemini-group-filter');
		let riga = link;
		for (let livello = 0; livello < 6; livello++)
		{
			const padre = riga.parentElement;
			if (!padre) break;
			if (padre.matches(selettoreContenitore)) break;
			if (padre.querySelectorAll(selettoreLink).length > 1) break;
			if (filtro && padre.contains(filtro)) break;
			riga = padre;
			if (riga.tagName === 'LI') break;
		}
		return riga;
	}

	// ==========================================================================
	// 4. CREAZIONE E POSIZIONAMENTO DELLA TENDINA DI FILTRAGGIO
	// ==========================================================================
	function insertDropdown()
	{
		let el = document.getElementById('gemini-group-filter');
		
		// Se la tendina non esiste nel DOM, la creiamo e applichiamo stile e ascoltatori
		if (!el)
		{
			el = document.createElement('select');
			el.id = 'gemini-group-filter';
			// Credo che anche questo CSS possa venire esportato in una classe
			el.style.cssText = 'width: 85%; margin: 10px auto 16px auto; display: block; background: rgba(128, 128, 128, 0.15); color: inherit; border: 1px solid rgba(128, 128, 128, 0.3); border-radius: 8px; padding: 10px; font-family: inherit; font-size: 14px; cursor: pointer; outline: none; appearance: menulist;';
			
			// Quando l' utente cambia gruppo, salviamo la scelta e riapplichiamo le regole visive
			el.addEventListener('change', (e) =>
			{
				window.__GEMINI_ACTIVE_GROUP__ = e.target.value;
				applyRules();
			});
		}

		// CERCA LA POSIZIONE CORRETTA: Blocca il "teletrasporto" in alto a destra.
		// Scansiona i link ignorando l' header superiore e verificando che si trovino nella metà sinistra dello schermo.
		let firstLink = null;
		const allLinks = document.querySelectorAll('a[href*="/app/"], a[href*="/chat/"]');
		for (let link of allLinks)
		{
			const rect = link.getBoundingClientRect();
			if (!link.closest('header') && !link.closest('[role="banner"]') && rect.width > 0 && rect.left < (window.innerWidth / 2))
			{
				firstLink = link;
				break;
			}
		}

		// Inserimento con auto-correzione: se Google sgancia il nostro menu durante il rendering, lo rimettiamo al suo posto
		if (firstLink)
		{
			const listContainer = firstLink.closest('ul') || firstLink.closest('[role="list"]') || firstLink.parentElement;
			if (listContainer && listContainer.parentNode)
			{
				if (el.parentNode !== listContainer.parentNode || el.nextSibling !== listContainer)listContainer.parentNode.insertBefore(el, listContainer);
			}
		}
		return el;
	}

	// ==========================================================================
	// 5. MOTORE PRINCIPALE: PARSING CHAT, CSS DINAMICO E INIEZIONE MODALI
	// ==========================================================================
	function applyRules()
	{
		if (window.__GEMINI_OBSERVER__) window.__GEMINI_OBSERVER__.disconnect();

		const links = document.querySelectorAll('a[href*="/app/"], a[href*="/chat/"]');
		const el = insertDropdown();

		// Ripristina tutte le righe nascoste al ciclo precedente: il filtro le rinasconde se necessario
		document.querySelectorAll('[data-gm-nascosta]').forEach(riga => riga.removeAttribute('data-gm-nascosta'));
		
		// Estrapola l' ID della chat attualmente aperta dall'URL
		const currentUrlClean = window.location.href.split('?')[0].split('#')[0];
		const currentChatId = currentUrlClean.split('/').pop();

		// -- FASE A: PARSING DELLE SINGOLE CHAT NELLA BARRA LATERALE --
		links.forEach(link =>
		{
			const url = link.href || '';
			const cleanKey = url.split('?')[0].split('#')[0];
			if (!cleanKey) return;

			// TRACKING DEL CLIC SUI 3 PUNTINI: Fondamentale per sapere quale chat l' utente vuole rinominare
			const rowContainer = trovaRiga(link);
			if (rowContainer && !rowContainer.dataset.gmTracked)
			{
				rowContainer.dataset.gmTracked = "true";
				rowContainer.addEventListener('click', (e) =>
				{
					// Se clicca sul pulsante delle opzioni, registriamo l' ID della chat in memoria
					if (e.target.closest('button'))window.__GEMINI_LAST_CONTEXT_CHAT__ = cleanKey;
				}, true);
			}

			// Pulizia preventiva da stringhe di sistema Google
			let currentTxtVal = link.innerText || link.textContent || "";
			currentTxtVal = currentTxtVal.replace(/Opzioni|Options|Rinomina|Rename/gi, '').trim();

			let cached = window.__GEMINI_CHAT_MAP__.get(cleanKey);
			
			// Regex per trovare i nostri marcatori nel testo
			const gM = currentTxtVal.match(/\[GRUPPO:[\s\xA0]*([^\]]+)\]/i);
			const cM = currentTxtVal.match(/\[COLORE:[\s\xA0]*([^,\]]+),?[\s\xA0]*([^\]]+)?\]/i);

			// Se troviamo i marcatori o se non abbiamo questa chat in cache, aggiorniamo i dati
			if (gM || cM)
			{
				if (!cached) cached = { group: 'Senza gruppo', cT: null, cB: 'transparent', cTxt: '' };
				if (gM) cached.group = gM[1].trim();
				if (cM)
				{
					cached.cT = cM[1].trim();
					cached.cB = cM[2] ? cM[2].trim() : 'transparent';
				}
				// Otteniamo il nome pulito rimuovendo i marcatori
				let cleanTextVal = currentTxtVal;
				if (gM) cleanTextVal = cleanTextVal.replace(/\[GRUPPO:[\s\xA0]*[^\]]+\]/i, '').trim();
				if (cM) cleanTextVal = cleanTextVal.replace(/\[COLORE:[\s\xA0]*[^\]]+\]/i, '').trim();
				cached.cTxt = cleanTextVal;
				
				window.__GEMINI_CHAT_MAP__.set(cleanKey, cached);
			}

			// Fallback se la chat non ha marcatori
			if (!cached)
			{
				cached = { group: 'Senza gruppo', cT: null, cB: 'transparent', cTxt: currentTxtVal.trim() };
				window.__GEMINI_CHAT_MAP__.set(cleanKey, cached);
			}

			// Popola il Set globale dei gruppi per il menu a tendina
			if (cached.group && cached.group !== 'Senza gruppo')window.__GEMINI_GROUP_SET__.add(cached.group);

			// -- FASE B: GESTIONE DEI TOOLTIP --
			// Distrugge i tooltip nativi per evitare sovrapposizioni fastidiose
			// Solo che NON funziona!!!
			const killNativeTooltips = (element) =>
			{
				element.removeAttribute('title');
				element.removeAttribute('data-title');
				element.removeAttribute('data-tooltip');
				element.removeAttribute('aria-label');
			};
			killNativeTooltips(link);
			link.querySelectorAll('*').forEach(killNativeTooltips);

			// Collega gli eventi mouse per il tooltip personalizzato
			if (!link.dataset.gmTooltipBound)
			{
				link.dataset.gmTooltipBound = "true";
				
				link.addEventListener('mouseenter', (e) =>
				{
					// Uccide di nuovo i nativi in caso Google li abbia rigenerati
					// solo non fosse che i tooltip nativi sono più resistenti dei borg
					killNativeTooltips(link);
					link.querySelectorAll('*').forEach(killNativeTooltips);

					let tt = document.getElementById('gm-custom-tooltip');
					let currentCached = window.__GEMINI_CHAT_MAP__.get(cleanKey);
					
					if(currentCached && tt)
					{
						let lines = [];
						
						// Costruisce il testo multiriga (Gruppo, Colore, Nome)
						if (currentCached.group && currentCached.group !== 'Senza gruppo')lines.push(`[GRUPPO: ${currentCached.group}]`);
						if (currentCached.cT)
						{
							let cbStr = (currentCached.cB && currentCached.cB !== 'transparent') ? `, ${currentCached.cB}` : '';
							lines.push(`[COLORE: ${currentCached.cT}${cbStr}]`);
						}
						lines.push(currentCached.cTxt); // Il nome completo ed esteso va nell'ultima riga
						
						tt.textContent = lines.join('\n');
						tt.style.display = 'block';
						
						// Posizionamento basato sul cursore
						tt.style.left = (e.clientX + 15) + 'px';
						tt.style.top = (e.clientY + 15) + 'px';
					}
				});

				link.addEventListener('mousemove', (e) =>
				{
					let tt = document.getElementById('gm-custom-tooltip');
					if(tt && tt.style.display === 'block')
					{
						let x = e.clientX + 15;
						let y = e.clientY + 15;
						
						// Controlli di confine schermo per evitare che il tooltip esca dai margini
						if (x + tt.offsetWidth > window.innerWidth) x = e.clientX - tt.offsetWidth - 10;
						if (y + tt.offsetHeight > window.innerHeight) y = e.clientY - tt.offsetHeight - 10;
						
						tt.style.left = x + 'px';
						tt.style.top = y + 'px';
					}
				});

				// Nasconde il tooltip quando si esce dalla riga
				link.addEventListener('mouseleave', () =>
				{
					let tt = document.getElementById('gm-custom-tooltip');
					if (tt) tt.style.display = 'none';
				});
			}

			// -- FASE C: TREEWALKER (CANCELLAZIONE VISIVA DEI TAG) --
			// Naviga fisicamente nei nodi di testo HTML e cancella i tag per rendere l' interfaccia pulita
			const walk = document.createTreeWalker(link, NodeFilter.SHOW_TEXT, null, false);
			let n;
			while (n = walk.nextNode())
			{
				let val = n.nodeValue;
				if (val)
				{
					let mod = false;
					if (/\[GRUPPO:[\s\xA0]*[^\]]+\]/i.test(val))
					{
						val = val.replace(/\[GRUPPO:[\s\xA0]*[^\]]+\]/i, '');
						mod = true;
					}
					if (/\[COLORE:[\s\xA0]*[^\]]+\]/i.test(val))
					{
						val = val.replace(/\[COLORE:[\s\xA0]*[^\]]+\]/i, '');
						mod = true;
					}
					if (mod) n.nodeValue = val;
				}
			}

			// -- FASE D0: FILTRO PER GRUPPO --
			// Nasconde l' intera riga (link + pin + pulsante opzioni), non il solo link
			if (window.__GEMINI_ACTIVE_GROUP__ !== 'Tutti' && window.__GEMINI_ACTIVE_GROUP__ !== cached.group)
				trovaRiga(link).setAttribute('data-gm-nascosta', 'true');

			// -- FASE D: LO SPAZZINO E SETTING VARIABILI CSS --
			// Assegna le variabili di colore in modo che il CSS globale possa agire.
			// Pulisce le chat normali in modo da non rompere l' evidenziazione nativa grigia di Google.
			if (cached.cT)
			{
				link.setAttribute('data-gm-colored', 'true');
				link.style.setProperty('--gm-color', cached.cT);
				link.style.setProperty('--gm-bg', cached.cB);
			}
			else
			{
				link.removeAttribute('data-gm-colored');
				link.removeAttribute('data-gm-active');
				link.style.removeProperty('--gm-color');
				link.style.removeProperty('--gm-bg');
			}
		});

		// ==========================================================================
		// 6. INTERCETTAZIONE E INIEZIONE MODALI DI RINOMINA
		// ==========================================================================
		// Cerca i campi input all' nterno delle finestre di dialogo di Google
		const renameInputs = document.querySelectorAll('input:not([type="hidden"]):not([data-gm-custom="true"])');
		
		renameInputs.forEach(input =>
		{
			if (input.type && input.type !== 'text' && input.type !== 'search') return;
			
			const modal = input.closest('dialog, [role="dialog"], [class*="dialog"], [class*="modal"], [class*="menu"], form, mat-dialog-container, .gmat-mdc-dialog-container');
			if (!modal) return;
			
			if (input.dataset.gmUiInjected) return;
			input.dataset.gmUiInjected = "true";

			// Diamo a Google 50ms per compilare l'input con il testo originario prima di leggerlo
			setTimeout(() =>
			{
				let currentVal = input.value || "";
				let currentGroup = "Senza gruppo";
				let currentTxtCol = "#a8c7fa"; 
				let currentBgCol = "#000000";
				let hasTxtCol = false;
				let hasBgCol = false;

				// Tenta di recuperare i dati dal testo dell' input
				let gM = currentVal.match(/\[GRUPPO:[\s\xA0]*([^\]]+)\]/i);
				let cM = currentVal.match(/\[COLORE:[\s\xA0]*([^,\]]+),?[\s\xA0]*([^\]]+)?\]/i);

				if (gM || cM)
				{
					if (gM) currentGroup = gM[1].trim();
					if (cM)
					{
						if (cM[1] && cM[1] !== 'null' && cM[1] !== 'inherit') { currentTxtCol = cM[1].trim(); hasTxtCol = true; }
						if (cM[2] && cM[2] !== 'transparent') { currentBgCol = cM[2].trim(); hasBgCol = true; }
					}
				}
				else
				{
					// Pesca i dati storici dalla cache basati sul clic originario
					let exactCache = window.__GEMINI_LAST_CONTEXT_CHAT__ ? window.__GEMINI_CHAT_MAP__.get(window.__GEMINI_LAST_CONTEXT_CHAT__) : null;
					
					if (!exactCache)
					{
						const cleanInput = currentVal.trim();
						if (cleanInput)
							for (let [key, cached] of window.__GEMINI_CHAT_MAP__.entries())
								if (cached.cTxt === cleanInput)
								{
									exactCache = cached;
									break;
								}
					}

					// Se abbiamo trovato i dati, li iniettiamo
					if (exactCache)
					{
						if (exactCache.group && exactCache.group !== 'Senza gruppo') currentGroup = exactCache.group;
						if (exactCache.cT) { currentTxtCol = exactCache.cT; hasTxtCol = true; }
						if (exactCache.cB && exactCache.cB !== 'transparent') { currentBgCol = exactCache.cB; hasBgCol = true; }
					}
				}

				// CREAZIONE DEL PANNELLO UI INIETTATO
				const uiWrap = document.createElement('div');
				uiWrap.dataset.gmCustom = "true";
				uiWrap.style.cssText = "display: flex; flex-direction: column; gap: 6px; margin-top: 16px; padding: 12px; background: rgba(128,128,128,0.15); border-radius: 8px; font-size: 13px; font-family: inherit; width: 100%; box-sizing: border-box; z-index: 99999;";

				// SCUDO ANTI-HIJACKING: Blocca la propagazione degli eventi verso l' alto per evitare che Google chiuda la tendina o rubi il focus ai bottoni.
				const stopHijack = (e) => e.stopPropagation();
				uiWrap.addEventListener('mousedown', stopHijack);
				uiWrap.addEventListener('mouseup', stopHijack);
				uiWrap.addEventListener('click', stopHijack);
				uiWrap.addEventListener('keydown', stopHijack);

				// COSTRUZIONE ELEMENTI GRAFICI (TENDINA, COLOR PICKER)
				const groupWrap = document.createElement('div');
				groupWrap.style.cssText = "display: flex; gap: 8px; align-items: center;";
				groupWrap.innerHTML = `<span style="font-size:16px;">📁</span>`;
				
				const groupSelect = document.createElement('select');
				groupSelect.dataset.gmCustom = "true";
				groupSelect.style.cssText = "flex-grow: 1; background: #2a2a2a; color: #fff; border: 1px solid #555; border-radius: 4px; padding: 6px; outline: none; font-family: inherit; cursor: pointer;";
				
				const noGroupOpt = document.createElement('option');
				noGroupOpt.value = "Senza gruppo";
				noGroupOpt.textContent = t('renameNone', 'Senza gruppo');
				groupSelect.appendChild(noGroupOpt);

				Array.from(window.__GEMINI_GROUP_SET__).sort().forEach(g =>
				{
					const opt = document.createElement('option');
					opt.value = g;
					opt.textContent = g;
					groupSelect.appendChild(opt);
				});
				
				const newGroupOpt = document.createElement('option');
				newGroupOpt.value = "__NEW__";
				newGroupOpt.textContent = t('renameNew', '+ Nuovo gruppo...');
				groupSelect.appendChild(newGroupOpt);

				if (currentGroup !== "Senza gruppo") groupSelect.value = currentGroup;

				const newGroupInput = document.createElement('input');
				newGroupInput.dataset.gmCustom = "true";
				newGroupInput.type = "text";
				newGroupInput.placeholder = t('renamePlaceholder', 'Nome nuovo gruppo');
				newGroupInput.style.cssText = "display: none; flex-grow: 1; background: #2a2a2a; color: #fff; border: 1px solid #555; border-radius: 4px; padding: 6px; outline: none; font-family: inherit;";
				
				groupWrap.appendChild(groupSelect);
				groupWrap.appendChild(newGroupInput);

				const colorWrap = document.createElement('div');
				colorWrap.style.cssText = "display: flex; gap: 16px; align-items: center; justify-content: flex-start; margin-top: 6px;";
				
				const txtLabel = document.createElement('label');
				txtLabel.style.cssText = "display: flex; align-items: center; gap: 6px; cursor: pointer;";
				const txtCheck = document.createElement('input');
				txtCheck.dataset.gmCustom = "true";
				txtCheck.type = "checkbox";
				txtCheck.checked = hasTxtCol;
				const txtColor = document.createElement('input');
				txtColor.dataset.gmCustom = "true";
				txtColor.type = "color";
				txtColor.value = currentTxtCol;
				txtColor.style.cssText = "width: 28px; height: 28px; padding: 0; border: none; background: transparent; cursor: pointer;";
				txtLabel.appendChild(txtCheck);
				txtLabel.appendChild(document.createTextNode(t('colorText', 'Testo')));
				txtLabel.appendChild(txtColor);

				const bgLabel = document.createElement('label');
				bgLabel.style.cssText = "display: flex; align-items: center; gap: 6px; cursor: pointer;";
				const bgCheck = document.createElement('input');
				bgCheck.dataset.gmCustom = "true";
				bgCheck.type = "checkbox";
				bgCheck.checked = hasBgCol;
				const bgColor = document.createElement('input');
				bgColor.dataset.gmCustom = "true";
				bgColor.type = "color";
				bgColor.value = currentBgCol;
				bgColor.style.cssText = "width: 28px; height: 28px; padding: 0; border: none; background: transparent; cursor: pointer;";
				bgLabel.appendChild(bgCheck);
				bgLabel.appendChild(document.createTextNode(t('colorBg', 'Sfondo')));
				bgLabel.appendChild(bgColor);

				colorWrap.appendChild(txtLabel);
				colorWrap.appendChild(bgLabel);

				uiWrap.appendChild(groupWrap);
				uiWrap.appendChild(colorWrap);

				// INSERIMENTO NEL DOM COME FRATELLO: 
				// Lo metto *dopo* l' involucro di Google per evitare sovrapposizioni e rotture CSS
				let containerToAppend = input.closest('.title-input-row') || input.closest('gem-text-field') || input.closest('.mdc-text-field') || input.closest('label');
				if (!containerToAppend) containerToAppend = input.parentElement;

				if (containerToAppend && containerToAppend.parentNode)containerToAppend.insertAdjacentElement('afterend', uiWrap);
				else  modal.appendChild(uiWrap);

				// FUNZIONE DI SCRITTURA AUTOMATICA: Aggiungo nel testo di rinomina i tag correttamente formattati
				function updateNativeInput()
				{
					let raw = input.value || "";
					let baseName = raw.replace(/\[GRUPPO:[\s\xA0]*[^\]]+\]/gi, '').replace(/\[COLORE:[\s\xA0]*[^\]]+\]/gi, '').trim();

					let newGroup = groupSelect.value;
					if (newGroup === "__NEW__")newGroup = newGroupInput.value.trim();

					let cT = txtCheck.checked ? txtColor.value : null;
					let cB = bgCheck.checked ? bgColor.value : 'transparent';

					let prefix = "";
					if (cT || cB !== 'transparent')
					{
						let partT = cT || 'inherit';
						prefix += `[COLORE:${partT},${cB}] `;
					}
					if (newGroup && newGroup !== "Senza gruppo")prefix += `[GRUPPO:${newGroup}] `;

					const finalVal = prefix + baseName;
					
					// Bypass di React/Angular: I framework moderni sovrascrivono i setter standard. 
					// Questo frammento sblocca il setter nativo dell' input.
					const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
					if (nativeInputValueSetter)nativeInputValueSetter.call(input, finalVal);
					else input.value = finalVal;
					
					// Scatena eventi fittizi per attivare il pulsante "Salva" di Google
					input.dispatchEvent(new Event('input', { bubbles: true }));
					input.dispatchEvent(new Event('change', { bubbles: true }));
				}

				// Listener sulle modifiche del pannello
				groupSelect.addEventListener('change', (e) =>
				{
					if (e.target.value === "__NEW__")
					{
						newGroupInput.style.display = "block";
						groupSelect.style.display = "none";
						newGroupInput.focus();
					}
					else
					{
						updateNativeInput();
					}
				});

				newGroupInput.addEventListener('input', updateNativeInput);
				
				txtCheck.addEventListener('change', updateNativeInput);
				txtColor.addEventListener('input', () =>
				{ 
					txtCheck.checked = true; 
					updateNativeInput(); 
				});
				
				bgCheck.addEventListener('change', updateNativeInput);
				bgColor.addEventListener('input', () =>
				{ 
					bgCheck.checked = true; 
					updateNativeInput(); 
				});
				
				if (hasTxtCol || hasBgCol || currentGroup !== "Senza gruppo")updateNativeInput();
			}, 50);
		});

		// ==========================================================================
		// 7. GENERATORE DEL FOGLIO DI STILE DINAMICO
		// ==========================================================================
		// Compila un blocco CSS stringa contenente il CSS vitale per nascondere gruppi
		// e colorare in modo specifico ogni singola riga identificata.
		let dynamicCSS = '';
			
		window.__GEMINI_CHAT_MAP__.forEach((cachedVal, cachedKey) =>
		{
			const chatId = cachedKey.split('/').pop();
			if (!chatId || chatId.length < 5) return;
			const selector = `a[href*="/${chatId}"]`;

			// OMETTE (HIDE) I GRUPPI NON SELEZIONATI DAL DOM
			if (window.__GEMINI_ACTIVE_GROUP__ !== 'Tutti' && window.__GEMINI_ACTIVE_GROUP__ !== cachedVal.group)
			{
				//dynamicCSS += `\n li:has(${selector}), ${selector} { display: none !important; }`;
				return;
			}

			if (cachedVal.cT)
			{
				const isActive = (chatId === currentChatId);
				if (isActive)
				{
					// Io sospetto che anche questo potrebbero essere spostati come classi
					dynamicCSS += `
						${selector}
						{
							background-color: rgba(128,128,128,0.2) !important;
							border-left: 8px solid ${cachedVal.cT} !important;
						}
						${selector} *:not(mat-icon):not(svg):not([class*="icon"]):not([class*="symbol"]):not([fontIcon])
						{
							color: ${cachedVal.cT} !important;
							font-family: "Comic Sans MS", "Comic Sans", cursive !important;
							font-weight: 900 !important;
							font-style: italic !important;
							font-variation-settings: normal !important;
							letter-spacing: 0.5px !important;
						}
						${selector} div, ${selector} span, ${selector} p
						{
							background-color: transparent !important;
							background: transparent !important;
						}
					`;
				}
				else
				{
					dynamicCSS += `
						${selector}
						{
							background-color: ${cachedVal.cB} !important;
							border-left: 4px solid ${cachedVal.cT} !important;
						}
						${selector} *:not(mat-icon):not(svg):not([class*="icon"]):not([class*="symbol"]):not([fontIcon])
						{
							color: ${cachedVal.cT} !important;
						}
						${selector} div, ${selector} span, ${selector} p
						{
							background-color: transparent !important;
							background: transparent !important;
						}
					`;
				}
			}
		});

		// Inietta il CSS dinamico compilato
		let styleEl = document.getElementById('gemini-dynamic-styles');
		if (!styleEl)
		{
			styleEl = document.createElement('style');
			styleEl.id = 'gemini-dynamic-styles';
			document.head.appendChild(styleEl);
		}
		if (styleEl.textContent !== dynamicCSS)styleEl.textContent = dynamicCSS;

		// AGGIORNAMENTO VOCI TENDINA DEI GRUPPI
		const sortedArray = Array.from(window.__GEMINI_GROUP_SET__).sort();
		const groupsSignature = sortedArray.join('|');

		if (el && el.dataset.groupsSignature !== groupsSignature)
		{
			el.dataset.groupsSignature = groupsSignature;
			el.length = 0; // Pulisce le options precedenti

			// L'uso di fontWeight è inserito, ma storicamente snobbato per le <select>
			const oT = document.createElement('option');
			oT.value = 'Tutti';
			oT.textContent = t('filterAll', '♦ 🗂️ Tutti i gruppi ♦');
			oT.style.fontWeight = 'bold'; // I browser lo rifiutano
			oT.style.color = '#5078b8';
			el.appendChild(oT);

			const oS = document.createElement('option');
			oS.value = 'Senza gruppo';
			oS.textContent = t('filterNone', '♦ ⛓️‍💥 Senza gruppo ♦');
			oS.style.fontWeight = 'bold'; // I browser lo rifiutano
			oS.style.color = '#973b33';
			el.appendChild(oS);

			sortedArray.forEach(g =>
			{
				const o = document.createElement('option');
				o.value = g;
				o.textContent = g;
				el.appendChild(o);
			});

			el.value = window.__GEMINI_ACTIVE_GROUP__;
		}

		// Riaggancia l' osservatore al termine del ciclo di calcolo
		if (window.__GEMINI_OBSERVER__) window.__GEMINI_OBSERVER__.observe(document.body, { childList: true, subtree: true });
	}

	// ==========================================================================
	// 8. SORVEGLIANTE DELL' URL (ANTI "AMNESIA DA CLIC")
	// ==========================================================================
	// Google cambia pagina dinamicamente senza ricaricare il DOM.
	// Questo demone sorveglia silenziosamente 2 volte al secondo se l' URL cambia, per ricalcolare chi è attivo.
	let lastCheckedUrl = window.location.href;
	setInterval(() =>
	{
		if (window.location.href !== lastCheckedUrl)
		{
			lastCheckedUrl = window.location.href;
			applyRules();
		}
	}, 500);

	// ==========================================================================
	// 9. GESTORE DEL TITOLO DELLA SCHEDA (TAB DEBOUNCER)
	// ==========================================================================
	// Intercetta l' ossessione del framework Wiz di resettare il titolo a "Gemini".
	// Include un cooldown (debounce) di 4 secondi per minimizzare lo sfarfallio visivo.
	let lastGoogleTitle = document.title;
	let lastChangeTime = Date.now();
	const COOLDOWN_MS = 4000;

	setInterval(() =>
	{
		const currentTitle = document.title || "";
		const now = Date.now();

		// Se l'abbiamo modificato noi, aggiorno la cache e mi fermo
		if (currentTitle.startsWith('🏷️'))
		{
			lastGoogleTitle = currentTitle;
			lastChangeTime = now;
			return;
		}

		// Se è cambiato di nuovo, resetto il cooldown
		if (currentTitle !== lastGoogleTitle)
		{
			lastGoogleTitle = currentTitle;
			lastChangeTime = now;
			return;
		}

		// Se è rimasto stabile per 4 secondi, sovrascrivo con il nome pulito
		if (now - lastChangeTime >= COOLDOWN_MS)
		{
			const currentUrlClean = window.location.href.split('?')[0].split('#')[0];
			const cached = window.__GEMINI_CHAT_MAP__.get(currentUrlClean);
			
			let newTitle = "";

			if (cached && cached.cTxt && (cached.cT || (cached.group && cached.group !== 'Senza gruppo')))newTitle = '🏷️ ' + cached.cTxt + ' - Gemini';
			else if (/\[(GRUPPO|COLORE):/i.test(currentTitle))newTitle = '🏷️ ' + currentTitle.replace(/\[[^\]]+\]/g, '').trim();
			

			if (newTitle && newTitle !== currentTitle)
			{
				document.title = newTitle;
				lastGoogleTitle = newTitle;
				lastChangeTime = now;
			}
		}
	}, 100);

	// ==========================================================================
	// START UP DELL'ESTENSIONE
	// ==========================================================================
	window.__GEMINI_OBSERVER__ = new MutationObserver(() => applyRules());
	applyRules();
})();