const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const archiver = require('archiver');

const rootDir = path.join(__dirname, '..');
const buildDir = path.join(rootDir, 'build');
const archivesDir = path.join(rootDir, 'archives');

const colors = {
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  reset: '\x1b[0m',
  bold: '\x1b[1m',
};

if (fs.existsSync(buildDir)) {
  fs.rmSync(buildDir, { recursive: true, force: true });
}
fs.mkdirSync(buildDir, { recursive: true });
fs.mkdirSync(archivesDir, { recursive: true });

const files = process.argv.slice(2);
if (files.length === 0) {
  console.error('Укажите html файлы: node tools/build.js index about.html');
  process.exit(1);
}

function copyDir(src, dest) {
  fs.readdirSync(src).forEach((item) => {
    const srcItem = path.join(src, item);
    const destItem = path.join(dest, item);
    if (fs.lstatSync(srcItem).isDirectory()) {
      fs.mkdirSync(destItem, { recursive: true });
      copyDir(srcItem, destItem);
    } else {
      fs.copyFileSync(srcItem, destItem);
    }
  });
}

files.forEach((inputName) => {
  let baseName = inputName;
  let fullFileName = inputName;
  if (!inputName.endsWith('.html')) {
    fullFileName = inputName + '.html';
    baseName = inputName;
  } else {
    baseName = path.basename(inputName, '.html');
  }

  const htmlPath = path.join(rootDir, fullFileName);
  if (!fs.existsSync(htmlPath)) {
    console.error(`Файл ${fullFileName} не найден`);
    return;
  }

  const outDir = path.join(buildDir, baseName);
  fs.mkdirSync(outDir, { recursive: true });

  const htmlContent = fs.readFileSync(htmlPath, 'utf-8');
  const dom = new JSDOM(htmlContent);
  const document = dom.window.document;

  fs.writeFileSync(path.join(outDir, fullFileName), htmlContent);

  const assetsToCopy = [];
  document.querySelectorAll('link[rel="stylesheet"]').forEach((link) => {
    const href = link.getAttribute('href');
    if (href) assetsToCopy.push(href);
  });
  document.querySelectorAll('script[src]').forEach((script) => {
    const src = script.getAttribute('src');
    if (src) assetsToCopy.push(src);
  });

  assetsToCopy.forEach((relPath) => {
    const srcPath = path.join(rootDir, relPath);
    if (fs.existsSync(srcPath)) {
      const destPath = path.join(outDir, relPath);
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcPath, destPath);
    }
  });

  const assetFolder = path.join(rootDir, 'assets', baseName);
  if (fs.existsSync(assetFolder)) {
    const destAssetFolder = path.join(outDir, 'assets', baseName);
    fs.mkdirSync(destAssetFolder, { recursive: true });
    copyDir(assetFolder, destAssetFolder);
  }

  const zipPath = path.join(archivesDir, `${baseName}.zip`);
  const output = fs.createWriteStream(zipPath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  output.on('close', () => {
    console.log(
      `${colors.green}[Архив создан]${colors.reset} ${colors.cyan}${zipPath}${colors.reset} (${colors.yellow}${archive.pointer()}${colors.reset} ${colors.bold}байт${colors.reset})`,
    );
    if (fs.existsSync(buildDir)) {
      fs.rmSync(buildDir, { recursive: true, force: true });
    }
  });

  archive.pipe(output);
  archive.directory(outDir, false);
  archive.finalize();
});
