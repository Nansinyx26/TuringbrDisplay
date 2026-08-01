// Guarda contra drift: src/constants/ é gerado a partir do front. Se alguém
// mexer no catálogo do painel e não rodar `npm run catalogo`, isto quebra.

import { describe, it, expect } from 'vitest';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  CENAS_NATIVAS,
  IDS_CENAS_NATIVAS,
  WIDGETS_HUD,
  LAYOUT_PADRAO,
  POSICOES_PADRAO,
  ESTILOS_HUD,
  CATEGORIAS_TEMA,
  LARGURA_TURZX,
  ALTURA_TURZX
} from '../src/constants/dominio.js';

const FRONT = resolve(process.cwd(), '../src/services');

describe('catálogo gerado a partir do front', () => {
  it('tem a mesma lista de cenas que o mediaCatalog.js do painel', async () => {
    const { MEDIA_CATALOG } = await import(pathToFileURL(resolve(FRONT, 'mediaCatalog.js')).href);

    expect(CENAS_NATIVAS).toHaveLength(MEDIA_CATALOG.length);
    expect(IDS_CENAS_NATIVAS).toEqual(MEDIA_CATALOG.map((c) => c.id));
  });

  it('tem um widget para cada entrada de WIDGET_DEFS', async () => {
    const prefs = await readFile(resolve(FRONT, 'UserPreferences.js'), 'utf8');
    const bloco = prefs.slice(
      prefs.indexOf('const WIDGET_DEFS = ['),
      prefs.indexOf('\n];', prefs.indexOf('const WIDGET_DEFS = ['))
    );
    const idsNoFront = [...bloco.matchAll(/^\s*\{\s*id:\s*'([^']+)'/gm)].map((m) => m[1]);

    expect(WIDGETS_HUD.map((w) => w.id)).toEqual(idsNoFront);
  });

  it('não tem id de widget repetido', () => {
    const ids = WIDGETS_HUD.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('liga por padrão os mesmos 9 widgets que o painel abre', () => {
    const ligados = Object.entries(LAYOUT_PADRAO)
      .filter(([, on]) => on)
      .map(([id]) => id);

    expect(ligados).toEqual(['cpu', 'gpu', 'core', 'ram', 'network', 'fan', 'clock', 'bgtag', 'fps']);
  });

  it('mantém toda posição inicial dentro da tela 480×320', () => {
    for (const [id, pos] of Object.entries(POSICOES_PADRAO)) {
      expect(pos.x, `x de ${id}`).toBeGreaterThanOrEqual(0);
      expect(pos.x, `x de ${id}`).toBeLessThanOrEqual(LARGURA_TURZX);
      expect(pos.y, `y de ${id}`).toBeGreaterThanOrEqual(0);
      expect(pos.y, `y de ${id}`).toBeLessThanOrEqual(ALTURA_TURZX);
    }
  });

  it('cobre com as categorias do tema toda categoria de cena nativa', () => {
    for (const cena of CENAS_NATIVAS) {
      expect(CATEGORIAS_TEMA, `categoria da cena ${cena.id}`).toContain(cena.categoria);
    }
  });

  it('expõe os quatro estilos de HUD do painel', () => {
    expect(ESTILOS_HUD).toEqual(['cyber', 'neon', 'minimal', 'retro']);
  });
});
