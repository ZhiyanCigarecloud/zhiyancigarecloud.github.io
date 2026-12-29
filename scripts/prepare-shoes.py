"""Build the standalone shoe page's CSS and fonts locally."""
from pathlib import Path
from shutil import copyfile
from subprocess import run
from fontTools import subset
from fontTools.ttLib import TTFont

project = Path('static/projects/running-shoes')
dest = project / 'local'
dest.mkdir(exist_ok=True)
fonts = Path('node_modules/@fontsource-variable')
copyfile(fonts/'inter/files/inter-latin-wght-normal.woff2', dest/'inter.woff2')
for family in ('inter', 'noto-sans-sc'):
    copyfile(fonts/family/'LICENSE', dest/(family+'-LICENSE.txt'))

text = ''.join((project/file).read_text(encoding='utf-8') for file in ('index.html','catalog.js'))
with TTFont(fonts/'noto-sans-sc/files/noto-sans-sc-chinese-simplified-wght-normal.woff2') as font:
    subsetter = subset.Subsetter()
    subsetter.populate(text=text)
    subsetter.subset(font)
    font.save(dest/'noto.woff2')
run(['node','node_modules/tailwindcss/lib/cli.js','-c','scripts/shoes.config.cjs',
     '-i','scripts/shoes.css','-o',str(dest/'style.css'),'--minify'],check=True)
