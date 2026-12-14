package dev.aidlc.workbench;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.intellij.diff.DiffContentFactory;
import com.intellij.diff.DiffManager;
import com.intellij.diff.requests.SimpleDiffRequest;
import com.intellij.ide.impl.ProjectUtil;
import com.intellij.openapi.command.WriteCommandAction;
import com.intellij.openapi.editor.Document;
import com.intellij.openapi.fileEditor.FileDocumentManager;
import com.intellij.openapi.fileEditor.FileEditorManager;
import com.intellij.openapi.fileTypes.FileTypeManager;
import com.intellij.openapi.module.Module;
import com.intellij.openapi.module.ModuleManager;
import com.intellij.openapi.progress.ProgressIndicator;
import com.intellij.openapi.progress.ProgressManager;
import com.intellij.openapi.progress.Task;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.roots.ModuleRootModificationUtil;
import com.intellij.openapi.ui.Messages;
import com.intellij.openapi.vfs.LocalFileSystem;
import com.intellij.openapi.vfs.VirtualFile;
import com.intellij.openapi.wm.StatusBar;
import com.intellij.openapi.wm.WindowManager;
import com.intellij.testFramework.LightVirtualFile;

import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;

/** Executa no IntelliJ o que o Node pede (sempre na thread de UI). */
final class Dispatcher {
  private Dispatcher() { }
  private static CountDownLatch progress;

  static String str(JsonObject m, String k) { JsonElement e = m.get(k); return e == null || e.isJsonNull() ? null : e.getAsString(); }

  static void handle(NodeHost host, JsonObject m) {
    String t = str(m, "t");
    Project project = host.currentProject();
    if (t == null) return;
    switch (t) {
      case "ready": com.intellij.openapi.diagnostic.Logger.getInstance(Dispatcher.class).info("AI-DLC: extensão v2 ativa no Node " + str(m, "node")); break;
      case "fatal": Ui.notify(project, "error", "O AI-DLC não iniciou: " + firstLine(str(m, "message"))); break;
      case "html": host.setHtml(str(m, "view"), str(m, "html")); break;
      case "post": host.post(str(m, "view"), m.get("msg")); break;
      case "notify": Ui.notify(project, str(m, "level"), str(m, "text")); break;
      case "ask": ask(host, project, m); break;
      case "statusMsg": {
        StatusBar sb = project == null ? null : WindowManager.getInstance().getStatusBar(project);
        if (sb != null) sb.setInfo(str(m, "text"));
        break;
      }
      case "status": StatusWidget.update(str(m, "text"), str(m, "icon"), str(m, "tooltip"), str(m, "command")); break;
      case "progress": progress(project, m); break;
      case "log": OutputLog.append(str(m, "channel"), str(m, "line")); break;
      case "showLog": Ui.showTab(project, "Saída"); break;
      case "focusSidebar": Ui.showTab(project, "Workbench"); break;
      case "openPanel": case "revealPanel": PanelFile.open(project); break;
      case "closePanel": PanelFile.closeAll(); break;
      case "openFile": {
        VirtualFile f = LocalFileSystem.getInstance().refreshAndFindFileByNioFile(Paths.get(str(m, "path")));
        if (f != null && project != null) FileEditorManager.getInstance(project).openFile(f, true);
        host.reply(m, f != null);
        break;
      }
      case "openUntitled": {
        String title = str(m, "title");
        LightVirtualFile f = new LightVirtualFile(title, FileTypeManager.getInstance().getFileTypeByFileName(title), str(m, "content"));
        if (project != null) FileEditorManager.getInstance(project).openFile(f, true);
        break;
      }
      case "diff": {
        if (project == null) break;
        DiffContentFactory dcf = DiffContentFactory.getInstance();
        var type = FileTypeManager.getInstance().getFileTypeByFileName(String.valueOf(str(m, "path")));
        SimpleDiffRequest req = new SimpleDiffRequest(str(m, "title"), dcf.create(project, str(m, "leftText"), type), dcf.create(project, str(m, "rightText"), type), str(m, "leftTitle"), str(m, "rightTitle"));
        DiffManager.getInstance().showDiff(project, req);
        break;
      }
      case "openProject": ProjectUtil.openOrImport(Paths.get(str(m, "path")), null, true); break;
      case "attachFolder": attachFolder(project, str(m, "path")); break;
      case "saveDoc": {
        Document d = document(str(m, "path"));
        if (d != null) { Listeners.programmaticSave = true; try { FileDocumentManager.getInstance().saveDocument(d); } finally { Listeners.programmaticSave = false; } }
        host.reply(m, d != null);
        break;
      }
      case "setDocText": {
        Document d = document(str(m, "path"));
        if (d != null) WriteCommandAction.runWriteCommandAction(project, "AI-DLC: aplicar edição", null, () -> d.setText(str(m, "text")));
        host.reply(m, d != null);
        break;
      }
      case "revertActive": {
        VirtualFile[] sel = project == null ? new VirtualFile[0] : FileEditorManager.getInstance(project).getSelectedFiles();
        Document d = sel.length > 0 ? FileDocumentManager.getInstance().getDocument(sel[0]) : null;
        if (d != null) FileDocumentManager.getInstance().reloadFromDisk(d);
        host.reply(m, d != null);
        break;
      }
      default: break;
    }
  }

