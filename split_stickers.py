"""Run once from any folder with Pillow, numpy and opencv-python installed."""
from pathlib import Path
from PIL import Image, ImageOps
import numpy as np
import json
import cv2
root=Path(__file__).resolve().parent
assets=root/'assets'
sources=sorted(p for p in (assets/'raw').glob('*/*') if p.suffix.lower() in {'.jpg','.jpeg','.png','.webp'})

def load(p):
    with Image.open(p) as src:
        return ImageOps.exif_transpose(src).convert('RGBA')

# Sheet coordinates on a 294 by 201 reference grid, independent of export size.
# Nonrectangular cuts follow the whitespace between adjacent watercolours.
sheets={
'celebrity_pink_sheet1':('pink',[
(61,83,118,70,124,106,66,114),(71,114,117,114,117,164,99,170,96,182,88,182,83,169,70,151),
(144,69,174,75,192,145,164,145,154,107),(163,37,224,37,222,85,216,146,202,146,195,100,182,93,163,68),
(217,78,250,125),(223,130,271,130,266,163,254,177,233,178,222,165),
(118,128,164,128,164,167,147,177,129,175,117,154),(115,36,125,14,175,11,177,37),
(79,29,99,21,112,27,109,67,80,67),(119,45,149,72)]),
'celebrity_pink_sheet2':('ballet',[
(3,3,98,85),(99,6,164,74),(166,9,224,83),(227,13,277,61),(217,62,290,136),
(6,83,63,137),(66,75,135,138),(135,69,173,113),(7,139,75,186),(117,134,143,125,166,132,165,177,122,177),(219,131,286,197),
(164,112,196,89,220,146,181,163)]),
'well spaced':('journal',[
(6,6,67,83),(67,11,111,72),(112,13,165,76),(168,10,223,86),(227,4,290,76),
(61,73,116,113),(114,78,167,131),(169,83,214,155),(214,78,252,125),
(14,121,69,186),(66,113,113,149),(114,132,164,194),(216,126,287,195),(68,150,104,192)]),
'collection of vintage botanical':('botanical',[
(14,17,106,6,94,111,71,135,21,117),(102,13,189,13,162,112,133,126,103,104),
(202,18,276,17,270,75,237,129,209,121),(17,133,87,183),(118,161,124,156,131,155,132,150,131,144,134,143,134,137,140,137,146,137,150,139,158,139,159,144,162,145,165,149,166,152,174,155,173,178,158,178,155,175,148,177,140,177,118,178),(202,132,269,184)]),
'sticker sheet, collection of small':('desk',[
(5,4,99,87),(100,5,199,104),(200,3,292,102),(3,107,41,88,79,118,98,160,62,196,4,167),(104,106,199,198),(201,102,285,194)]),
'sticker sheet, collection of vintage bookish':('books',[
(8,10,102,85),(105,7,210,7,211,103,112,95),(211,8,287,95),
(13,90,69,193),(67,98,87,123),(98,109,196,195),(208,124,286,192),(216,99,251,124)]),
'sticker sheet, collection of vintage decorative':('stationery',[
(6,5,91,104),(95,14,203,10,190,79,210,110,81,110,104,75),
(201,9,285,9,286,114,228,114,211,73),(10,113,76,194),(106,112,191,195),(198,118,288,194)]),
'hogwarts_sheet (2)':('magic',[
(8,3,105,3,105,72,88,97,9,97),(125,16,163,16,162,79,156,89,126,87),(206,24,293,24,293,83,260,85,252,114,227,109,227,84,209,62),
(7,94,106,194),(105,101,192,101,192,195,105,195),(193,116,290,116,290,195,193,195)]),
'hogwarts_sheet':('express',[
(11,13,98,86),(101,5,188,97),(197,0,292,0,292,104,197,104),(4,84,43,146),(55,98,98,98,98,189,26,189,26,146,45,138,55,117),
(103,108,197,197),(204,102,286,193)]),
'masterworks_frames_sheet':('mini_frame',[(8,5,94,96),(99,5,191,96),(194,5,286,96),(9,99,95,196),(101,99,192,196),(201,99,287,196)]),
'masterworks_props_sheet':('gallery',[
(9,5,88,86),(14,89,80,194),(87,74,124,74,124,111,114,112,114,137,87,136),
(109,2,213,2,219,146,179,146,175,114,127,114,124,74,109,70),(225,16,284,126),(115,115,175,194),(174,153,211,193),(220,128,278,190)])
}
banners={'landscape composition, horizontal view, cozy':'library','landscape composition, horizontal view, vintage':'salon','still life, antique':'writing_desk','still life, cozy':'reading_nook','stone fountain':'pond'}
out=assets/'stickers'
out.mkdir(parents=True,exist_ok=True)
items=[]
def save(im,path,kind):
    path.parent.mkdir(parents=True,exist_ok=True)
    im.save(path,compress_level=6)
    items.append(dict(kind=kind,group=group,file=path.name,path=path.relative_to(root).as_posix(),width=im.width,height=im.height,source=p.relative_to(root).as_posix()))

