// Contrato painel → agente. O que estes testes protegem:
//
//  1. O manifesto exportado pelo site precisa virar widgets desenháveis.
//  2. Os nomes de sensor do painel (cpuUsage, netDl…) precisam ter tradução
//     aqui — foi exatamente essa divergência que fazia o tema chegar na
//     telinha com "--" em quase todo bloco.

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { manifestoParaTema, caminhoDoFundo, areaDeDesenho, normalizarRotacao } from '../src/manifest.js';
import { SENSOR_MAP, comCamposDoPainel } from '../src/sensorMap.js';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const manifestoDoPainel = {
  format: 'turzx-screen-theme',
  version: '1.0',
  device: { resolution: '480x320', width: 480, height: 320 },
  background: { id: 'tokyo-night', file: 'tokyo-night.gif', type: 'gif', fit: 'cover', opacity: 0.85 },
  hud: {
    style: 'neon',
    art: 'neon-tokyo',
    name: 'Neon Tóquio',
    accent: '#ff3ca0',
    secondary: '#00e5ff',
    widgets: { cpu: true, gpu: true, ram: false },
    customWidgets: [
      { id: 'cpu', type: 'gauge', field: 'cpuTemp', x: 25, y: 70, label: 'CPU', color: '#ff3ca0' },
      { id: 'gpu', type: 'gauge', field: 'gpuUsage', x: 325, y: 70, label: 'GPU', color: '#00e5ff' },
      { id: 'ram', type: 'bar', field: 'ramPercent', x: 20, y: 245, label: 'RAM', color: '#a855f7' }
    ]
  },
  telemetry: { fields: ['cpu', 'gpu'] }
};

test('manifesto do painel vira widgets do renderer com unidade e escala', () => {
  const { theme } = manifestoParaTema(manifestoDoPainel);

  assert.equal(theme.accent, '#ff3ca0');
  assert.equal(theme.muted, '#00e5ff');
  assert.equal(theme.art, 'neon-tokyo');

  const cpu = theme.widgets.find((w) => w.id === 'cpu');
  assert.equal(cpu.type, 'gauge');
  assert.equal(cpu.field, 'cpuTemp');
  assert.equal(cpu.unit, '°C');
  assert.equal(cpu.max, 100);
  assert.ok(cpu.radius > 0, 'gauge precisa de raio para ser desenhado');
});

test('bloco desligado no layout não vai para a telinha', () => {
  const { theme } = manifestoParaTema(manifestoDoPainel);
  assert.ok(!theme.widgets.some((w) => w.id === 'ram'), 'ram está false no layout');
  assert.equal(theme.widgets.length, 2);
});

test('widget arrastado até a borda é puxado para dentro da tela', () => {
  const { theme } = manifestoParaTema({
    ...manifestoDoPainel,
    hud: {
      ...manifestoDoPainel.hud,
      widgets: {},
      customWidgets: [{ id: 'fps', type: 'value', field: 'fps', x: 999, y: 999 }]
    }
  });

  const w = theme.widgets[0];
  assert.ok(w.x <= 480 - 20 && w.y <= 320 - 14, `widget saiu da tela: ${w.x},${w.y}`);
});

test('valor com casa decimal ganha 1 dígito; inteiro fica com 0', () => {
  const { theme } = manifestoParaTema({
    ...manifestoDoPainel,
    hud: {
      ...manifestoDoPainel.hud,
      widgets: {},
      customWidgets: [
        { id: 'ram-used', type: 'value', field: 'ramUsed' },
        { id: 'fps', type: 'value', field: 'fps' }
      ]
    }
  });

  assert.equal(theme.widgets.find((w) => w.id === 'ram-used').digits, 1, 'GB pede decimal');
  assert.equal(theme.widgets.find((w) => w.id === 'fps').digits, 0);
});

test('tipo desconhecido não quebra o frame: vira value', () => {
  const { theme } = manifestoParaTema({
    ...manifestoDoPainel,
    hud: { ...manifestoDoPainel.hud, widgets: {}, customWidgets: [{ id: 'x', type: 'holograma-3d' }] }
  });
  assert.equal(theme.widgets[0].type, 'value');
});

