package dev.aidlc.workbench;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/** Extrai do jar o pacote Node (host/ e ext/ = src/ e media/ da v2) para a pasta de sistema do IntelliJ. */
final class Bundle {
  private Bundle() { }
  private static final String ROOT = "/aidlc-node/";

  static Path extract(Path baseDir) throws IOException {
    List<String> lines = new ArrayList<>();
    try (InputStream in = Bundle.class.getResourceAsStream(ROOT + "files.txt")) {
      if (in == null) throw new IOException("pacote Node ausente no plugin (aidlc-node/files.txt)");
      try (BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
        String l;
        while ((l = r.readLine()) != null) if (!l.isBlank()) lines.add(l.trim());
      }
    }
    String hash = lines.remove(0).replaceFirst("^hash ", "");
    Path dir = baseDir.resolve("node-" + hash);
    Path done = dir.resolve(".ok");
    if (Files.exists(done)) return dir;
    for (String rel : lines) {
      if (rel.contains("..")) throw new IOException("caminho inválido no pacote: " + rel);
      Path target = dir.resolve(rel);
      Files.createDirectories(target.getParent());
      try (InputStream in = Bundle.class.getResourceAsStream(ROOT + rel)) {
        if (in == null) throw new IOException("arquivo ausente no pacote: " + rel);
        Files.copy(in, target, StandardCopyOption.REPLACE_EXISTING);
      }
    }
    Files.writeString(done, hash);
    return dir;
  }
}
