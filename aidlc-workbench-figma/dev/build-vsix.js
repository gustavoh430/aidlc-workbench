'use strict';
// Gera o pacote VSIX sem dependências: um zip com extension.vsixmanifest, [Content_Types].xml e a pasta extension/.
// Uso: npm run package  →  dist/<nome>-<versão>.vsix
// Requer o comando `zip` (macOS e Linux já trazem).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
// Só o que a extensão usa em execução: nada de testes, servidor de prévia ou configurações do editor.
const INCLUDE = ['package.json', 'README.md', 'src', 'media'];

const xml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function copy(src, dst, list) {
  const st = fs.statSync(src);
  if (st.isDirectory()) {
    for (const f of fs.readdirSync(src).sort()) {
      if (f === '.DS_Store') continue;
      copy(path.join(src, f), path.join(dst, f), list);
    }
    return;
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
  list.push(dst);
}

function main() {
  for (const k of ['name', 'version', 'publisher', 'main']) if (!pkg[k]) throw new Error(`package.json sem "${k}"`);
  if (!fs.existsSync(path.join(ROOT, pkg.main))) throw new Error(`main não encontrado: ${pkg.main}`);

  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'aidlc-vsix-'));
  try {
    const files = [];
    for (const p of INCLUDE) copy(path.join(ROOT, p), path.join(stage, 'extension', p), files);

    const exts = [...new Set(files.map((f) => path.extname(f).toLowerCase()).filter(Boolean))].sort();
    const TYPES = { '.js': 'application/javascript', '.json': 'application/json', '.md': 'text/markdown', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.txt': 'text/plain' };
    fs.writeFileSync(path.join(stage, '[Content_Types].xml'),
      '<?xml version="1.0" encoding="utf-8"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
      + '<Default Extension=".vsixmanifest" ContentType="text/xml"/>'
      + exts.map((e) => `<Default Extension="${e}" ContentType="${TYPES[e] || 'application/octet-stream'}"/>`).join('')
      + '</Types>\n');

    const categories = (pkg.categories || ['Other']).join(',');
    fs.writeFileSync(path.join(stage, 'extension.vsixmanifest'), `<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="${xml(pkg.name)}" Version="${xml(pkg.version)}" Publisher="${xml(pkg.publisher)}" />
    <DisplayName>${xml(pkg.displayName || pkg.name)}</DisplayName>
    <Description xml:space="preserve">${xml(pkg.description)}</Description>
    <Tags>${xml((pkg.keywords || []).join(','))}</Tags>
    <Categories>${xml(categories)}</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="${xml(pkg.engines && pkg.engines.vscode)}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionDependencies" Value="${xml((pkg.extensionDependencies || []).join(','))}" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionPack" Value="" />
      <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="workspace" />
      <Property Id="Microsoft.VisualStudio.Code.LocalizedLanguages" Value="" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
    <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true" />
  </Assets>
</PackageManifest>
`);

    const outDir = path.join(ROOT, 'dist');
    fs.mkdirSync(outDir, { recursive: true });
    const out = path.join(outDir, `${pkg.name}-${pkg.version}.vsix`);
    if (fs.existsSync(out)) fs.unlinkSync(out);
    execFileSync('zip', ['-q', '-X', '-r', out, 'extension.vsixmanifest', '[Content_Types].xml', 'extension'], { cwd: stage });
    const kb = Math.round(fs.statSync(out).size / 1024);
    console.log(`${path.relative(ROOT, out)} · ${files.length} arquivos · ${kb} KB`);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}

main();