test('tema já no formato do renderer passa direto', () => {
  const proprio = { accent: '#fff', widgets: [{ type: 'clock', x: 0, y: 0 }] };
  const { theme } = manifestoParaTema(proprio);
  assert.equal(theme, proprio);
});

test('manifesto inválido falha alto, não silenciosamente', () => {
  assert.throws(() => manifestoParaTema(null), /inválido/i);
});

test('fundo é resolvido na pasta certa do pacote nativo', () => {
  assert.equal(caminhoDoFundo({ id: 'cyber-city', tipo: 'gif' }, '/p'), '/p/gifs/cyber-city.gif');
  assert.equal(caminhoDoFundo({ id: 'cyber-city', tipo: 'mp4' }, '/p'), '/p/videos/cyber-city.mp4');
  assert.equal(caminhoDoFundo({ id: 'cyber-city', tipo: 'image' }, '/p'), '/p/images/cyber-city.jpg');
  assert.equal(caminhoDoFundo({}, '/p'), null);
});

test('id de cena com travessia de caminho é recusado, não interpolado', () => {
  // O manifesto vem de um tema baixado da comunidade: quem o escreveu não é
  // quem roda o agente. Um id com `..` sairia da pasta public/.
  for (const id of [
    '../../../../etc/passwd',
    '..',
    'cyber/../../segredo',
    '/etc/passwd',
    'C:\\Windows\\win.ini',
    'cyber city',
    'CYBER-CITY'
  ]) {
    assert.equal(caminhoDoFundo({ id, tipo: 'gif' }, '/p'), null, `deveria recusar: ${id}`);
  }

  // E os ids reais do pacote continuam passando.
  assert.equal(caminhoDoFundo({ id: 'arc-reactor-gold', tipo: 'gif' }, '/p'), '/p/gifs/arc-reactor-gold.gif');
});

test('snapshot expõe os campos com os nomes do painel', () => {
  const brutos = {
    cpuLoad: 42, cpuTemp: 61, cpuSpeed: 4.2,
    gpuLoad: 88, gpuTemp: 70, gpuVramUsed: 4, gpuVramTotal: 8,
    ramUsed: 12, ramTotal: 32, ramPercent: 37.5,
    diskPercent: 61, netDown: 10, netUp: 2, fanSpeed: 1500, uptime: 7200
  };
  const v = comCamposDoPainel(brutos);

  assert.equal(v.cpuUsage, 42);
  assert.equal(v.cpuClock, 4200, 'GHz do agente vira MHz do painel');
  assert.equal(v.gpuUsage, 88);
  assert.equal(v.gpuVram, 50, 'VRAM vira porcentagem');
  assert.equal(v.ramFree, 20);
  assert.equal(v.diskUsage, 61);
  assert.equal(v.netDl, 10);
  assert.equal(v.netTotal, 12);
  assert.equal(v.uptime, 2, 'segundos viram horas');
  assert.equal(v.cpuLoad, 42, 'o nome interno continua disponível');
});

test('sensor sem leitura possível vira null, não zero inventado', () => {
  const v = comCamposDoPainel({ cpuLoad: 10 });
  assert.equal(v.psuWatts, null);
  assert.equal(v.ping, null);
  assert.equal(v.cpuTemp, null, 'sem provedor de temperatura o campo fica vazio');
});

