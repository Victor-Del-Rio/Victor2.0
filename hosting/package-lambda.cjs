const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const mode = process.argv[2];
if (mode !== 'main' && mode !== 'preview') throw new Error('Specify main or preview.');
const output = fs.mkdtempSync(path.join(os.tmpdir(), 'victor-auction-' + mode + '-'));
const server = path.join(output, 'server');
const photos = path.join(root, 'auction');
const supportedImages = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
fs.mkdirSync(server, { recursive: true });
for (const file of ['auction.cjs', 'store.cjs']) {
  fs.copyFileSync(path.join(root, 'server', file), path.join(server, file));
}
fs.copyFileSync(path.join(__dirname, 'lambda-handler.cjs'), path.join(output, 'handler.cjs'));
fs.cpSync(path.join(__dirname, 'node_modules'), path.join(output, 'node_modules'), { recursive: true });
const target = path.join(output, 'auction');
fs.mkdirSync(target, { recursive: true });
for (const lot of fs.readdirSync(photos, { withFileTypes: true })) {
  if (!lot.isDirectory() || lot.name.startsWith('.')) continue;
  const files = fs.readdirSync(path.join(photos, lot.name), { withFileTypes: true });
  const validFiles = files.filter(file => file.isFile() &&
    (file.name === 'item.json' || supportedImages.has(path.extname(file.name).toLowerCase())));
  if (!validFiles.some(file => file.name !== 'item.json')) continue;
  const lotDir = path.join(target, lot.name);
  fs.mkdirSync(lotDir, { recursive: true });
  for (const file of validFiles) {
    const destination = path.join(lotDir, file.name);
    if (file.name === 'item.json') fs.copyFileSync(path.join(photos, lot.name, file.name), destination);
    else fs.writeFileSync(destination, '');
  }
}
fs.writeFileSync(path.join(output, 'auction-hosting.json'), JSON.stringify({
  region: 'us-east-2',
  table: 'victor-moving-auction',
  secret: 'victor-moving-auction/' + (mode === 'main' ? 'auctioneer' : 'preview-auctioneer'),
  auctionId: mode === 'main' ? 'main' : 'auction-preview',
}));
console.log(output);
