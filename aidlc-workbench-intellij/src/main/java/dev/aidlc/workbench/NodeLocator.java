package dev.aidlc.workbench;

import java.io.File;
import java.nio.file.*;
import java.util.*;

/** Acha o executável do Node: AIDLC_NODE, PATH, Homebrew, /usr/local e a versão mais nova do nvm. */
final class NodeLocator {
  private NodeLocator() { }

  static String find() {
    List<String> c = new ArrayList<>();
    String env = System.getenv("AIDLC_NODE");
    if (env != null && !env.isBlank()) c.add(env);
    String path = System.getenv("PATH");
    if (path != null) for (String d : path.split(File.pathSeparator)) c.add(d + File.separator + exe());
    c.add("/opt/homebrew/bin/node");
    c.add("/usr/local/bin/node");
    c.add(System.getProperty("user.home") + "/.volta/bin/node");
    Path nvm = Paths.get(System.getProperty("user.home"), ".nvm", "versions", "node");
    if (Files.isDirectory(nvm)) {
      try (var s = Files.list(nvm)) {
        s.filter(Files::isDirectory).sorted(Comparator.comparing(NodeLocator::versionKey).reversed())
          .forEach((d) -> c.add(d.resolve("bin").resolve(exe()).toString()));
      } catch (Exception ignored) { }
    }
    for (String p : c) if (Files.isExecutable(Paths.get(p))) return p;
    return null;
  }

  private static String exe() { return System.getProperty("os.name").toLowerCase().contains("win") ? "node.exe" : "node"; }

  /** v24.16.0 → "00024.00016.00000" para ordenar como versão. */
  private static String versionKey(Path p) {
    String[] parts = p.getFileName().toString().replaceFirst("^v", "").split("\\.");
    StringBuilder b = new StringBuilder();
    for (String s : parts) {
      try { b.append(String.format("%05d.", Integer.parseInt(s))); } catch (NumberFormatException e) { b.append("00000."); }
    }
    return b.toString();
  }
}