test('todo sensor do painel tem tradução no agente', () => {
  // Lê a fonte do painel de propósito: se o site ganhar um sensor novo e
  // ninguém mapear aqui, o widget correspondente mostraria "--" para sempre.
  const fonte = readFileSync(
    path.resolve(AQUI, '../../src/services/UserPreferences.js'),
    'utf8'
  );
  const bloco = fonte.slice(
    fonte.indexOf('export const SENSOR_FIELDS = ['),
    fonte.indexOf('export const SENSOR_BY_ID')
  );
  const idsDoPainel = [...bloco.matchAll(/\{\s*id:\s*'([A-Za-z0-9_]+)'/g)].map((m) => m[1]);

  assert.ok(idsDoPainel.length >= 30, `esperava os sensores do painel, achei ${idsDoPainel.length}`);

  const semTraducao = idsDoPainel.filter((id) => !SENSOR_MAP[id]);
  assert.deepEqual(semTraducao, [], `sensores sem mapeamento no agente: ${semTraducao.join(', ')}`);
});

// ---------------------------------------------------------------------------
// Orientação: telinha deitada (0/180) ou de pé (90/270)
// ---------------------------------------------------------------------------

test('manifesto sem rotação continua deitado em 480x320', () => {
  const { theme } = manifestoParaTema(manifestoDoPainel);
  assert.equal(theme.rotacao, 0);
  assert.equal(theme.largura, 480);
  assert.equal(theme.altura, 320);
});

test('telinha de pé troca os lados da área de desenho', () => {
  for (const graus of [90, 270]) {
    const { theme } = manifestoParaTema({
      ...manifestoDoPainel,
      device: { ...manifestoDoPainel.device, rotation: graus }
    });
    assert.equal(theme.rotacao, graus);
    assert.equal(theme.largura, 320, `${graus}° precisa desenhar em 320 de largura`);
    assert.equal(theme.altura, 480);
  }
});

test('deitada 180° mantém 480x320 — muda o lado do cabo, não a caixa', () => {
  const { theme } = manifestoParaTema({
    ...manifestoDoPainel,
    device: { ...manifestoDoPainel.device, rotation: 180 }
  });
  assert.equal(theme.rotacao, 180);
  assert.equal(theme.largura, 480);
  assert.equal(theme.altura, 320);
});

test('rotação inválida não quebra o tema: cai na posição nativa', () => {
  const { theme } = manifestoParaTema({
    ...manifestoDoPainel,
    device: { ...manifestoDoPainel.device, rotation: 45 }
  });
  assert.equal(theme.rotacao, 0);
  assert.equal(normalizarRotacao('banana'), 0);
  assert.equal(normalizarRotacao('180'), 180, 'número em texto ainda vale');
});

test('a flag da CLI ganha da rotação salva no manifesto', () => {
  const { theme } = manifestoParaTema(
    { ...manifestoDoPainel, device: { ...manifestoDoPainel.device, rotation: 0 } },
    { rotacao: 90 }
  );
  assert.equal(theme.rotacao, 90);
  assert.equal(theme.largura, 320);
});

test('de pé, o widget é puxado para dentro de 320x480 (e não de 480x320)', () => {
  const { theme } = manifestoParaTema({
    ...manifestoDoPainel,
    device: { ...manifestoDoPainel.device, rotation: 90 },
    hud: {
      ...manifestoDoPainel.hud,
      widgets: {},
      customWidgets: [{ id: 'fps', type: 'value', field: 'fps', x: 460, y: 300 }]
    }
  });

  const w = theme.widgets[0];
  assert.ok(w.x <= 320 - 20, `x=${w.x} saiu da tela em pé`);
  assert.equal(w.y, 300, 'em pé sobra altura: y=300 continua válido');
});

test('areaDeDesenho é simétrica: girar duas vezes 90° volta ao mesmo formato', () => {
  const emPe = areaDeDesenho(90);
  const deitada = areaDeDesenho(180);
  assert.deepEqual(
    [emPe.largura, emPe.altura],
    [deitada.altura, deitada.largura]
  );
});

test('brilho do Painel Clássico atravessa o manifesto; ausente, fica indefinido', () => {
  const { theme } = manifestoParaTema({
    ...manifestoDoPainel,
    device: { ...manifestoDoPainel.device, brightness: 35 }
  });
  assert.equal(theme.brilho, 35);

  // Manifesto de versão anterior não tem o campo: o agente precisa cair no
  // padrão da CLI em vez de mandar SET_BRIGHTNESS com NaN.
  const { theme: antigo } = manifestoParaTema(manifestoDoPainel);
  assert.equal(antigo.brilho, undefined);
});
