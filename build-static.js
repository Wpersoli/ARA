const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const output = path.join(root, 'dist');
if (path.dirname(path.resolve(output)) !== path.resolve(root)) throw new Error('Diretório de saída inválido');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(path.join(output, 'assets'), { recursive: true });
const publicFiles = ['home-loader.js', 'home-loader.css', 'index.html', 'painel.html', 'cadastro.html', 'cadastro.js', 'perfil.html', 'perfil.js', 'auth-modal.js', 'auth-modal.css', 'home.css', 'landing-layout.css', 'hero-responsive.css', 'home.js', 'home-effects.js', 'home-effects.css', 'whatsapp-theme.css', 'aha-brand.css', 'banner-hero.css', 'chat-demo.js', 'chat-demo.css', 'assistant-knowledge.js', 'site-assistant.js', 'site-assistant.css', 'styles.css', 'app.js', 'google-auth.js', 'supabase-vendor.min.js', 'panel-nav.js', 'brand-icon.svg'];
const usedAssets = new Set();
for (const file of publicFiles) {
  const source = path.join(root, file);
  const content = fs.readFileSync(source, 'utf8');
  for (const match of content.matchAll(/\/assets\/([\w.-]+\.(?:png|jpe?g|webp|svg))/gi)) usedAssets.add(match[1]);
  fs.copyFileSync(source, path.join(output, file));
}
for (const file of usedAssets) fs.copyFileSync(path.join(root, 'assets', file), path.join(output, 'assets', file));
console.log(`A-HA.: ${publicFiles.length} arquivos e ${usedAssets.size} imagens em dist/`);
