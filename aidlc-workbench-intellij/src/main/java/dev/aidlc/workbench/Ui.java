package dev.aidlc.workbench;

import com.intellij.notification.Notification;
import com.intellij.notification.NotificationAction;
import com.intellij.notification.NotificationGroupManager;
import com.intellij.notification.NotificationType;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.wm.ToolWindow;
import com.intellij.openapi.wm.ToolWindowManager;
import com.intellij.ui.content.Content;

import java.util.List;
import java.util.function.Consumer;

/** Avisos e foco nas janelas do AI-DLC. */
final class Ui {
  private Ui() { }
  static final String TOOL_WINDOW = "AI-DLC";

  static NotificationType type(String level) {
    return "error".equals(level) ? NotificationType.ERROR : "warning".equals(level) ? NotificationType.WARNING : NotificationType.INFORMATION;
  }

  static Notification notification(String level, String text) {
    return NotificationGroupManager.getInstance().getNotificationGroup("AI-DLC").createNotification("AI-DLC", escape(text), type(level));
  }

  static void notify(Project project, String level, String text) { notification(level, text).notify(project); }

  /** Aviso com botões: chama onChoice com o botão escolhido (uma vez só). */
  static void ask(Project project, String level, String text, List<String> buttons, Consumer<String> onChoice) {
    Notification n = notification(level, text);
    boolean[] answered = { false };
    for (String b : buttons) {
      n.addAction(NotificationAction.createSimpleExpiring(b, () -> { if (!answered[0]) { answered[0] = true; onChoice.accept(b); } }));
    }
    n.notify(project);
  }

  static String escape(String s) { return s == null ? "" : s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"); }

  static ToolWindow toolWindow(Project project) {
    return project == null ? null : ToolWindowManager.getInstance(project).getToolWindow(TOOL_WINDOW);
  }

  static void showTab(Project project, String tab) {
    ToolWindow tw = toolWindow(project);
    if (tw == null) return;
    tw.activate(() -> {
      Content c = tw.getContentManager().findContent(tab);
      if (c != null) tw.getContentManager().setSelectedContent(c);
    });
  }
}
