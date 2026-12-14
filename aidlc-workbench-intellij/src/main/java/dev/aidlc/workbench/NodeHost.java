package dev.aidlc.workbench;

import com.google.gson.Gson;
import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonNull;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.intellij.openapi.Disposable;
import com.intellij.openapi.application.ApplicationManager;
import com.intellij.openapi.application.PathManager;
import com.intellij.openapi.diagnostic.Logger;
import com.intellij.openapi.project.Project;
import com.intellij.openapi.project.ProjectManager;
import com.intellij.openapi.roots.ProjectRootManager;
import com.intellij.openapi.vfs.VirtualFile;
import com.intellij.openapi.wm.IdeFocusManager;
import com.intellij.openapi.wm.IdeFrame;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

/**
 * Processo Node que roda o src/extension.js da v2 com a API do VS Code imitada (host/main.js).
 * Um só processo para o IntelliJ inteiro, como o host de extensões de uma janela do VS Code; as telas de cada
 * projeto recebem as mesmas mensagens. Protocolo: uma mensagem JSON por linha (stdin/stdout).
 */
public final class NodeHost implements Disposable {
  private static final Logger LOG = Logger.getInstance(NodeHost.class);
  private static final Gson GSON = new Gson();

  public static NodeHost get() { return ApplicationManager.getApplication().getService(NodeHost.class); }

  private Process process;
  private BufferedWriter stdin;
  private volatile boolean started;
  private volatile String failure;
  private final Map<String, String> html = new HashMap<>();
  private final List<WebPane> panes = new CopyOnWriteArrayList<>();
  private final List<Consumer<JsonObject>> listeners = new CopyOnWriteArrayList<>();
  private volatile Project lastProject;
  private boolean sidebarResolved;
  final Path baseDir = Paths.get(PathManager.getSystemPath(), "aidlc-workbench");
  final Path storageDir = baseDir.resolve("storage");

  /** Inicia o processo na primeira vez que alguém precisa dele. */
  public synchronized void ensureStarted(Project project) {
    if (project != null) lastProject = project;
    if (started) return;
    started = true;
    try {
      String node = NodeLocator.find();
      if (node == null) {
        fail("Não encontrei o Node.js. Instale o Node 18 ou mais novo, ou defina a variável AIDLC_NODE com o caminho do executável, e reinicie o IntelliJ.");
        return;
      }
      Path bundle = Bundle.extract(baseDir);
      Files.createDirectories(storageDir);
      ProcessBuilder pb = new ProcessBuilder(node, bundle.resolve("host").resolve("main.js").toString());
      pb.directory(bundle.toFile());
      Map<String, String> env = pb.environment();
      String path = env.getOrDefault("PATH", "");
      env.put("PATH", Paths.get(node).getParent() + File.pathSeparator + "/opt/homebrew/bin" + File.pathSeparator + "/usr/local/bin" + File.pathSeparator + path);
      process = pb.start();
      LOG.info("AI-DLC: processo Node iniciado (" + node + ", pacote " + bundle.getFileName() + ")");
      stdin = new BufferedWriter(new OutputStreamWriter(process.getOutputStream(), StandardCharsets.UTF_8));
      Thread out = new Thread(this::readLoop, "AI-DLC host (stdout)");
      out.setDaemon(true);
      out.start();
      Thread err = new Thread(() -> drain(process.getErrorStream()), "AI-DLC host (stderr)");
      err.setDaemon(true);
      err.start();
      JsonObject init = new JsonObject();
      init.addProperty("t", "init");
      init.addProperty("extDir", bundle.resolve("ext").toString());
      init.addProperty("storageDir", storageDir.toString());
      JsonArray folders = new JsonArray();
      for (String f : foldersOf(project)) folders.add(f);
      init.add("folders", folders);
      send(init);
      Listeners.install(this);
    } catch (Exception e) {
      LOG.warn(e);
      fail("Não foi possível iniciar o AI-DLC: " + e.getMessage());
    }
  }

  private void fail(String message) {
    failure = message;
    for (WebPane p : panes) p.showError(message);
    Ui.notify(currentProject(), "error", message);
  }

  public String failure() { return failure; }

  static List<String> foldersOf(Project project) {
    List<String> out = new ArrayList<>();
    if (project == null) return out;
    for (VirtualFile r : ProjectRootManager.getInstance(project).getContentRoots()) out.add(r.getPath());
    if (out.isEmpty() && project.getBasePath() != null) out.add(project.getBasePath());
    return out;
  }

  private void drain(InputStream in) {
    try (BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
      String line;
      while ((line = r.readLine()) != null) LOG.info("[node] " + line);
    } catch (IOException ignored) { }
  }

