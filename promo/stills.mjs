/** Run from promo with node stills.mjs after npm ci. */
import { createCanvas, GlobalFonts, loadImage, Path2D } from '@napi-rs/canvas'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const root = fileURLToPath(new URL('../', import.meta.url))
const out = root + '.github/assets/'
mkdirSync(out, { recursive: true })
const write = (canvas, name) => writeFileSync(out + name + '.png', canvas.toBuffer('image/png'))
const launcher = readFileSync(root + 'android/app/src/main/res/drawable/impulse.xml', 'utf8')
const mark = createCanvas(512,512)
const pen = mark.getContext('2d')
pen.scale(512/48,512/48)
for (const [, attr, color, path] of launcher.matchAll(/<path android:(fill|stroke)Color="(.*?)".*?pathData="(.*?)"/g)) {
  pen.lineWidth = 1.8
  pen.lineCap = 'round'
  pen.fillStyle = pen.strokeStyle = color
  pen[attr](new Path2D(path))
}
write(mark, 'mark')

GlobalFonts.registerFromPath(root+'assets/GoogleSans.ttf','Impulse Sans')
const home = await loadImage(root+'docs/android-home.png')
const filters = await loadImage(root+'docs/android-filters.png')
const ink='#0f392f', green='#006b50', mint='#c0f2dc', sun='#ffbc3a'
let canvas, ctx
function artboard(w,h,color) {
  canvas = createCanvas(w,h)
  ctx = canvas.getContext('2d')
  ctx.fillStyle = color
  ctx.fillRect(0,0,w,h)
  ctx.imageSmoothingQuality = 'high'
}
function label(str,x,y,size,color,weight=700,align='left') {
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.font = weight+' '+size+'px "Impulse Sans"'
  ctx.fillText(str,x,y)
}
function round(x,y,w,h,r,color) {
  ctx.beginPath()
  ctx.roundRect(x,y,w,h,r)
  ctx.fillStyle = color
  ctx.fill()
}
function phone(screen,x,y,w,angle=0) {
  const h=w*screen.height/screen.width, edge=w*.027
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  const r=w*.126
  ctx.shadowBlur=w*.09
  ctx.shadowColor='#00302928'
  ctx.shadowOffsetY=w*.052
  round(-edge,-edge,w+2*edge,h+2*edge,r+edge,'#0a241f')
  ctx.shadowColor='transparent'
  round(0,0,w,h,r,'#f4f9f5')
  ctx.clip()
  ctx.drawImage(screen,0,0,w,h)
  round(w*.48,w*.042,w*.04,w*.04,w*.02,'#0a241f')
  ctx.restore()
}
function spark(x,y,size,color) {
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(size,size)
  ctx.fillStyle=color
  ctx.fill(new Path2D('M0 -1 Q.1 -.1 .8 0 Q.1 .1 0 1 Q-.1 .1 -.8 0 Q-.1 -.1 0 -1'))
  ctx.restore()
}
artboard(1280,640,'#e4f9ee')
ctx.drawImage(mark,67,134,64,64)
label('Impulse Social',144,180,39,ink)
label('Keep the chats.',65,312,74,ink)
label('Skip the scroll.',65,392,74,green)
label('Open source  ·  Android & Windows',69,480,28,ink,500)
phone(home,674,50,250)
phone(filters,958,111,266)
spark(1174,62,32,sun)
spark(1139,85,14,green)
write(canvas,'social-preview')

function portrait({bg, fg, text, sub, screen, accent, flip}) {
  artboard(1080,1350,bg)
  ctx.drawImage(mark,351,64,76,76)
  label('Impulse Social',441,119,44,fg)
  label(text,540,258,88,fg,700,'center')
  label(sub,540,335,39,fg,500,'center')
  const x = flip ? 0 : 1080
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5
    round(x+322*Math.cos(a)-200,1090+322*Math.sin(a)-200,400,400,200,accent)
  }
  round(x-355,1090-355,710,710,355,accent)
  spark(flip?926:154,579,73,accent)
  spark(flip?856:224,505,28,accent)
  phone(screen,flip?260:300,406,520,flip?-.04:.04)
}
portrait({bg:mint, fg:ink, text:'Straight to the inbox.', sub:'Open your messages without the home feed.', screen:home, accent:green, flip:false})
write(canvas,'spaces')
portrait({bg:ink, fg:'#effff5', text:'Your call on Shorts.', sub:'Choose what to hide on each site.', screen:filters, accent:sun, flip:true})
write(canvas,'filters')
