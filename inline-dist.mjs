// Inline CSS+JS hasil Vite ke dist/index.html.
// Alasan: WebView Android memuat game dari file:///android_asset/.
// Script module / stylesheet crossorigin dari file:// diblokir CORS
// (origin null) -> layar polos tanpa styling. Satu HTML mandiri
// dengan script klasik menghindari masalah itu di semua WebView.
import fs from 'fs';
import path from 'path';

const dist = path.resolve('dist');
const indexPath = path.join(dist, 'index.html');
let html = fs.readFileSync(indexPath, 'utf8');

function cssFallbacks(css) {
  return css
    .replace(/backdrop-filter:([^;}]+)/g, '-webkit-backdrop-filter:$1;backdrop-filter:$1')
    .replace(/inset:0(?=[;}])/g, 'top:0;right:0;bottom:0;left:0;inset:0')
    .replace(/inset:-10%(?=[;}])/g, 'top:-10%;right:-10%;bottom:-10%;left:-10%;inset:-10%');
}

// Inline stylesheet
html = html.replace(/<link[^>]+rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (m, href) => {
  const file = path.join(dist, href.replace(/^\.\//, ''));
  const css = cssFallbacks(fs.readFileSync(file, 'utf8'));
  return '<style>\n' + css.replace(/<\/style/gi, '<\\/style') + '\n</style>';
});

// Inline script bundle sebagai script klasik (bukan module), dipindah ke
// akhir body: script module asli bersifat deferred, script klasik inline
// di head akan jalan sebelum DOM siap dan gagal.
let bundleJs = null;
html = html.replace(/<script[^>]+src="([^"]+)"[^>]*><\/script>/g, (m, src) => {
  const file = path.join(dist, src.replace(/^\.\//, ''));
  bundleJs = fs.readFileSync(file, 'utf8').replace(/<\/script/gi, '<\\/script');
  return '';
});
if (!bundleJs) throw new Error('Bundle JS tidak ditemukan di dist/index.html');
html = html.replace('</body>', () => '<script>\n' + bundleJs + '\n</script>\n</body>');

if (/type="module"/.test(html)) throw new Error('Masih ada script module di dist/index.html');
if (/<link[^>]+stylesheet/.test(html)) throw new Error('Masih ada stylesheet eksternal di dist/index.html');
if (/<script[^>]+src=/.test(html)) throw new Error('Masih ada script eksternal di dist/index.html');

fs.writeFileSync(indexPath, html);
// Hapus hanya bundle JS/CSS Vite; pertahankan public/assets (tekstur/audio/art)
// yang dimuat via <img>/Audio dari file:// (aman, bukan module/fetch CORS).
for (const f of fs.readdirSync(path.join(dist,'assets'))) {
  if (/\.(js|css)$/.test(f)) fs.rmSync(path.join(dist,'assets',f),{force:true});
}
console.log('inlined dist/index.html:', html.length, 'bytes');
