package dev.aidlc.workbench;

import com.intellij.openapi.fileEditor.FileEditor;
import com.intellij.openapi.fileEditor.FileEditorPolicy;
import com.intellij.openapi.fileEditor.FileEditorProvider;
import com.intellij.openapi.fileEditor.FileEditorState;
import com.intellij.openapi.project.DumbAware;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.util.UserDataHolderBase;
import com.intellij.openapi.vfs.VirtualFile;

import javax.swing.*;
import java.beans.PropertyChangeListener;

/** Aba de editor com o painel da v2 (fluxos, catálogo, configurações e equipe). */
public final class PanelEditorProvider implements FileEditorProvider, DumbAware {
  @Override public boolean accept(Project project, VirtualFile file) { return file instanceof PanelFile; }
  @Override public FileEditor createEditor(Project project, VirtualFile file) { return new PanelEditor(project, file); }
  @Override public String getEditorTypeId() { return "aidlc-panel"; }
  @Override public FileEditorPolicy getPolicy() { return FileEditorPolicy.HIDE_DEFAULT_EDITOR; }

  static final class PanelEditor extends UserDataHolderBase implements FileEditor {
    private final VirtualFile file;
    private final WebPane pane;

    PanelEditor(Project project, VirtualFile file) {
      this.file = file;
      this.pane = new WebPane("panel", project, this);
    }

    @Override public JComponent getComponent() { return pane.getComponent(); }
    @Override public JComponent getPreferredFocusedComponent() { return pane.getComponent(); }
    @Override public String getName() { return "AI-DLC"; }
    @Override public VirtualFile getFile() { return file; }
    @Override public void setState(FileEditorState state) { }
    @Override public boolean isModified() { return false; }
    @Override public boolean isValid() { return true; }
    @Override public void addPropertyChangeListener(PropertyChangeListener l) { }
    @Override public void removePropertyChangeListener(PropertyChangeListener l) { }
    @Override public void dispose() { }
  }
}
