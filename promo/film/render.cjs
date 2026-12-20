// Run npm ci and npm run film from promo/ with an FFmpeg build supporting libwebp_anim.
const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas');
const { writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

process.chdir(join(__dirname, '../..'));
const dir = '.github/assets/';
if (!GlobalFonts.registerFromPath('assets/GoogleSans.ttf', 'ImpulseSans')) throw Error('Missing font');
const dark = '#103B30', green = '#006C52', mint = '#BFF1DB', cream = '#F3FAF4', gold = '#FFBE42';
const scenes = [
  { bg: cream, accent: mint, fg: dark, lines: ['Keep the chats.', 'Skip the scroll.'],
    sub: 'Open messages and subscriptions directly.' },
  { bg: mint, accent: green, fg: dark, lines: ['Pick what', 'stays visible.'],
    sub: 'Set filters separately for each site.' },
  { bg: dark, accent: '#005C49', fg: cream, lines: ['Shorts off.', 'Subscriptions on.'],
    sub: 'Filters run on your device.' }
];
const beat = 3.5;
const ease = t => 1 - (1 - Math.min(1, Math.max(0, t))) ** 4;
function render(ctx, assets, i, time, portrait) {
  const {bg, accent, fg, lines, sub} = scenes[i];
  const W = portrait ? 1080 : 1600, H = portrait ? 1920 : 900;
  const t = i ? time : 1 + time;
  const center = portrait ? 540 : 1180, middle = portrait ? 1290 : 450;
  const left = portrait ? 540 : 90;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  function label(value, x, y, size, weight, color, max) {
    ctx.font = weight + ' ' + size + 'px ImpulseSans';
    ctx.letterSpacing = -(weight > 600 ? .025 : .01) * size + 'px';
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, max);
  }
  // The flower echoes the launcher mark, with a rotating ring of rounded petals.
  ctx.save();
  ctx.translate(center, middle);
  ctx.rotate(.15 * ease(t / .95) + i * .25);
  const r = (portrait ? 560 : 350) * (.7 + .3 * ease(t / .8));
  ctx.fillStyle = accent;
  for (let n = 0; n < 10; n++) {
    ctx.rotate(Math.PI / 5);
    ctx.beginPath();
    ctx.arc(0, -.69 * r, .37 * r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, .6 * r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  function phone(img, x, y, w, angle) {
    const h = w * img.height / img.width;
    ctx.save();
    ctx.translate(x, y + (1 - ease(t / .8)) * 180);
    ctx.rotate(angle + (1 - ease(t / .8)) * .07);
    ctx.fillStyle = '#0A201C';
    ctx.shadowColor = '#051F1855';
    ctx.shadowOffsetY = 20;
    ctx.shadowBlur = 35;
    const box = pad => {
      ctx.beginPath();
      ctx.roundRect(-w/2-pad, -h/2-pad, w+pad*2, h+pad*2, w*.105+pad);
    };
    box(w*.024);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    box(0);
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, -w/2, -h/2, w, h);
    ctx.restore();
  }
  if (!i) {
    phone(assets.filters, center + (portrait ? 222 : 157), middle + 22, portrait ? 410 : 294, .105);
    phone(assets.home, center - (portrait ? 198 : 142), middle - 12, portrait ? 475 : 335, -.08);
  } else if (i === 1) {
    const width = portrait ? 805 : 615;
    const y = middle - width * (.145 + .11 * ease((t - .55) / 1.65));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, portrait ? 694 : 0, W, H);
    ctx.clip();
    phone(assets.filters, center, y, width, 0);
    ctx.restore();
  } else {
    phone(assets.shorts, center, middle - (portrait ? 28 : 0), portrait ? 488 : 353, 0);
  }
  ctx.save();
  ctx.textAlign = portrait ? 'center' : 'left';
  const top = portrait ? 140 : 232;
  const sx = portrait ? 309 : left;
  ctx.drawImage(assets.mark, sx, top - 59, 74, 74);
  ctx.textAlign = 'left';
  label('Impulse Social', sx + 89, top-4, 54, 700, fg, 370);
  ctx.textAlign = portrait ? 'center' : 'left';
  const titleY = portrait ? 330 : 393;
  lines.forEach((value, n) => {
    ctx.save();
    ctx.globalAlpha = ease((t - n * .09) / .56);
    label(value, left, titleY + n * (portrait ? 118 : 102) + (1-ctx.globalAlpha)*49,
      (portrait ? 123 : 100) - (i === 2 ? 11 : 0), 800,
      n === 0 ? fg : i === 2 ? gold : green, portrait ? 965 : 744);
    ctx.restore();
  });
  ctx.globalAlpha = ease((t - .16) / .6);
  label(sub, left, portrait ? 545 : 583, portrait ? 44 : 35, 500, fg, portrait ? 952 : 708);
  if (i === 2) {
    label('github.com/ahnafnafee/impulse-social', left, portrait ? 620 : 695,
      portrait ? 40 : 31, 600, mint, portrait ? 940 : 735);
  }
  ctx.restore();
}

async function film(assets, name, w, h, fps) {
  const portrait = h > w, animation = name.endsWith('.webp');
  const encoder = animation
    ? ['-c:v','libwebp_anim','-quality','78','-compression_level','3','-loop','0']
    : ['-c:v','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart'];
  const proc = spawn('ffmpeg', ['-v','error','-y','-f','rawvideo','-pix_fmt','rgba','-s',
    w+'x'+h,'-r',String(fps),'-i','-',...encoder,dir+name], {stdio:['pipe','inherit','inherit']});
  const closing = once(proc,'close');
  const canvas = createCanvas(w,h), ctx = canvas.getContext('2d');
  ctx.scale(w/(portrait ? 1080 : 1600), h/(portrait ? 1920 : 900));
  for (let i=0; i<3; i++) {
    let data;
    for (let frame=0; frame<beat*fps; frame++) {
      const time = frame/fps;
      if (time <= [0,2.25,1][i]) {
        render(ctx,assets,i,time,portrait);
        data = canvas.data();
        if (!portrait && !animation && !i) writeFileSync(dir+'trailer-poster.webp',canvas.toBuffer('image/webp',92));
      }
      if (!proc.stdin.write(data)) await once(proc.stdin,'drain');
    }
  }
  proc.stdin.end();
  if ((await closing)[0] !== 0) throw Error(name);
  console.log(name);
}
async function main() {
  const assets = {
    mark: await loadImage(dir+'mark.png'),
    home: await loadImage('docs/android-home.png'),
    filters: await loadImage('docs/android-filters.png'),
    shorts: await loadImage('promo/film/shorts.png')
  };
  if (process.argv.includes('--sample')) {
    for (const p of [false,true]) {
      const canvas = createCanvas(p ? 1134 : 1680, p ? 672 : 315);
      const ctx = canvas.getContext('2d');
      ctx.scale(.35,.35);
      for (let i=0;i<3;i++) {
        ctx.save();
        ctx.beginPath(); ctx.rect(0,0,p?1080:1600,p?1920:900); ctx.clip();
        render(ctx,assets,i,3,p);
        ctx.restore(); ctx.translate(p?1080:1600,0);
      }
      writeFileSync('target/film-'+p+'.png',canvas.toBuffer('image/png'));
    }
    return;
  }
  await film(assets, 'impulse-demo.mp4',1600,900,30);
  await film(assets, 'impulse-story.mp4',1080,1920,30);
  await film(assets, 'impulse-preview.webp',960,540,14);
}
main().catch(err=>{ console.error(err); process.exit(1); });
