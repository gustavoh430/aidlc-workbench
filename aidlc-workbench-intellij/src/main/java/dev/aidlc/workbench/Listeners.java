package dev.aidlc.workbench;

import com.intellij.openapi.actionSystem.ActionManager;
import com.intellij.openapi.actionSystem.AnAction;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.actionSystem.AnActionResult;
import com.intellij.openapi.actionSystem.CommonDataKeys;
import com.intellij.openapi.actionSystem.ex.AnActionListener;
import com.intellij.openapi.editor.Document;
import com.intellij.openapi.editor.EditorFactory;
import com.intellij.openapi.editor.event.DocumentEvent;
import com.intellij.openapi.editor.event.DocumentListener;
import com.intellij.openapi.fileEditor.FileDocumentManager;
import com.intellij.openapi.fileEditor.FileDocumentManagerListener;
import com.intellij.openapi.fileEditor.FileEditorManager;
import com.intellij.openapi.fileEditor.FileEditorManagerEvent;
import com.intellij.openapi.fileEditor.FileEditorManagerListener;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.vfs.VirtualFile;
import com.intellij.util.Alarm;

import java.util.HashSet;
import java.util.Set;

/**
 * Eventos do editor para a v2: edição (pega a trava), salvamento (publica só no salvar manual) e arquivo ativo.
 * Só arquivos dentro da pasta da extensão (o clone gerenciado) contam.
 */
final class Listeners {
  private Listeners() { }
  static volatile boolean programmaticSave;
  private static volatile boolean inSaveAll;
  private static final Set<String> savedInSaveAll = new HashSet<>();
  private static boolean installed;

  static synchronized void install(NodeHost host) {
    if (installed) return;
    installed = true;
    Alarm alarm = new Alarm(Alarm.ThreadToUse.SWING_THREAD, host);
    EditorFactory.getInstance().getEventMulticaster().addDocumentListener(new DocumentListener() {
      @Override public void documentChanged(DocumentEvent e) {
        Document d = e.getDocument();
        VirtualFile f = FileDocumentManager.getInstance().getFile(d);
        if (!host.isUnderStorage(f)) return;
        alarm.cancelAllRequests();
        alarm.addRequest(() -> host.send("docChanged", "path", f.getPath(), "text", d.getText(), "dirty", FileDocumentManager.getInstance().isDocumentUnsaved(d)), 300);
      }
    }, host);
  }

  /** Salvamentos: automáticos e pedidos pelo Node não publicam; Salvar (Cmd+S) publica. */
  public static final class Save implements FileDocumentManagerListener {
    @Override public void beforeDocumentSaving(Document d) {
      NodeHost host = NodeHost.get();
      VirtualFile f = FileDocumentManager.getInstance().getFile(d);
      if (!host.isUnderStorage(f)) return;
      boolean manual = inSaveAll && !programmaticSave;
      if (manual) synchronized (savedInSaveAll) { savedInSaveAll.add(f.getPath()); }
      host.send("docSaved", "path", f.getPath(), "text", d.getText(), "manual", manual);
    }
  }

  public static final class Actions implements AnActionListener {
    private static boolean isSave(AnAction a) {
      String id = ActionManager.getInstance().getId(a);
      return "SaveAll".equals(id) || "SaveDocument".equals(id);
    }

    @Override public void beforeActionPerformed(AnAction action, AnActionEvent event) {
      if (!isSave(action)) return;
      inSaveAll = true;
      synchronized (savedInSaveAll) { savedInSaveAll.clear(); }
    }

    @Override public void afterActionPerformed(AnAction action, AnActionEvent event, AnActionResult result) {
      if (!isSave(action)) return;
      inSaveAll = false;
      // Arquivo já salvo pelo salvamento automático: Cmd+S ainda deve publicar a edição.
      Project p = event.getProject();
      VirtualFile f = event.getData(CommonDataKeys.VIRTUAL_FILE);
      if (f == null && p != null) { VirtualFile[] sel = FileEditorManager.getInstance(p).getSelectedFiles(); f = sel.length > 0 ? sel[0] : null; }
      NodeHost host = NodeHost.get();
      if (!host.isUnderStorage(f)) return;
      synchronized (savedInSaveAll) { if (savedInSaveAll.contains(f.getPath())) return; }
      Document d = FileDocumentManager.getInstance().getDocument(f);
      if (d != null) host.send("docSaved", "path", f.getPath(), "text", d.getText(), "manual", true);
    }
  }

  public static final class Editors implements FileEditorManagerListener {
    @Override public void selectionChanged(FileEditorManagerEvent e) {
      NodeHost host = NodeHost.get();
      VirtualFile f = e.getNewFile();
      host.setLastProject(e.getManager().getProject());
      host.send("activeEditor", "path", host.isUnderStorage(f) ? f.getPath() : null);
    }

    @Override public void fileClosed(FileEditorManager source, VirtualFile file) {
      if (file instanceof PanelFile && !PanelFile.anyOpen()) NodeHost.get().send("panelClosed");
      else if (NodeHost.get().isUnderStorage(file)) NodeHost.get().send("docClosed", "path", file.getPath());
    }
  }
}
