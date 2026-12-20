#!/usr/bin/env python3
# Gera as figurinhas recortadas do site (web/img/stickers). Uso: python3 tools/site/stickers.py /tmp/out
# e depois converta para webp como em build (ver commit). Arte: laço oficial + Fraunces, sem IA.
# Figurinhas recortadas (die-cut): laço oficial + palavra em Fraunces, contorno branco e sombra.
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
import sys
F='/home/user/dc/web/fonts/Fraunces-600.ttf'
SYM=Image.open('/home/user/dc/web/brand/symbol.png').convert('RGBA')
OUT=sys.argv[1]
RED=(204,64,85); ROSE=(223,113,143); PINK=(236,161,183); INK=(53,42,48); DEEP=(176,52,73)
def grad(size, c1, c2):
    w,h=size; g=Image.new('RGB',(w,h)); d=ImageDraw.Draw(g)
    for x in range(w):
        t=x/max(1,w-1); d.line([(x,0),(x,h)],fill=tuple(int(a+(b-a)*t) for a,b in zip(c1,c2)))
    return g
def dilate(a, r):
    # contorno macio: dilata em 1/2 da escala e suaviza bem a borda ao voltar
    q=a.resize((a.width//2,a.height//2),Image.BILINEAR).filter(ImageFilter.GaussianBlur(r/2)).point(lambda v:255 if v>5 else 0)
    q=q.filter(ImageFilter.GaussianBlur(5)).point(lambda v:255 if v>128 else 0).filter(ImageFilter.GaussianBlur(1.5))
    q=q.resize(a.size,Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.6))
    return q.point(lambda v:0 if v<96 else (255 if v>160 else int((v-96)*255/64)))
def sticker(lines, fill, symw=230, fs=112, accent=None):
    font=ImageFont.truetype(F,fs)
    tmp=ImageDraw.Draw(Image.new('L',(1,1)))
    widths=[tmp.textlength(l,font=font) for l in lines]; lh=int(fs*1.02)
    W=int(max(max(widths),symw))+300; H=int(symw*307/720)+len(lines)*lh+300
    art=Image.new('RGBA',(W,H),(0,0,0,0))
    sym=SYM.resize((symw,int(symw*307/720)),Image.LANCZOS)
    art.alpha_composite(sym,((W-symw)//2,150))
    y=150+sym.height-6
    mask=Image.new('L',(W,H),0); md=ImageDraw.Draw(mask)
    for l,w in zip(lines,widths):
        md.text(((W-w)/2,y),l,font=font,fill=255); y+=lh
    tex=grad((W,H),*fill) if isinstance(fill[0],tuple) else Image.new('RGB',(W,H),fill)
    art.paste(tex,(0,0),mask) if False else None
    t=Image.new('RGBA',(W,H),(0,0,0,0)); t.paste(tex,(0,0),mask); art.alpha_composite(t)
    if accent: accent(art, W, H)
    a=art.getchannel('A')
    outline=dilate(a,44)
    base=Image.new('RGBA',(W,H),(0,0,0,0))
    shadow=Image.new('RGBA',(W,H),(53,42,48,0)); shadow.putalpha(outline.filter(ImageFilter.GaussianBlur(14)).point(lambda v:int(v*.32)))
    base.alpha_composite(shadow,(0,10))
    white=Image.new('RGBA',(W,H),(255,255,255,255)); white.putalpha(outline)
    base.alpha_composite(white)
    # leve brilho na parte de cima do recorte
    hl=Image.new('RGBA',(W,H),(255,255,255,0)); hd=ImageDraw.Draw(hl)
    base.alpha_composite(art)
    bb=base.getbbox(); return base.crop((bb[0]-4,bb[1]-4,bb[2]+4,bb[3]+4))
def ss(draw_fn, W, H, art):
    big=Image.new('RGBA',(W*3,H*3),(0,0,0,0)); draw_fn(ImageDraw.Draw(big), 3)
    art.alpha_composite(big.resize((W,H),Image.LANCZOS))
def sparkle(cx, cy, r, col):
    def f(d, k):
        x,y,R=cx*k,cy*k,r*k; w=R*.28
        d.polygon([(x,y-R),(x+w,y-w),(x+R,y),(x+w,y+w),(x,y+R),(x-w,y+w),(x-R,y),(x-w,y-w)],fill=col)
    return f
def heart(cx, cy, r, col):
    def f(d, k):
        x,y,R=cx*k,cy*k,r*k
        d.ellipse((x-R,y-R*.9,x,y+R*.1),fill=col); d.ellipse((x,y-R*.9,x+R,y+R*.1),fill=col)
        d.polygon([(x-R*.96,y-R*.2),(x+R*.96,y-R*.2),(x,y+R*1.05)],fill=col)
    return f
def sun(cx, cy, r, col):
    def f(d, k):
        import math
        x,y,R=cx*k,cy*k,r*k
        d.ellipse((x-R*.55,y-R*.55,x+R*.55,y+R*.55),fill=col)
        for i in range(8):
            a=i*math.pi/4; d.line([(x+math.cos(a)*R*.78,y+math.sin(a)*R*.78),(x+math.cos(a)*R*1.12,y+math.sin(a)*R*1.12)],fill=col,width=int(R*.16))
    return f
def moon(cx, cy, r, col, bg=(0,0,0,0)):
    def f(d, k):
        x,y,R=cx*k,cy*k,r*k
        m=Image.new('L',(int(4*R),int(4*R)),0); md=ImageDraw.Draw(m)
        md.ellipse((R,R,3*R,3*R),fill=255); md.ellipse((R*1.7,R*.7,R*3.5,R*2.6),fill=0)
        layer=Image.new('RGBA',m.size,col); d._image.paste(layer,(int(x-2*R),int(y-2*R)),m)
    return f
def multi(*fs):
    def g(art, W, H):
        for fn in fs: ss(fn(W,H), W, H, art)
    return g
GOLD=(232,176,88)
S={
 'saudade':(['Saudade'],(RED,ROSE)),
 'te_amo':(['Te amo'],(DEEP,RED)),
 'bom_dia':(['Bom dia'],INK),
 'boa_noite':(['Boa noite'],(INK,(90,60,80))),
 'falta_pouco':(['Falta','pouco'],(RED,PINK)),
 'chegou':(['Cheguei','bem'],DEEP),
 'orgulho':(['Orgulho','de você'],(DEEP,ROSE)),
 'abraco':(['Abraço','apertado'],(RED,ROSE)),
}
ACC={
 'saudade': multi(lambda W,H: heart(W*.2,H*.38,16,PINK+(255,)), lambda W,H: heart(W*.8,H*.45,11,ROSE+(255,))),
 'te_amo': multi(lambda W,H: heart(W*.22,H*.32,18,RED+(255,)), lambda W,H: heart(W*.78,H*.36,13,PINK+(255,)), lambda W,H: heart(W*.82,H*.72,9,ROSE+(255,))),
 'bom_dia': multi(lambda W,H: sun(W*.24,H*.34,26,GOLD+(255,))),
 'boa_noite': multi(lambda W,H: moon(W*.22,H*.34,20,GOLD+(255,)), lambda W,H: sparkle(W*.8,H*.32,13,GOLD+(255,)), lambda W,H: sparkle(W*.84,H*.46,8,GOLD+(255,))),
 'falta_pouco': multi(lambda W,H: sparkle(W*.24,H*.38,15,ROSE+(255,)), lambda W,H: sparkle(W*.8,H*.4,11,PINK+(255,))),
 'chegou': multi(lambda W,H: sparkle(W*.76,H*.34,14,GOLD+(255,))),
 'orgulho': multi(lambda W,H: sparkle(W*.2,H*.36,16,GOLD+(255,)), lambda W,H: sparkle(W*.8,H*.32,12,GOLD+(255,)), lambda W,H: sparkle(W*.84,H*.48,7,GOLD+(255,))),
 'abraco': multi(lambda W,H: heart(W*.22,H*.32,13,PINK+(255,)), lambda W,H: heart(W*.84,H*.4,12,ROSE+(255,))),
}
SE={'saudade':['Missing','you'],'te_amo':['Love you'],'bom_dia':['Good','morning'],'boa_noite':['Good','night'],'falta_pouco':['Almost','there'],'chegou':['Got here','safe'],'orgulho':['So proud','of you'],'abraco':['Big hug']}
import os
os.makedirs(OUT,exist_ok=True)
for k,(lines,fill) in S.items():
    for lang,ls in [('pt',lines),('en',SE[k])]:
        im=sticker(ls,fill,accent=ACC[k])
        h=360; im=im.resize((round(im.width*h/im.height),h),Image.LANCZOS)
        im.save(f'{OUT}/{k}-{lang}.png')
print('ok')
