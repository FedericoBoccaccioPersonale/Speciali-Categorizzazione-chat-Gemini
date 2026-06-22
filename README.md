# Speciali\Categorizzazione chat Gemini ✨👨‍💻 🇮🇹
https://federicoboccaccio.wordpress.com/categorizzazione-chat-gemini/

# Download
[Ultima versione](https://github.com/FedericoBoccaccioPersonale/Speciali-Categorizzazione-chat-Gemini/releases/latest)

Per l' istallazione e utilizzo vedi sotto.

# Importante
⚠️ I file "Source code (.zip)" e "Source code (.tar.gz)" sono generati automaticamente da GitHub. Considerato che l' estensione è composta dai sorgenti stessi, scaricala pure così.

# Informazioni
Su GitHub c' è il repository principale, su GitLab è presente il suo clone per backup.
Puoi anche scaricare l' estensione da Itch.

# 🏷️ Gemini Sidebar & Tab Manager

Un' estensione Chrome progettata per organizzare, colorare e raggruppare le conversazioni nella barra laterale di Google Gemini Web, forzando al contempo la pulizia dei titoli delle schede del browser (tab) contro i continui reset del framework di Google.

Purtroppo, non tutto funziona.

## 🚀 Funzionalità

L' estensione agisce tramite **DOM Scraping** e **Iniezione CSS asincrona**, leggendo i metadati direttamente dai titoli delle chat e trasformando l' interfaccia visiva senza bisogno di un database esterno.

- **Estrazione metadati:** Rileva i tag manuali `[GRUPPO:NomeGruppo]` e `[COLORE:#CodiceHex,#CodiceHex]` inseriti nel titolo delle chat.
	- GRUPPO: Appare una combo sopra alla lista chat e puoi selezionare di visualizzare tutte le conversazioni oppure solo quelle di un determinato gruppo. Sottogruppi e gruppi multipli non sono supportati.
	- COLORE: Accetta due colori, testo e sfondo, sia in formato #RRGGBB che come nome di colore, allo stesso modo dei CSS, che di fatto è. 
- **Pannello di rinomina integrato:** Anziché lottare con API inesistenti, inietta un pannello UI personalizzato direttamente sotto il campo di rinomina nativo di Google. Permette di selezionare gruppo, colore sfondo e colore testo, compilando automaticamente i tag invisibili.
- **Tooltip custom material:** L' idea (che gemini non è stato in grado di implementare nè di comprendere, non che mi sorprenda) era di far apparire sempre il tooltip nativo delle conversazioni che di solito appare passando il mouse sulle conversazioni dal titolo troppo lungo. In questo modo i tag sarebbero sempre apparsi nel tooltip anche se vengono nascosti dalla visualizzazione. Questo è utile soprattutto per il gruppo. gemini non è stato in grado nè di aggiungere sempre di mostrare il tooltip originario, nè di sopprimerlo.
- **Supporto multilingua i18n:** Supporta dizionari esterni tramite file JSON. Se un utente ha il browser in una delle lingue supportate (al momento italiano), l' interfaccia (combo, pannelli) si adatta automaticamente, altrimenti sarà in inglese.
- **Identificare la chat attiva:** Evidenzia la chat attiva applicando uno stile _Comic Sans MS_ in grassetto e corsivo, allargando il bordo sinistro a **8px** e iniettando un gradiente di sfondo.
- **Filtro di gruppo:** Inserisce un menu a discesa (`<select>`) nativo in cima alla barra laterale per mostrare solo i thread di un determinato gruppo.
- **Tab hijacking (Flicker-Free):** Monitora costantemente l' URL attivo, intercetta i reset di Google e impone alla scheda del browser il nome pulito della conversazione, anteponendo l' emoji `🏷️` se la chat è categorizzata. Credo sia una pessima trovata, a partire dal nome che la fa sembrare un virus. Il problema è che google si ostina a rinominare costantemente il titolo scheda.
- **Protezione icone:** Esclude i tag `mat-icon` e `svg` dalle modifiche di colore e font, impedendo la rottura grafica della sidebar di Google.
- **Persistenza senza estensione:** Se accedi a Gemini da un browser privo di questa estensione, vedrai nuovamente i titoli "grezzi" comprensivi di parentesi quadre (es. `[GRUPPO:Lavoro][COLORE:#ff0000] Nome Chat`), poiché i dati risiedono sul cloud di Google in formato testuale.

## 🧠 La guerra con il framework "Wiz" (Come raggirare i limiti di Google)

Sviluppare su applicazioni Google moderne significa scontrarsi con il loro framework proprietario **Wiz**. Ecco come l' estensione ne neutralizza i blocchi arbitrari:

### 1. La distruzione del tag `<title>`

**Il problema:** Gemini è una Single Page Application. Quando si cambia chat, il framework non aggiorna semplicemente il testo del titolo, ma _distrugge e ricrea_ l'intero nodo HTML `<title>`. Questo rende inutili i classici sistemi di ascolto (`MutationObserver`), che si ritrovano collegati a elementi fantasma.

**La soluzione:** L' estensione esegue un controllo incrociato ad alta frequenza (ogni 100ms) basato interamente sull' URL corrente. Se rileva che l' URL corrisponde a una chat mappata, impone il titolo corretto sovrascrivendo l' azione di Google.

Io non gli ho detto di fare così. Gli ho detto che il titolo della scheda deve essere subito rinominato col titolo (dopo aver tolto i marcatori) della conversazione attuale. Questo è un **bug** nativo di google, che infatti assegna il nome solo dopo aver cambiato conversazione.

### 2. Il blocco dei caratteri

**Il problema:** Gemini adotta il font variabile _Google Sans Flex_. I comandi CSS standard come `font-weight: bold` o valori numerici pesanti (`900`) vengono ignorati dall'asse tipografico hardware del carattere.

**La soluzione:** Nel foglio di stile iniettato viene forzato lo sblocco dell' asse variabile tramite la proprietà:

```
font-variation-settings: normal !important;
```

Questo comando costringe il browser a disattivare le regole di Google e ad applicare il Comic Sans reale.

## 🚨 Limitazioni Assolute (cose arbitrariamente bloccate che NON si possono fare) ☢️

Questo è un breve resoconto di limitazioni arbitrarie e ingiustificabili di google, che non solo impedisce il raggruppamento delle discussioni, ma impedisce pure di provarci.

1. **Rinominazione via API:** **Impossibile.** Non esiste un' API pubblica per rinominare le chat di Gemini da js. gemini aveva inizialmente giurato che fosse possibile. Qualsiasi automazione basata sulla simulazione di clic e input da tastiera sui tre puntini nativi soffre di lag asincroni cronici. L' estensione è stata quindi alleggerita: la rinomina "forzata" è stata scartata, **ho invece iniettato gli strumenti di selezione (colori/gruppi) direttamente nel modale nativo di rinomina di Google**.
2. **Eliminazione totale del flicker al caricamento:** A causa del controllo continuo, è molto comune vedere il titolo della scheda che sfarfalla, venendo rinominato in continuazione.
3. **Pacchettizzare e distribuire l' estensione:** I browser rifiutano estensioni pacchettizzare non provenienti dagli store ufficiali.
    

## 📊 Matrice di controllo visivo

|**Elemento Visivo**|**Comportamento standard google**|**Modifica gestita dall' Estensione**|**Stato**|
|---|---|---|---|
|**Marcatori con parentesi quadre**|Visibili come testo grezzo|Nascosti via TreeWalker di testo|🟢 Funzionante|
|**Stile chat attiva**|Sfondo grigio minimale|Bordo 8px, Gradiente, Comic Sans Bold/Italic|🟡 Funzionante... di solito|
|**Titolo della Scheda (Tab)**|Impostato a "Gemini" all' avvio e rinominato schizzofrenicamente duirante l' elaborazione|Forzato con emoji e nome chat pulito dall' URL|⚠️ Speraci|
|**Rinominazione Automatica**|Nessuna opzione colore/gruppo|Rinomina iniettando un Pannello UI sotto l' input nativo|🟢 Funzionante |

## 🛠️ Installazione

1. Scarica o clona i file dell' estensione in una cartella sul tuo computer. Assicurati di avere:
	- `manifest.json`
	- `content.js`
	- `style.css`
	- La cartella delle lingue strutturata così: `_locales/*/messages.json`.
2. Apri Chrome e naviga su `chrome://extensions/`.
3. Abilita la **Modalità sviluppatore** in alto a destra.
4. Clicca su **Carica estensione non spacchettata** e seleziona la cartella contenente i file.
5. Apri Gemini, rinomina una chat tramite i 3 puntini, usa il pannello per i tag e ricarica con `Ctrl + F5`.

## 🤬🤬🤬 Poi gemini mi ha detto che esistono già altre estensioni che fanno questo

E lo fanno pure meglio!!!!

Ma usano database esterni e locali.

- Gemini Chat Folders
- Google Gemini Folders & Chat organizer - Fast Folders

Quindi non sono sincronizzate. **Ecco perché di questa estensione:** Salvando i metadati fisicamente dentro il nome stringa di Google, i gruppi e i colori persistono nel cloud in modo nativo su tutti i dispositivi.

## Problemi risolti
- gemini rifiuta di far rinominare una conversazione via js.\
Soluzione: mettere gli struimenti di rinomina direttamente nel modulo di rinominazione: colore sfondo, colore testo e gruppo.
- A volte la combo di filtraggio saltava in alto a destra. Ora dovrebbe essere risolta.

## Bug irrisolvibili lato google
- Fino a quando non cambi scheda, il titolo scheda resta "gemini" e non il titolo della conversazione
- Durante l' elaborazione il titolo della scheda nella tabbar sfarfalla perchè gemini lo rinomina e subito dopo l' estensione lo rinomina di nuovo.\
Soluzione: attendere che abbia finito l' elaborazione prima di rinominare di nuovo. Questo non è possibile, ogni 4 secondi continuerà a sfarfallare.
- L' estensione aggiunge uno sfondo grigio per evidenziare la conversazionie corrente, quando dovrebbe solo mostrare corsivo.
- Il grassetto sui testi delle combo non funziona.

## Cose che sarebbero da risolvere (che non so se è possibile risolvere)

- A volte la combo appare sotto alla prima conversazione elencata (visualizzata), per poi essere spostata correttamente. O forse è la conversazione che viene messa nel punto sbagliato
- Nella remota eventualità che il canvas funzioni, se seleziono del testo nel canvas appare la personalizzazione di rinomina.
- Il tooltip che mostra il nome completo su tutte le conversazioni, appare, ma rimane anche quello originale.
