import { ThemeStorage } from './ThemeStorage';
import { DEFAULT_PREFERENCES, PRESET_VIDEOS_DATABASE } from './UserPreferences';

// Converte o manifest baixado da comunidade de volta na config que o painel usa.
//
// Reaproveita ThemeStorage.mergeWithDefaults — a mesma função que reconcilia
// config antiga com os padrões atuais. Uma segunda implementação de merge seria
// a forma mais rápida de o tema baixado sair diferente do tema do autor.
export function configDoManifest(manifest, fundo) {
  const midia =
    fundo?.origem === 'nativo'
      ? PRESET_VIDEOS_DATABASE.find(
          (v) => v.sceneId === fundo.sceneId && v.format === (fundo.formato ?? 'gif')
        )
      : null;

  const parcial = {
    theme: manifest?.theme,
    customColors: manifest?.customColors,
    hud: {
      style: manifest?.hud?.style,
      layout: manifest?.hud?.layout,
      art: manifest?.hud?.art ?? null,
      autoSync: manifest?.hud?.autoSync
    },
    // A mídia nativa traz url/previewUrl/tipo; o manifest traz só os ajustes
    // de reprodução. Os dois juntos formam o `video` que o painel espera.
    video: { ...(midia ?? {}), ...(manifest?.video ?? {}) }
  };

  return ThemeStorage.mergeWithDefaults(parcial, DEFAULT_PREFERENCES);
}