  private static String firstLine(String s) { return s == null ? "" : s.split("\n")[0]; }

  static Document document(String path) {
    if (path == null) return null;
    VirtualFile f = LocalFileSystem.getInstance().refreshAndFindFileByNioFile(Paths.get(path));
    return f == null ? null : FileDocumentManager.getInstance().getDocument(f);
  }

  private static void ask(NodeHost host, Project project, JsonObject m) {
    List<String> buttons = new ArrayList<>();
    JsonArray arr = m.getAsJsonArray("buttons");
    if (arr != null) for (JsonElement e : arr) buttons.add(e.getAsString());
    boolean modal = m.has("modal") && m.get("modal").getAsBoolean();
    String text = str(m, "text");
    if (modal || buttons.isEmpty()) {
      List<String> opts = new ArrayList<>(buttons);
      opts.add("Cancelar");
      int i = Messages.showDialog(project, text, "AI-DLC", opts.toArray(new String[0]), 0,
        "error".equals(str(m, "level")) ? Messages.getErrorIcon() : "warning".equals(str(m, "level")) ? Messages.getWarningIcon() : Messages.getInformationIcon());
      host.reply(m, i >= 0 && i < buttons.size() ? buttons.get(i) : null);
      return;
    }
    Ui.ask(project, str(m, "level"), text, buttons, (choice) -> host.reply(m, choice));
  }

  private static void progress(Project project, JsonObject m) {
    boolean on = m.has("on") && m.get("on").getAsBoolean();
    if (!on) { if (progress != null) progress.countDown(); progress = null; return; }
    if (progress != null) progress.countDown();
    CountDownLatch latch = new CountDownLatch(1);
    progress = latch;
    ProgressManager.getInstance().run(new Task.Backgroundable(project, str(m, "title"), false) {
      @Override public void run(ProgressIndicator indicator) {
        indicator.setIndeterminate(true);
        try { latch.await(); } catch (InterruptedException ignored) { }
      }
    });
  }

  /** "Adicionar artefatos ao workspace": no IntelliJ, a pasta do clone vira uma raiz de conteúdo do módulo. */
  private static void attachFolder(Project project, String path) {
    if (project == null) return;
    VirtualFile f = LocalFileSystem.getInstance().refreshAndFindFileByNioFile(Paths.get(path));
    Module[] modules = ModuleManager.getInstance(project).getModules();
    if (f == null || modules.length == 0) {
      Ui.notify(project, "warning", "Este projeto não tem módulo para receber a pasta dos artefatos. Use \"Abrir numa nova janela\".");
      return;
    }
    ModuleRootModificationUtil.updateModel(modules[0], (model) -> model.addContentEntry(f));
  }
}
