"""Makes the TV's wallpaper from the photo and the preview's wallpaper controls, so the box draws one ready picture.

in : ../mockup/assets/backgrounds/le-morne.jpg and wall-adjust.json (the values from the preview's "Copy values")
out: res/drawable-nodpi/wall_morne.jpg, 1920x1080
Same sums as showWall() in app.js and .wallpaper in style.css: place, contrast, colour, blur, darken, shades.
Usage: python make-wall.py
"""
import json, subprocess
from pathlib import Path
import numpy as np

HERE = Path(__file__).resolve().parent
SRC = HERE.parent / 'mockup/assets/backgrounds/le-morne.jpg'
OUT = HERE / 'res/drawable-nodpi/wall_morne.jpg'
a = json.loads((HERE / 'wall-adjust.json').read_text())
iw, ih = map(int, subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', str(SRC)], text=True).split(','))
k = max(1920 / iw, 1080 / ih) * a['zoom']
w, h = 1920 / k, 1080 / k                                     # the part of the photo that shows
x, y = (iw - w) * a['x'] / 100, (ih - h) * a['y'] / 100
chain = f'crop={w:.3f}:{h:.3f}:{x:.3f}:{y:.3f},scale=1920:1080:flags=lanczos,format=rgb24'
raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(SRC), '-vf', chain, '-f', 'rawvideo', '-'])
v = np.frombuffer(raw, np.uint8).reshape(1080, 1920, 3) / 255
v = np.clip((v - .5) * a['contrast'] + .5, 0, 1)
grey = v @ [.213, .715, .072]
v = np.clip(grey[..., None] + (v - grey[..., None]) * a['colour'], 0, 1)
if a['blur']:
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '1920x1080', '-i', '-', '-vf', f"format=gbrp,gblur=sigma={a['blur']}:steps=3,format=rgb24", '-f', 'rawvideo', '-'],
                         input=(v * 255).round().astype(np.uint8).tobytes(), stdout=subprocess.PIPE, check=True).stdout
    v = np.frombuffer(raw, np.uint8).reshape(1080, 1920, 3) / 255
p = (np.arange(1080) + .5) / 1080
shade = (1 - a['dim']) * (1 - a['top'] * np.clip(1 - p / .45, 0, 1)) * (1 - a['bottom'] * np.clip((p - .45) / .55, 0, 1))
v = v * shade[:, None, None]
v += np.random.default_rng(1).uniform(-.5, .5, v.shape) / 255   # keeps the shades free of bands
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '1920x1080', '-i', '-', '-q:v', '3', '-pix_fmt', 'yuvj420p', str(OUT)],
               input=(np.clip(v, 0, 1) * 255).round().astype(np.uint8).tobytes(), check=True)
print(OUT.name, OUT.stat().st_size // 1024, 'KB')
