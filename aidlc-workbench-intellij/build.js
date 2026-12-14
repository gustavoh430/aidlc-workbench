'use strict';
// Gera o plugin do IntelliJ sem Gradle e sem downloads: compila o Java contra os jars do IntelliJ instalado,
// embute o processo Node (host/ + src/ e media/ da v2) e monta dist/aidlc-workbench-intellij-<versão>.zip.
// Uso: node build.js   (IDEA_HOME e JAVA_HOME opcionais)
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const V2 = path.resolve(ROOT, '..', 'aidlc-workbench-figma');
const VERSION = '0.1.1';
const NAME = 'aidlc-workbench-intellij';
// Comandos da v2 que viram ações no menu Tools → AI-DLC (o chat @aidlc não existe no IntelliJ).
const SKIP = new Set(['aidlcFig.openChat']);
const EDITOR_MENU = new Set(['aidlcFig.publishArtifact', 'aidlcFig.releaseLock']);

function ideaHome() {
  const c = [process.env.IDEA_HOME, path.join(os.homedir(), 'Desktop', 'IntelliJ IDEA.app', 'Contents'), '/Applications/IntelliJ IDEA.app/Contents',
    '/Applications/IntelliJ IDEA Ultimate.app/Contents', '/Applications/IntelliJ IDEA CE.app/Contents', path.join(os.homedir(), 'Applications', 'IntelliJ IDEA.app', 'Contents')];
  const h = c.find((p) => p && fs.existsSync(path.join(p, 'lib', 'app.jar')));
  if (!h) throw new Error('IntelliJ não encontrado. Defina IDEA_HOME (a pasta que contém lib/app.jar).');
  return h;
}

function javaBin(tool) {
  const homes = [process.env.JAVA_HOME];
  try { homes.push(execFileSync('/usr/libexec/java_home', { encoding: 'utf8' }).trim()); } catch (e) { /* sem java_home */ }
  const h = homes.find((p) => p && fs.existsSync(path.join(p, 'bin', tool)));
  if (!h) throw new Error(`${tool} não encontrado. Defina JAVA_HOME com um JDK 21 ou mais novo.`);
  return path.join(h, 'bin', tool);
}

function walk(dir, base = dir, out = []) {
  for (const f of fs.readdirSync(dir).sort()) {
    if (f === '.DS_Store') continue;
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p, base, out); else out.push(path.relative(base, p));
  }
  return out;
}

function copy(src, dst) { fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(src, dst); }
const xml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

function main() {
  const idea = ideaHome();
  const info = JSON.parse(fs.readFileSync(path.join(idea, 'Resources', 'product-info.json'), 'utf8'));
  const since = String(info.buildNumber).split('.')[0];
  const build = path.join(ROOT, 'build');
  const classes = path.join(build, 'classes');
  fs.rmSync(build, { recursive: true, force: true });
  fs.mkdirSync(classes, { recursive: true });

  // 1) Java → classes
  const sources = walk(path.join(ROOT, 'src', 'main', 'java')).map((f) => path.join(ROOT, 'src', 'main', 'java', f)).filter((f) => f.endsWith('.java'));
  const cp = fs.readdirSync(path.join(idea, 'lib')).filter((f) => f.endsWith('.jar')).map((f) => path.join(idea, 'lib', f)).join(path.delimiter);
  execFileSync(javaBin('javac'), ['--release', '21', '-encoding', 'UTF-8', '-nowarn', '-cp', cp, '-d', classes, ...sources], { stdio: 'inherit' });

  // 2) recursos e plugin.xml com as ações geradas do package.json da v2
  for (const f of walk(path.join(ROOT, 'src', 'main', 'resources'))) copy(path.join(ROOT, 'src', 'main', 'resources', f), path.join(classes, f));
  const pkg = JSON.parse(fs.readFileSync(path.join(V2, 'package.json'), 'utf8'));
  const cmds = pkg.contributes.commands.filter((c) => !SKIP.has(c.command));
  const actions = [
    '    <group id="aidlc.menu" text="AI-DLC" popup="true">',
    '      <add-to-group group-id="ToolsMenu" anchor="last"/>',
    ...cmds.map((c) => `      <action id="${xml(c.command)}" class="dev.aidlc.workbench.CmdAction" text="${xml(c.title)}"/>`),
    '    </group>',
    '    <group id="aidlc.editor">',
    '      <add-to-group group-id="EditorPopupMenu" anchor="last"/>',
    '      <separator/>',
    ...cmds.filter((c) => EDITOR_MENU.has(c.command)).map((c) => `      <reference ref="${xml(c.command)}"/>`),
    '    </group>',
  ].join('\n');
  const pxml = path.join(classes, 'META-INF', 'plugin.xml');
  fs.writeFileSync(pxml, fs.readFileSync(pxml, 'utf8').replace('@VERSION@', VERSION).replace('@SINCE@', since).replace('@ACTIONS@', actions));

  // 3) pacote Node: host/ deste projeto + src/, media/ e package.json da v2 (sem cópia manual: sempre a versão atual)
  const nodeDir = path.join(classes, 'aidlc-node');
  const files = [];
  for (const f of walk(path.join(ROOT, 'host'))) { copy(path.join(ROOT, 'host', f), path.join(nodeDir, 'host', f)); files.push(`host/${f}`); }
  for (const part of ['src', 'media']) {
    for (const f of walk(path.join(V2, part))) { copy(path.join(V2, part, f), path.join(nodeDir, 'ext', part, f)); files.push(`ext/${part}/${f.split(path.sep).join('/')}`); }
  }
  copy(path.join(V2, 'package.json'), path.join(nodeDir, 'ext', 'package.json'));
  files.push('ext/package.json');
  const h = crypto.createHash('sha1');
  for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(nodeDir, f))); }
  fs.writeFileSync(path.join(nodeDir, 'files.txt'), [`hash ${h.digest('hex').slice(0, 12)}`, ...files].join('\n') + '\n');

  // 4) jar e zip instalável (Settings → Plugins → Install Plugin from Disk)
  const stage = path.join(build, 'stage', NAME, 'lib');
  fs.mkdirSync(stage, { recursive: true });
  execFileSync(javaBin('jar'), ['--create', '--file', path.join(stage, `${NAME}.jar`), '-C', classes, '.']);
  const dist = path.join(ROOT, 'dist');
  fs.mkdirSync(dist, { recursive: true });
  const out = path.join(dist, `${NAME}-${VERSION}.zip`);
  fs.rmSync(out, { force: true });
  execFileSync('zip', ['-q', '-X', '-r', out, NAME], { cwd: path.join(build, 'stage') });
  console.log(`${path.relative(ROOT, out)} · IntelliJ ${info.version} (build ${since}+) · ${sources.length} classes Java · ${files.length} arquivos Node · ${Math.round(fs.statSync(out).size / 1024)} KB`);
}

main();
