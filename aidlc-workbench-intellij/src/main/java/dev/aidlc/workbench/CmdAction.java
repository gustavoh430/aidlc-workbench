package dev.aidlc.workbench;

import com.intellij.openapi.actionSystem.ActionManager;
import com.intellij.openapi.actionSystem.ActionUpdateThread;
import com.intellij.openapi.actionSystem.AnActionEvent;
import com.intellij.openapi.project.DumbAwareAction;

/** Ação de menu com o mesmo id do comando da v2 (aidlcFig.*): repassa ao Node. */
public final class CmdAction extends DumbAwareAction {
  @Override
  public void actionPerformed(AnActionEvent e) {
    NodeHost h = NodeHost.get();
    h.ensureStarted(e.getProject());
    h.setLastProject(e.getProject());
    String id = ActionManager.getInstance().getId(this);
    if (id != null) h.send("cmd", "id", id);
  }

  @Override public ActionUpdateThread getActionUpdateThread() { return ActionUpdateThread.BGT; }
}
