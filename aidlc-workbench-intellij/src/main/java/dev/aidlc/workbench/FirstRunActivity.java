package dev.aidlc.workbench;

import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.startup.ProjectActivity;
import com.intellij.openapi.wm.ToolWindow;
import kotlin.Unit;
import kotlin.coroutines.Continuation;

import java.nio.file.Files;

/** Primeiro uso (ainda sem estado salvo): abre a janela AI-DLC, que leva ao cadastro da squad. */
public final class FirstRunActivity implements ProjectActivity {
  @Override
  public Object execute(Project project, Continuation<? super Unit> continuation) {
    if (!Files.exists(NodeHost.get().storageDir.resolve("state.json"))) {
      ApplicationManager.getApplication().invokeLater(() -> {
        if (project.isDisposed()) return;
        ToolWindow tw = Ui.toolWindow(project);
        if (tw != null) tw.show();
      });
    }
    return Unit.INSTANCE;
  }
}