def clear(im,center=False):
    rgba=np.array(im)
    rgb=rgba[:,:,:3]
    y,x=rgb.shape[:2]
    # Flood only background-like pixels. Working in a mask avoids a colour
    # gradient walking into the pale petals or gilding.
    samples=rgb[::4,::4][rgba[::4,::4,3]>0]
    bg=np.percentile(samples,92,axis=0)
    diff=np.abs(rgb.astype(np.float32)-bg)
    white=(diff.max(axis=2)<(24 if center else 20)) & (rgb.min(axis=2)>211)
    mask=np.where(white | (rgba[:,:,3]<10),255,0).astype('uint8')
    for seed in [(0,0),(x-1,0),(0,y-1),(x-1,y-1)]+([(x//2,y//2)] if center else []):
        if mask[seed[1],seed[0]]==255:cv2.floodFill(mask,None,seed,128)
    alpha=np.where(mask==128,0,rgba[:,:,3]).astype('uint8')
    n,labels,stats,_=cv2.connectedComponentsWithStats((alpha>0).astype('uint8'))
    keep=stats[:,4]>=max(12,x*y*.00016)
    if not center and n>1:
        # Suppress disconnected remnants across the boundary of a neighbouring motif.
        keep &= stats[:,4] >= stats[1:,4].max()*.055
    keep[0]=False
    alpha[~keep[labels]]=0
    rgba[:,:,3]=cv2.GaussianBlur(alpha,(5,5),.85)
    return Image.fromarray(rgba)

def lotus(src):
    # Isolate the blossom and two pads. The ribbon and neighbouring stems
    # touch the pads, so flood fill alone cannot separate them.
    outline = [
        (178,179),(178,172),(188,168),(195,158),(203,155),(197,136),
        (198,127),(204,128),(233,150),(223,121),(224,108),(231,108),
        (262,135),(272,110),(281,102),(289,105),(300,130),(315,114),
        (329,109),(335,112),(335,131),(352,118),(357,120),(356,129),
        (366,122),(367,130),(360,153),(382,145),(390,147),(385,159),
        (411,166),(434,188),(440,199),(432,211),(410,221),(364,230),
        (386,236),(402,248),(409,265),(406,275),(389,287),(365,294),
        (329,298),(292,289),(311,309),(301,313),(254,311),(221,305),
        (200,296),(186,283),(181,269),(184,255),(191,249),(184,247),
        (213,220),(197,213),(183,201),(178,190)]
    sx, sy = src.width/2352, src.height/1608
    points = np.array(outline) + (880,1000)
    origin = np.floor(points.min(axis=0)*(sx,sy)).astype(int)-3
    end = np.ceil(points.max(axis=0)*(sx,sy)).astype(int)+3
    crop = src.crop((*origin,*end))
    mask = np.zeros((crop.height*4,crop.width*4), np.uint8)
    cv2.fillPoly(mask,[np.rint((points*(sx,sy)-origin)*4).astype(np.int32)],255)
    crop.putalpha(Image.fromarray(mask).resize(crop.size,Image.Resampling.LANCZOS))
    crop = clear(crop)
    return ImageOps.expand(crop.crop(crop.getbbox()),2,fill=(0,0,0,0))

def cut(src,bounds,name):
    coords=np.array(bounds).reshape(-1,2)
    if len(coords)==2:
        (x,y),(r,b)=coords
        coords=np.array([(x,y),(r,y),(r,b),(x,b)])
    coords=np.rint(coords*[src.width/294,src.height/201]).astype(np.int32)
    x,y,w,h=cv2.boundingRect(coords)
    piece=src.crop((x,y,x+w,y+h))
    poly=cv2.fillPoly(np.zeros((h,w),np.uint8),[coords-[x,y]],255)
    a=np.array(piece)
    a[poly==0]=[255,255,255,0]
    piece=clear(ImageOps.expand(Image.fromarray(a),2,fill=(255,255,255,0)))
    box=piece.getbbox()
    if not box:raise ValueError(name)
    piece=piece.crop(box)
    piece.thumbnail((292,292),Image.Resampling.LANCZOS)
    save(ImageOps.expand(piece,10,fill=(0,0,0,0)),out/group/(name+'.png'),'sticker')

for p in sources:
    group=p.parent.name
    im=load(p)
    stem=p.stem
    spec=next((v for k,v in sheets.items() if stem==k or ((k=="well spaced" or len(k)>15) and stem.startswith(k))),None)
    if stem=='masterworks_frame_main':
        frame=clear(im,True)
        assert max(frame.size)>=1000 and frame.getpixel((frame.width//2,frame.height//2))[3]==0
        save(frame,assets/'frames'/(stem+'.png'),'frame')
    elif stem=='hogwarts_crests_sheet':
        # Source order: lion, badger, eagle, snake. Trim sheet dividers only.
        w,h=im.width//2,im.height//2
        for i,house in enumerate(['gryffindor','hufflepuff','ravenclaw','slytherin']):
            x,y=(i%2)*w,(i//2)*h
            shield=im.crop((x+14,y+14,x+w-14,y+h-14))
            if min(shield.getpixel((0,0))[:3])>220:shield=clear(shield)
            save(shield,assets/'crests'/(house+'.png'),'crest')
    elif spec:
        prefix,boxes=spec
        for i,box in enumerate(boxes,1):
            name='lotus_logo' if prefix=='botanical' and i==5 else f'{prefix}_{i:02d}'
            if name=='lotus_logo':
                save(lotus(im),out/group/'lotus_logo.png','sticker')
            else:
                cut(im,box,name)
    else:
        name=next((v for k,v in banners.items() if stem.startswith(k)),stem)
        if im.width>1600:im=im.resize((1600,round(im.height*1600/im.width)),Image.Resampling.LANCZOS)
        save(im,assets/'banners'/group/(name+'.png'),'banner')

(out/'manifest.json').write_text(json.dumps(items,ensure_ascii=False,indent=2),encoding='utf8')
html='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>磕研人士 · 素材目录</title>
<style>body{background:#fffef8;color:#203f29;margin:4%;font:15px/1.6 system-ui}h1,h2{font-family:serif}main{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}a{color:inherit;text-decoration:none;overflow-wrap:anywhere}img{display:block;width:100%;height:165px;object-fit:contain;background:repeating-conic-gradient(#eee 0 25%,white 0 50%) 0 0/16px 16px;border-radius:10px}img:hover{background:#403027}small{display:block}</style><h1>磕研人士 · 素材目录</h1>'''
for folder,title in [('common','通用'),('masterworks','殿堂级'),('hogwarts','霍格沃茨特快'),('celebrity','真人区')]:
    groupitems=[i for i in items if i['group']==folder]
    html+=f'<h2>{title} · {len(groupitems)}</h2><main>'
    for i in groupitems:
        url='../../'+i['path']
        html+=f'<a href="{url}"><img src="{url}" alt="{i["file"]}">{i["file"]}<small>{i["width"]} × {i["height"]}</small></a>'
    html+='</main>'
(out/'preview.html').write_text(html+'</html>',encoding='utf8')
print(len(sources),'originals;',len(items),'outputs')

