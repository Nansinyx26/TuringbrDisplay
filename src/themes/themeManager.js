// Theme Manager utility for switching CSS themes and applying theme preset database models

import { PRESET_THEMES_DATABASE } from '../services/UserPreferences';

export const themeManager = {
  // Apply theme dataset attribute or fallback variables
  setTheme: (themeName) => {
    document.documentElement.dataset.theme = themeName;
    return themeName;
  },

  // Apply a full preset theme object from database
  applyThemePreset: (presetObj) => {
    if (!presetObj) return;
    document.documentElement.dataset.theme = presetObj.id;
    const root = document.documentElement;

    root.style.setProperty('--primary', presetObj.primary);
    root.style.setProperty('--secondary', presetObj.secondary);
    root.style.setProperty('--background', presetObj.bg);
    root.style.setProperty('--surface', presetObj.surface);
    root.style.setProperty('--card', presetObj.card);
    root.style.setProperty('--text', presetObj.text);
    root.style.setProperty('--border', presetObj.border);
    root.style.setProperty('--radius', presetObj.radius || '18px');
  },

  // Apply custom CSS variable overrides
  setCustomVariables: (customColors) => {
    if (!customColors) return;
    const root = document.documentElement;

    if (customColors.primary) root.style.setProperty('--primary', customColors.primary);
    if (customColors.secondary) root.style.setProperty('--secondary', customColors.secondary);
    if (customColors.background) root.style.setProperty('--background', customColors.background);
    if (customColors.surface) root.style.setProperty('--surface', customColors.surface);
    if (customColors.card) root.style.setProperty('--card', customColors.card);
    if (customColors.text) root.style.setProperty('--text', customColors.text);
    if (customColors.border) root.style.setProperty('--border', customColors.border);
    if (customColors.radius) root.style.setProperty('--radius', customColors.radius);
  },

  // Reset custom style overrides back to default theme
  resetVariables: () => {
    const root = document.documentElement;
    ['--primary', '--secondary', '--background', '--surface', '--card', '--text', '--border', '--radius'].forEach(prop => {
      root.style.removeProperty(prop);
    });
  },

  getPresetsDatabase: () => PRESET_THEMES_DATABASE
};
