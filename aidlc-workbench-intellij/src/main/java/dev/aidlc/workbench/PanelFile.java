package dev.aidlc.workbench;

import com.intellij.openapi.fileEditor.FileEditorManager;
import com.intellij.openapi.fileTypes.PlainTextFileType;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.project.ProjectManager;
import com.intellij.testFramework.LightVirtualFile;

import java.util.Map;
import java.util.WeakHashMap;

/** Arquivo virtual que abre o painel de configuração da v2 numa aba de editor (um por projeto). */
public final class PanelFile extends LightVirtualFile {
  private static final Map<Project, PanelFile> FILES = new WeakHashMap<>();

  private PanelFile() {
    super("AI-DLC · Configuração", PlainTextFileType.INSTANCE, "");
    setWritable(false);
  }

  static synchronized PanelFile of(Project p) { return FILES.computeIfAbsent(p, (k) -> new PanelFile()); }

  static void open(Project project) {
    if (project == null) return;
    FileEditorManager.getInstance(project).openFile(of(project), true);
  }

  static void closeAll() {
    for (Project p : ProjectManager.getInstance().getOpenProjects()) {
      PanelFile f;
      synchronized (PanelFile.class) { f = FILES.get(p); }
      if (f != null) FileEditorManager.getInstance(p).closeFile(f);
    }
  }

  /** O painel ainda está aberto em algum projeto? */
  static boolean anyOpen() {
    for (Project p : ProjectManager.getInstance().getOpenProjects()) {
      PanelFile f;
      synchronized (PanelFile.class) { f = FILES.get(p); }
      if (f != null && FileEditorManager.getInstance(p).isFileOpen(f)) return true;
    }
    return false;
  }
}
