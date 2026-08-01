"""
Escreve src/services/mediaCatalog.js a partir do catalogo de cenas Python.

O painel e o gerador precisam concordar em id, titulo, categoria, HUD sugerido
e cor de destaque de cada uma das 50 cenas. Em vez de manter as duas listas na
mao (e deixar o painel apontar para um GIF que nao existe), o JS e derivado do
Python.

Uso:  python tools/emit_media_catalog.py
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from media_scenes import SCENES  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'src', 'services', 'mediaCatalog.js')

HEADER = """// ARQUIVO GERADO — nao edite a mao.
// Fonte: tools/media_scenes.py  ·  Regerar: python tools/emit_media_catalog.py
//
// As {count} cenas do pacote nativo 480x320. Cada uma existe em tres formatos
// dentro de /public: gifs/<id>.gif, videos/<id>.mp4 e images/<id>.jpg.

export const MEDIA_CATALOG = [
"""


def main():
    rows = []
    for scene_id, title, category, hud, accent, _ in SCENES:
        rows.append(
            f"  {{ id: '{scene_id}', title: '{title}', category: '{category}', "
            f"hud: '{hud}', accent: '{accent}' }},"
        )
    body = HEADER.format(count=len(SCENES)) + '\n'.join(rows) + '\n];\n'

    categories = []
    for _, _, category, _, _, _ in SCENES:
        if category not in categories:
            categories.append(category)
    body += (
        '\nexport const MEDIA_CATEGORIES = ['
        + ', '.join(f"'{c}'" for c in categories)
        + '];\n'
    )

    with open(OUT, 'w', encoding='utf-8', newline='\n') as fh:
        fh.write(body)
    print(f'{len(SCENES)} cenas -> {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
