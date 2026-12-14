package dev.aidlc.workbench;

import com.intellij.openapi.project.DumbAware;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.util.Disposer;
import com.intellij.openapi.wm.ToolWindow;
import com.intellij.openapi.wm.ToolWindowFactory;
import com.intellij.ui.components.JBScrollPane;
import com.intellij.ui.content.Content;
import com.intellij.ui.content.ContentFactory;

import javax.swing.*;
import java.awt.*;
import java.util.function.Consumer;

/** Janela "AI-DLC": aba Workbench (a sidebar da v2) e aba Saída (canais Git e Teams simulado). */
public final class AidlcToolWindowFactory implements ToolWindowFactory, DumbAware {
  @Override
  public void createToolWindowContent(Project project, ToolWindow toolWindow) {
    ContentFactory cf = ContentFactory.getInstance();
    Content work = cf.createContent(null, "Workbench", false);
    work.setCloseable(false);
    WebPane pane = new WebPane("sidebar", project, work);
    work.setComponent(pane.getComponent());
    toolWindow.getContentManager().addContent(work);

    JTextArea area = new JTextArea();
    area.setEditable(false);
    area.setFont(new Font(Font.MONOSPACED, Font.PLAIN, 12));
    for (String l : OutputLog.snapshot()) area.append(l + "\n");
    Consumer<String> listener = (l) -> SwingUtilities.invokeLater(() -> { area.append(l + "\n"); area.setCaretPosition(area.getDocument().getLength()); });
    OutputLog.listen(listener);
    Content out = cf.createContent(new JBScrollPane(area), "Saída", false);
    out.setCloseable(false);
    Disposer.register(out, () -> OutputLog.unlisten(listener));
    toolWindow.getContentManager().addContent(out);
    toolWindow.getContentManager().setSelectedContent(work);
  }
}
