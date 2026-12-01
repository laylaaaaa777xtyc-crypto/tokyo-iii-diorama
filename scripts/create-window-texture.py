from pathlib import Path
from PIL import Image, ImageDraw
import random
root=Path(__file__).resolve().parents[1]
for style in ['office','ribbon']:
    rng=random.Random(19951004+(17 if style=='ribbon' else 0))
    im=Image.new('RGBA',(256,256),(0,0,0,255)); d=ImageDraw.Draw(im)
    day=Image.new('RGB',(256,256),(255,255,255)); dd=ImageDraw.Draw(day)
    for row in range(8):
        # Timing belongs to the per-building/per-window shader, never a whole floor.
        for col in range(8):
            x,y=col*32,row*32
            left,right=(3,29) if style=='ribbon' else (5,27)
            bounds=(x+left,y+9,x+right,y+23)
            dd.rectangle(bounds,fill=(190,198,204))
            dd.line((x+16,y+9,x+16,y+23),fill=(230,233,235))
            tone=rng.choice([(245,249,255),(245,249,255),(255,247,230)]) if style=='office' else (234,242,255)
            d.rectangle(bounds,fill=(*tone,255))
            d.line((x+16,y+9,x+16,y+23),fill=tuple(int(v*.58) for v in tone)+(255,),width=1)
    suffix='' if style=='office' else '-ribbon'
    im.save(root/f'public/textures/facade{suffix}-emissive.png')
    day.save(root/f'public/textures/facade{suffix}-day.png')
print('Created white walls and window-only emission masks; individual ignition is scheduled in the shader')
