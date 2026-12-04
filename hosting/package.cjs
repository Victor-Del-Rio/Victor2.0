const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const output = path.join(root, '.amplify-hosting');
const compute = path.join(output, 'compute', 'default');
const assets = path.join(output, 'static');
const branch = process.env.AWS_BRANCH || 'local-preview';
const images = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
fs.mkdirSync(compute, { recursive: true });
fs.cpSync(path.join(root, 'build'), assets, { recursive: true });
fs.mkdirSync(path.join(compute, 'build'), { recursive: true });
fs.copyFileSync(path.join(root, 'build', 'index.html'), path.join(compute, 'build', 'index.html'));
for (const file of ['auction.cjs', 'store.cjs']) {
  const directory = path.join(compute, 'server');
  fs.mkdirSync(directory, { recursive: true });
  fs.copyFileSync(path.join(root, 'server', file), path.join(directory, file));
}
fs.writeFileSync(path.join(compute, 'server.js'), "require('./server/auction.cjs');\n");
fs.cpSync(path.join(__dirname, 'node_modules'), path.join(compute, 'node_modules'), { recursive: true });

const photos = path.join(root, 'auction');
const packagedCatalogue = path.join(compute, 'auction');
fs.mkdirSync(packagedCatalogue, { recursive: true });
for (const lot of fs.readdirSync(photos, { withFileTypes: true })) {
  if (!lot.isDirectory() || lot.name.startsWith('.')) continue;
  const from = path.join(photos, lot.name);
  const staticLot = path.join(assets, 'auction-photos', lot.name);
  const metadataLot = path.join(packagedCatalogue, lot.name);
  fs.mkdirSync(staticLot, { recursive: true });
  fs.mkdirSync(metadataLot, { recursive: true });
  for (const file of fs.readdirSync(from, { withFileTypes: true })) {
    if (!file.isFile()) continue;
    const original = path.join(from, file.name);
    const metadata = path.join(metadataLot, file.name);
    if (file.name === 'item.json') fs.copyFileSync(original, metadata);
    if (images.has(path.extname(file.name).toLowerCase())) {
      fs.copyFileSync(original, path.join(staticLot, file.name));
      fs.writeFileSync(metadata, '');
    }
  }
}

const computeTarget = { kind: 'Compute', src: 'default' };
const manifest = {
  version: 1,
  framework: { name: 'react', version: '19.1.0' },
  computeResources: [{ name: 'default', entrypoint: 'server.js', runtime: 'nodejs22.x' }],
  routes: [
    { path: '/api/auction/*', target: computeTarget },
    { path: '/auction-photos/*', target: { kind: 'Static' } },
    { path: '/*.*', target: { kind: 'Static' } },
    { path: '/*', target: computeTarget },
  ],
};
fs.writeFileSync(path.join(output, 'deploy-manifest.json'), JSON.stringify(manifest, null, 2));
fs.writeFileSync(path.join(compute, 'auction-hosting.json'), JSON.stringify({
  region: 'us-east-2',
  table: 'victor-moving-auction',
  secret: branch === 'main' ? 'victor-moving-auction/auctioneer' : 'victor-moving-auction/preview-auctioneer',
  auctionId: branch,
}));
