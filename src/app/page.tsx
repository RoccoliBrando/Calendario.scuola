'use client'
import Script from 'next/script'

export default function Home() {
  return (
    <>
      <link rel="stylesheet" href="/circolari/style.css" />
      <header>
        <h1>📅 Calendario Circolari e Impegni<small>I.T.T.S. &quot;Belluzzi da Vinci&quot;</small></h1>
        <div className="userbox" id="userbox"></div>
      </header>
      <main>
        <section className="panel">
          <div className="toolbar">
            <button id="prev" aria-label="Mese precedente">◀</button>
            <h2 id="monthTitle"></h2>
            <button id="next" aria-label="Mese successivo">▶</button>
            <button id="today">Oggi</button>
            <span className="spacer"></span>
            <button id="exportBtn" title="Backup JSON">⬇ Esporta</button>
            <button id="importBtn" title="Ripristina JSON">⬆ Importa</button>
            <input type="file" id="importFile" accept="application/json" hidden />
            <button id="gmailBtn" title="Sincronizza Gmail">✉ Gmail</button>
            <button id="parseDocBtn" title="Carica un documento e crea l'evento automaticamente">📄 Crea da documento</button>
            <input type="file" id="parseDocFile" accept=".pdf,.doc,.docx,.odt,.rtf,.txt,.html,.htm" hidden />
            <button className="primary" id="newBtn">+ Nuova circolare / impegno</button>
          </div>
          <div className="filters">
            <input type="search" id="q" placeholder="🔍 Cerca titolo, numero, testo…" />
            <select id="fCat"><option value="all">Tutte le categorie</option></select>
            <select id="fAud"><option value="all">Tutti i destinatari</option><option value="docenti">Docenti</option><option value="studenti">Studenti</option><option value="tutti">Tutti</option></select>
            <label><input type="checkbox" id="fUnsigned" /> Solo da firmare da me</label>
          </div>
          <div className="grid" id="grid"></div>
          <div className="legend" id="legend"></div>
        </section>
        <aside className="panel side">
          <div className="stats">
            <div className="stat"><b id="stTot">0</b>Eventi nel mese</div>
            <div className="stat"><b id="stSign">0</b>Da firmare da me</div>
          </div>
          <h3 id="dayTitle"></h3>
          <div className="sub" id="daySub"></div>
          <div id="dayList"></div>
          <button className="primary" id="addDay" style={{ width: '100%', marginTop: '6px' }}>+ Aggiungi in questa data</button>
        </aside>
      </main>

      <dialog id="dlg">
        <form className="dlg" id="form" method="dialog">
          <h3 id="dlgTitle">Nuova circolare / impegno</h3>
          <label className="f">Titolo *<input type="text" id="fTitle" required maxLength={140} placeholder="Es. Convocazione Collegio Docenti" /></label>
          <div className="row">
            <label className="f">N. circolare<input type="text" id="fNum" maxLength={20} placeholder="Es. 87" /></label>
            <label className="f">Categoria *<select id="fCategory" required></select></label>
          </div>
          <div className="row">
            <label className="f">Data inizio *<input type="date" id="fStart" required /></label>
            <label className="f">Data fine (opzionale)<input type="date" id="fEnd" /></label>
          </div>
          <div className="row">
            <label className="f">Destinatari *<select id="fAudience" required><option value="docenti">Docenti</option><option value="studenti">Studenti</option><option value="tutti">Tutti</option></select></label>
            <label className="f">Link al PDF (Argo, ecc.)<input type="url" id="fLink" placeholder="https://…" /></label>
          </div>
          <label className="f">Descrizione<textarea id="fDesc" rows={4} maxLength={1500} placeholder="Dettagli, orari, aule, ordine del giorno…"></textarea></label>
          <label className="f inline"><input type="checkbox" id="fSign" /> Richiede firma per presa visione</label>
          <label className="f">Allegati (PDF, immagini, documenti — max 25 MB)<input type="file" id="fFiles" multiple accept=".pdf,.png,.jpg,.jpeg,.gif,.webp,.doc,.docx,.xls,.xlsx,.odt,.rtf,.txt,.html,.htm,.csv,.zip" /></label>
          <div id="fAttachList" className="attach-list"></div>
          <div className="dlg-actions">
            <button type="button" id="cancelBtn">Annulla</button>
            <button type="submit" className="primary" id="saveBtn">Salva</button>
          </div>
        </form>
      </dialog>

      <dialog id="authDlg">
        <form className="dlg" id="authForm" method="dialog">
          <h3 id="authTitle">Accedi</h3>
          <label className="f" id="nameWrap" hidden>Nome e cognome<input type="text" id="authName" maxLength={120} placeholder="Mario Rossi" /></label>
          <label className="f">Email<input type="email" id="authEmail" required placeholder="mario.rossi@itts-belluzzi.it" /></label>
          <label className="f">Password<input type="password" id="authPass" required minLength={6} placeholder="Almeno 6 caratteri" /></label>
          <p className="err" id="authError"></p>
          <div className="dlg-actions"><button type="button" id="authCancel">Annulla</button><button type="submit" className="primary" id="authSubmit">Accedi</button></div>
          <button type="button" id="authToggle" className="linkbtn">Non hai account? Registrati</button>
          <p className="login-hint">Account demo: <code>demo@itts-belluzzi.it</code> / <code>demo1234</code></p>
        </form>
      </dialog>

      <dialog id="readerDlg">
        <form className="dlg" method="dialog">
          <h3 id="readerTitle">📖 Lettura allegato</h3>
          <div id="readerBody" className="reader-body"></div>
          <div className="dlg-actions"><button type="button" className="primary" id="readerClose">Chiudi</button></div>
        </form>
      </dialog>

      <dialog id="gmailDlg">
        <form className="dlg" id="gmailForm" method="dialog">
          <h3>✉ Sincronizzazione Gmail</h3>
          <p className="login-hint">Configura Gmail per importare le circolari via email. Usa una <b>App Password</b>: <code>myaccount.google.com → Sicurezza → Password per le app</code>.</p>
          <label className="f">Email Gmail<input type="email" id="gEmail" required placeholder="posta@itts-belluzzi.it" /></label>
          <label className="f">App Password Gmail<input type="password" id="gPass" required minLength={8} placeholder="16 caratteri" /></label>
          <div className="row">
            <label className="f">Cartella<input type="text" id="gFolder" defaultValue="INBOX" /></label>
            <label className="f">Giorni da sincronizzare<input type="number" id="gDays" defaultValue={30} min={1} max={365} /></label>
          </div>
          <div className="row">
            <label className="f">Filtro mittente (opz.)<input type="text" id="gFrom" placeholder="es. protocollo@itts.it" /></label>
            <label className="f">Filtro oggetto<input type="text" id="gSubject" defaultValue="circolare" /></label>
          </div>
          <p className="err" id="gmailError"></p>
          <div className="dlg-actions"><button type="button" id="gmailCancel">Annulla</button><button type="button" id="gmailSave">Salva</button><button type="button" className="primary" id="gmailSync">↻ Sincronizza</button></div>
          <div id="gmailStatus" className="login-hint"></div>
        </form>
      </dialog>

      <div id="toast"></div>
      <Script src="/circolari/script.js" strategy="afterInteractive" />
      <Script id="sw-register" strategy="afterInteractive">{`if('serviceWorker' in navigator){window.addEventListener('load',()=>navigator.serviceWorker.register('/circolari/sw.js').catch(()=>{}));}`}</Script>
    </>
  )
}
