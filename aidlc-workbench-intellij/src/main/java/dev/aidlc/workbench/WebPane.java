package dev.aidlc.workbench;

import com.intellij.openapi.Disposable;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.util.Disposer;
import com.intellij.ui.jcef.JBCefApp;
import com.intellij.ui.jcef.JBCefBrowser;
import com.intellij.ui.jcef.JBCefJSQuery;

import com.intellij.openapi.diagnostic.Logger;
import org.cef.CefSettings;
import org.cef.browser.CefBrowser;
import org.cef.browser.CefFrame;
import org.cef.handler.CefDisplayHandlerAdapter;
import org.cef.handler.CefLoadHandler;
import org.cef.handler.CefLoadHandlerAdapter;

import javax.swing.*;
import java.awt.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

/** Uma tela da v2 (sidebar ou painel) num navegador JCEF, ligada ao processo Node. */
public final class WebPane implements Disposable {
  final String kind;
  final Project project;
  private final JPanel root = new JPanel(new BorderLayout());
  private JBCefBrowser browser;
  private JBCefJSQuery query;
  private static final Logger LOG = Logger.getInstance(WebPane.class);
  private static final AtomicInteger SEQ = new AtomicInteger();
  private final int id = SEQ.incrementAndGet();
  private final List<String> queue = new ArrayList<>(); // mensagens que chegam antes de a página terminar de carregar
  private boolean loaded;
  private boolean firstMessage = true;

  public WebPane(String kind, Project project, Disposable parent) {
    this.kind = kind;
    this.project = project;
    Disposer.register(parent, this);
    root.setBackground(new Color(0x020617));
    if (!JBCefApp.isSupported()) {
      showError("Este IntelliJ não tem o navegador embutido (JCEF). Use um IntelliJ com o runtime JetBrains (JBR) padrão.");
      return;
    }
    browser = new JBCefBrowser();
    query = JBCefJSQuery.create((com.intellij.ui.jcef.JBCefBrowserBase) browser); // precisa existir antes de carregar a página
    query.addHandler((json) -> {
      if (firstMessage) { firstMessage = false; LOG.info("AI-DLC: tela " + kind + " #" + id + " conectada (primeira mensagem)"); }
      NodeHost.get().fromWeb(this, json);
      return null;
    });
    browser.getJBCefClient().addLoadHandler(new CefLoadHandlerAdapter() {
      @Override public void onLoadEnd(CefBrowser b, CefFrame f, int status) {
        if (f != null && !f.isMain()) return;
        LOG.info("AI-DLC: tela " + kind + " #" + id + " carregada (" + status + ")");
        SwingUtilities.invokeLater(() -> flush());
      }
      @Override public void onLoadError(CefBrowser b, CefFrame f, CefLoadHandler.ErrorCode code, String text, String url) {
        if (f != null && !f.isMain()) return;
        LOG.warn("AI-DLC: tela " + kind + " #" + id + " não carregou: " + code + " " + text + " " + url);
      }
    }, browser.getCefBrowser());
    browser.getJBCefClient().addDisplayHandler(new CefDisplayHandlerAdapter() {
      @Override public boolean onConsoleMessage(CefBrowser b, CefSettings.LogSeverity level, String message, String source, int line) {
        String m = "AI-DLC: [tela " + kind + "] " + message + " (" + (source == null ? "" : source.replaceAll("^.*/", "")) + ":" + line + ")";
        if (level == CefSettings.LogSeverity.LOGSEVERITY_ERROR || level == CefSettings.LogSeverity.LOGSEVERITY_FATAL) LOG.warn(m); else LOG.info(m);
        return false;
      }
    }, browser.getCefBrowser());
    Disposer.register(this, browser);
    Disposer.register(this, query);
    root.add(browser.getComponent(), BorderLayout.CENTER);
    NodeHost.get().ensureStarted(project);
    NodeHost.get().register(this);
  }

  public JComponent getComponent() { return root; }

  /**
   * A página chega do Node com o lugar da ponte marcado; aqui entra o acquireVsCodeApi que fala com o Java.
   * Ela é gravada num arquivo e aberta por file://: tudo (CSS, fontes, scripts) já vem embutido.
   */
  void load(String html) {
    if (browser == null) return;
    String bridge = "(function(){window.addEventListener('error',function(e){console.error('erro: '+e.message+' @'+(e.filename||'').split('/').pop()+':'+e.lineno);});"
      + "var q=function(s){try{" + query.inject("s") + "}catch(e){console.error('ponte com o IntelliJ indisponível: '+e.message);}};var k='aidlc-" + kind + "';var st=null;"
      + "try{st=JSON.parse(sessionStorage.getItem(k));}catch(e){}"
      + "window.acquireVsCodeApi=function(){return{postMessage:function(m){q(JSON.stringify(m));},getState:function(){return st;},"
      + "setState:function(s){st=s;try{sessionStorage.setItem(k,JSON.stringify(s));}catch(e){}}};};})();";
    try {
      Path dir = NodeHost.get().baseDir.resolve("web");
      Files.createDirectories(dir);
      Path file = dir.resolve(kind + "-" + id + ".html");
      Files.writeString(file, html.replace("/*AIDLC_BRIDGE*/", bridge), StandardCharsets.UTF_8);
      synchronized (queue) { loaded = false; queue.clear(); }
      browser.loadURL(file.toUri().toString());
    } catch (Exception e) {
      LOG.warn("AI-DLC: falha ao gravar a tela " + kind, e);
      showError("Não foi possível abrir a tela do AI-DLC: " + e.getMessage());
    }
  }

  void post(String json) {
    if (browser == null) return;
    String safe = json.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
    synchronized (queue) { if (!loaded) { queue.add(safe); return; } }
    run(safe);
  }

  private void flush() {
    List<String> pending;
    synchronized (queue) { loaded = true; pending = new ArrayList<>(queue); queue.clear(); }
    for (String m : pending) run(m);
  }

  private void run(String safe) {
    browser.getCefBrowser().executeJavaScript("window.postMessage(" + safe + ", '*');", "aidlc://host", 0);
  }

  void showError(String message) {
    SwingUtilities.invokeLater(() -> {
      root.removeAll();
      JTextArea t = new JTextArea(message);
      t.setEditable(false);
      t.setLineWrap(true);
      t.setWrapStyleWord(true);
      t.setBorder(BorderFactory.createEmptyBorder(12, 12, 12, 12));
      root.add(t, BorderLayout.CENTER);
      root.revalidate();
      root.repaint();
    });
  }

  @Override
  public void dispose() { NodeHost.get().unregister(this); }
}
