package dev.aidlc.workbench;

import com.intellij.openapi.project.Project;
import com.intellij.openapi.project.ProjectManager;
import com.intellij.openapi.wm.StatusBar;
import com.intellij.openapi.wm.StatusBarWidget;
import com.intellij.openapi.wm.StatusBarWidgetFactory;
import com.intellij.openapi.wm.WindowManager;
import com.intellij.util.Consumer;

import java.awt.event.MouseEvent;

/** Item da barra de status com o estado do repositório (o mesmo do VS Code); o clique sincroniza ou clona. */
public final class StatusWidget implements StatusBarWidget, StatusBarWidget.TextPresentation {
  static final String ID = "aidlc.status";
  private static volatile String text = "AI-DLC";
  private static volatile String tooltip = "Abra a janela AI-DLC para começar.";
  private static volatile String command = null;
  private final Project project;
  private StatusBar bar;

  StatusWidget(Project project) { this.project = project; }

  static void update(String t, String icon, String tip, String cmd) {
    text = (prefix(icon) + (t == null ? "AI-DLC" : t)).trim();
    tooltip = tip;
    command = cmd;
    for (Project p : ProjectManager.getInstance().getOpenProjects()) {
      StatusBar sb = WindowManager.getInstance().getStatusBar(p);
      if (sb != null) sb.updateWidget(ID);
    }
  }

  private static String prefix(String icon) {
    if (icon == null) return "";
    switch (icon) {
      case "sync": return "⟳ ";
      case "warning": return "⚠ ";
      case "cloud-upload": return "↑ ";
      case "cloud-download": return "↓ ";
      case "debug-disconnect": return "○ ";
      default: return "";
    }
  }

  @Override public String ID() { return ID; }
  @Override public WidgetPresentation getPresentation() { return this; }
  @Override public void install(StatusBar statusBar) { bar = statusBar; }
  @Override public void dispose() { }
  @Override public String getText() { return text; }
  @Override public float getAlignment() { return 0f; }
  @Override public String getTooltipText() { return tooltip; }
  @Override public Consumer<MouseEvent> getClickConsumer() {
    return (e) -> {
      NodeHost h = NodeHost.get();
      h.ensureStarted(project);
      h.setLastProject(project);
      if (command != null) h.send("cmd", "id", command);
      else Ui.showTab(project, "Workbench");
    };
  }

  public static final class Factory implements StatusBarWidgetFactory {
    @Override public String getId() { return ID; }
    @Override public String getDisplayName() { return "AI-DLC"; }
    @Override public StatusBarWidget createWidget(Project project) { return new StatusWidget(project); }
  }
}