  private void readLoop() {
    try (BufferedReader r = new BufferedReader(new InputStreamReader(process.getInputStream(), StandardCharsets.UTF_8))) {
      String line;
      while ((line = r.readLine()) != null) {
        JsonObject m;
        try { m = JsonParser.parseString(line).getAsJsonObject(); } catch (Exception e) { LOG.warn("linha inválida do host: " + line); continue; }
        ApplicationManager.getApplication().invokeLater(() -> {
          try { Dispatcher.handle(this, m); } catch (Exception e) { LOG.warn("erro ao tratar " + m.get("t"), e); }
        });
      }
    } catch (IOException ignored) { }
    int code = -1;
    try { code = process.waitFor(); } catch (InterruptedException ignored) { }
    if (!ApplicationManager.getApplication().isDisposed()) {
      int c = code;
      ApplicationManager.getApplication().invokeLater(() -> fail("O processo do AI-DLC terminou (código " + c + "). Veja o idea.log para detalhes e reinicie o IntelliJ."));
    }
  }

  public synchronized void send(JsonObject m) {
    if (stdin == null) return;
    try {
      stdin.write(GSON.toJson(m));
      stdin.write('\n');
      stdin.flush();
    } catch (IOException e) { LOG.warn("falha ao enviar ao host", e); }
  }

  public void send(String type, Object... kv) {
    JsonObject m = new JsonObject();
    m.addProperty("t", type);
    for (int i = 0; i + 1 < kv.length; i += 2) {
      Object v = kv[i + 1];
      if (v == null) m.add((String) kv[i], JsonNull.INSTANCE);
      else if (v instanceof JsonElement) m.add((String) kv[i], (JsonElement) v);
      else if (v instanceof Boolean) m.addProperty((String) kv[i], (Boolean) v);
      else if (v instanceof Number) m.addProperty((String) kv[i], (Number) v);
      else m.addProperty((String) kv[i], v.toString());
    }
    send(m);
  }

  public void reply(JsonObject request, Object value) {
    if (!request.has("id")) return;
    JsonObject m = new JsonObject();
    m.addProperty("t", "reply");
    m.add("id", request.get("id"));
    if (value == null) m.add("value", JsonNull.INSTANCE);
    else if (value instanceof Boolean) m.addProperty("value", (Boolean) value);
    else m.addProperty("value", value.toString());
    send(m);
  }

  // ---------------------------------------------------------------- telas (JCEF)

  public void register(WebPane pane) {
    panes.add(pane);
    if (failure != null) { pane.showError(failure); return; }
    String h = html.get(pane.kind);
    if (h != null) pane.load(h);
    if ("sidebar".equals(pane.kind) && !sidebarResolved) { sidebarResolved = true; send("resolveSidebar"); }
  }

  public void unregister(WebPane pane) { panes.remove(pane); }

  void setHtml(String kind, String h) {
    html.put(kind, h);
    for (WebPane p : panes) if (p.kind.equals(kind)) p.load(h);
  }

  void post(String kind, JsonElement msg) {
    String json = GSON.toJson(msg);
    for (WebPane p : panes) if (p.kind.equals(kind)) p.post(json);
  }

  public void fromWeb(WebPane pane, String json) {
    if (pane.project != null) lastProject = pane.project;
    JsonObject m = new JsonObject();
    m.addProperty("t", "web");
    m.addProperty("view", pane.kind);
    try { m.add("msg", JsonParser.parseString(json)); } catch (Exception e) { return; }
    send(m);
  }

  public void addListener(Consumer<JsonObject> l) { listeners.add(l); }
  void fire(JsonObject m) { for (Consumer<JsonObject> l : listeners) l.accept(m); }

  public void setLastProject(Project p) { if (p != null && !p.isDisposed()) lastProject = p; }

  /** Projeto da última interação com o AI-DLC; senão o da janela em foco; senão o primeiro aberto. */
  public Project currentProject() {
    Project p = lastProject;
    if (p != null && !p.isDisposed()) return p;
    IdeFrame f = IdeFocusManager.getGlobalInstance().getLastFocusedFrame();
    if (f != null && f.getProject() != null) return f.getProject();
    Project[] open = ProjectManager.getInstance().getOpenProjects();
    return open.length > 0 ? open[0] : null;
  }

  public boolean isUnderStorage(VirtualFile f) {
    return f != null && f.isInLocalFileSystem() && Paths.get(f.getPath()).normalize().startsWith(storageDir.normalize());
  }

  @Override
  public void dispose() {
    try { if (stdin != null) stdin.close(); } catch (IOException ignored) { }
    if (process != null) process.destroy();
  }
}
