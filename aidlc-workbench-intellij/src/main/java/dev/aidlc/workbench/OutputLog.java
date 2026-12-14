package dev.aidlc.workbench;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

/** Os canais de saída da v2 (Git, Teams simulado) numa aba "Saída" da janela AI-DLC. */
final class OutputLog {
  private OutputLog() { }
  private static final List<String> LINES = new ArrayList<>();
  private static final List<Consumer<String>> LISTENERS = new CopyOnWriteArrayList<>();

  static synchronized void append(String channel, String line) {
    String l = "[" + channel.replace("AI-DLC · ", "") + "] " + line;
    LINES.add(l);
    if (LINES.size() > 2000) LINES.remove(0);
    for (Consumer<String> c : LISTENERS) c.accept(l);
  }

  static synchronized List<String> snapshot() { return new ArrayList<>(LINES); }
  static void listen(Consumer<String> c) { LISTENERS.add(c); }
  static void unlisten(Consumer<String> c) { LISTENERS.remove(c); }
}
