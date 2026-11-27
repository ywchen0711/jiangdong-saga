"""Brings in the AI-painted art made for Longmen Tactics (C:\\LongmenTactics, tools/ai_art.py and tools/ai_chibi.py)
for every general of this game who has a Character Gallery counterpart (C:\\CharacterGallery\\chars\\index.json):
the same id, or failing that the same Chinese name.

    C:/sdenv/Scripts/python tools/ai_art.py

    assets/ai/por/<id>.webp    the portrait, 240 x 280 (the 6:7 frame of the dialogue and Who's Who boxes), transparent
    assets/ai/map/<id>.webp    the painted figure: front, side and back side by side, 160 x 180 each, feet on the
                               bottom row; the side view faces LEFT, as painted (the battle rows of the paper doll
                               face left too; the map mirrors it to walk right)
    js/ai_art.js               AI_POR and AI_MAP: { id: version }, the version a hash of the picture for cache busting;
                               AI_TOP: { id: [top row of the front, side and back figure] } (a rider is cut at the hips)

Generals not painted yet (or with no gallery counterpart) are left out and keep their paper doll. Run it again
whenever new paintings arrive; pictures already made and not older than their painting are kept.
"""
import hashlib, json, os, re, sys
from PIL import Image

sys.dont_write_bytecode = True
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAC = 'C:/LongmenTactics'
GALLERY = 'C:/CharacterGallery/chars/index.json'
sys.path.insert(0, os.path.join(TAC, 'tools'))
import ai_chibi  # noqa: E402

ai_chibi.H, ai_chibi.MAXW = 176, 156
CW, CH = 160, 180
# a game id that should use a differently named gallery character: { game id: gallery id }
ALIAS = {}


def generals():
    """[(id, Chinese name)] of the famous generals, read from the table in js/generals.js"""
    src = open(os.path.join(ROOT, 'js', 'generals.js'), encoding='utf-8').read()
    return re.findall(r"^\s*\['([a-z0-9_]+)', '([^']+)', '[^']*', \d+,", src, re.M)


def gallery_ids():
    """{ game id: gallery id } for every general with a gallery counterpart"""
    chars = json.load(open(GALLERY, encoding='utf-8'))['characters']
    by_id = {c['id']: c for c in chars}
    by_zh = {}
    for c in chars:
        by_zh.setdefault(c['name']['zh'], c)
    out = {}
    for gid, zh in generals():
        if gid in ALIAS:
            out[gid] = ALIAS[gid]
        elif gid in by_id and by_id[gid]['name']['zh'] == zh:
            out[gid] = gid
        elif zh in by_zh:
            out[gid] = by_zh[zh]['id']
    return out


def fresh(dst, *srcs):
    return os.path.exists(dst) and all(os.path.getmtime(dst) >= os.path.getmtime(s) for s in srcs)


def ver(path):
    return hashlib.md5(open(path, 'rb').read()).hexdigest()[:8]


def main():
    alias = dict(a.split('=') for a in sys.argv[1:] if '=' in a)   # game=gallery, for trying a picture out
    ALIAS.update(alias)
    por_dir, map_dir = os.path.join(ROOT, 'assets', 'ai', 'por'), os.path.join(ROOT, 'assets', 'ai', 'map')
    os.makedirs(por_dir, exist_ok=True)
    os.makedirs(map_dir, exist_ok=True)
    # each general's paintings: the gallery's when there is a counterpart, else this game's own cast (painted by
    # C:\LongmenTactics\tools\ai_cast.py from art/cast.json, made by tools/ai_cast.mjs) in art/cut and art/chibi
    gal_ids, own = gallery_ids(), os.path.join(ROOT, 'art')
    srcs_of = {gid: (gal_ids[gid], os.path.join(TAC, 'art', 'cut'), os.path.join(TAC, 'art', 'chibi')) if gid in gal_ids
               else (gid, os.path.join(own, 'cut'), os.path.join(own, 'chibi')) for gid, _ in generals()}
    por, mp, top = {}, {}, {}
    for k, (gal, cut, raw) in sorted(srcs_of.items()):
        src, dst = os.path.join(cut, gal + '_portrait.webp'), os.path.join(por_dir, k + '.webp')
        if os.path.exists(src):
            if not fresh(dst, src):
                im = Image.open(src).convert('RGBA')
                w = round(im.height * 6 / 7)
                im = im.crop(((im.width - w) // 2, 0, (im.width - w) // 2 + w, im.height)).resize((240, 280), Image.LANCZOS)
                im.save(dst, quality=90, method=6)
            por[k] = ver(dst)
        srcs = [os.path.join(raw, f'{gal}_{v}.png') for v in ('front', 'side', 'back')]
        dst = os.path.join(map_dir, k + '.webp')
        if not all(os.path.exists(s) for s in srcs):
            continue
        if not fresh(dst, *srcs):
            try:
                views = [ai_chibi.cut(Image.open(s)) for s in srcs]
            except (OSError, ValueError):   # still being painted
                continue
            if not all(views):
                continue
            if gal in ai_chibi.PAINTED_RIGHT:   # the few painted looking right are turned to face left like the rest
                views[1] = views[1].transpose(Image.FLIP_LEFT_RIGHT)
            strip = Image.new('RGBA', (CW * 3, CH))
            for i, im in enumerate(views):   # the side view stays as painted, facing left
                strip.alpha_composite(im, (i * CW + (CW - im.width) // 2, CH - 1 - im.height))
            strip.save(dst, quality=90, method=6)
        mp[k] = ver(dst)
        a = Image.open(dst).getchannel('A')
        top[k] = [a.crop((i * CW, 0, (i + 1) * CW, CH)).point(lambda v: 255 if v > 96 else 0).getbbox()[1] for i in range(3)]
    for d, keep in ((por_dir, por), (map_dir, mp)):   # pictures of a general no longer painted
        for f in os.listdir(d):
            if f[:-len('.webp')] not in keep:
                os.remove(os.path.join(d, f))
    with open(os.path.join(ROOT, 'js', 'ai_art.js'), 'w', encoding='utf-8') as fh:
        fh.write('// Made by tools/ai_art.py: the generals with AI-painted art in assets/ai/ and a version of each picture. Do not edit by hand.\n')
        fh.write(f'export const AI_POR = {json.dumps(por, separators=(",", ":"))};\n')
        fh.write(f'export const AI_MAP = {json.dumps(mp, separators=(",", ":"))};\n')
        fh.write(f'export const AI_TOP = {json.dumps(top, separators=(",", ":"))};\n')
    # the module that imports the list asks for it by the list's own hash, so a new list is never served stale
    h = ver(os.path.join(ROOT, 'js', 'ai_art.js'))
    pj = os.path.join(ROOT, 'js', 'painted.js')
    s = open(pj, encoding='utf-8').read()
    s2 = re.sub(r"ai_art\.js\?v=[0-9a-z]+", f'ai_art.js?v={h}', s)
    if s2 != s:
        open(pj, 'w', encoding='utf-8', newline='\n').write(s2)
    print(len(por), 'portraits,', len(mp), 'painted figures:', ' '.join(sorted(mp)) or '-')


if __name__ == '__main__':
    main()
