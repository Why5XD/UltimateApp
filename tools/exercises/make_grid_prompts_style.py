"""Style text + helper shared by the ChatGPT prompt makers (copied from make_grid_prompts.py)."""
import re
def first_sentence(t, limit=170):
    t = re.sub(r'\s+', ' ', t or '').strip()
    m = re.match(r'(.+?[.!?])(\s|$)', t)
    t = m.group(1) if m else t
    return (t[:limit].rsplit(' ', 1)[0] + '…') if len(t) > limit else t
STYLE = ('Make ONE new illustration in EXACTLY the same style as the attached picture: black line art on a pure white background, '
         'no shading, no grey, no colour, no shadows, no floor lines, NO text, NO numbers, NO labels. The same muscular man with a plain '
         'face, wearing only shorts, barefoot, muscles drawn as thin contour lines, the same line thickness.')
