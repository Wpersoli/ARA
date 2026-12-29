const fs = require('node:fs');
const path = require('node:path');
const root = __dirname;
const output = path.join(root, 'dist');
if (path.dirname(path.resolve(output)) !== path.resolve(root)) throw new Error('Diretório de saída inválido');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(path.join(output, 'assets'), { recursive: true });
for (const file of ['index.html', 'painel.html', 'cadastro.html', 'cadastro.js', 'perfil.html', 'perfil.js', 'auth-modal.js', 'auth-modal.css', 'home.css', 'hero-responsive.css', 'home.js', 'styles.css', 'app.js', 'brand-icon.svg']) fs.copyFileSync(path.join(root, file), path.join(output, file));
for (const file of fs.readdirSync(path.join(root, 'assets'))) if ((file.endsWith('.png') || file.endsWith('.jpg'))) fs.copyFileSync(path.join(root, 'assets', file), path.join(output, 'assets', file));
console.log('ARA: arquivos públicos preparados em dist/');

