import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import app, { PREFIXO_API } from '../src/app.js';
import { PainelConfig } from '../src/models/PainelConfig.js';
import { subirBancoEmMemoria, derrubarBancoEmMemoria, limparColecoes } from './helpers/db.js';

const DISPOSITIVO = 'turzx-teste-0001';
const rota = (id = DISPOSITIVO) => `${PREFIXO_API}/config/${id}`;

const configExemplo = {
  theme: 'dark',
  hud: { style: 'cyber', layout: { cpu: true, gpu: false }, art: null },
  video: { id: 'cyber-city', title: 'Cidade Cyberpunk Neon', type: 'gif' },
  favorites: ['cyber-city'],
  history: []
};

describe('config do painel', () => {
  beforeAll(async () => {
    await subirBancoEmMemoria();
    // autoIndex é false no boot (custo no M0): a suíte cria os índices à mão
    // para poder testar o comportamento de unicidade.
    await PainelConfig.syncIndexes();
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  beforeEach(async () => {
    await limparColecoes();
  });

  it('PUT cria a config na primeira gravação (201) e persiste no banco', async () => {
    const res = await request(app).put(rota()).send({ config: configExemplo, nome: 'PC da sala' });

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.dados.dispositivoId).toBe(DISPOSITIVO);
    expect(res.body.dados.revisao).toBe(1);
    expect(res.body.dados.config.hud.style).toBe('cyber');

    const salvo = await PainelConfig.findOne({ dispositivoId: DISPOSITIVO });
    expect(salvo.nome).toBe('PC da sala');
    expect(salvo.config.favorites).toEqual(['cyber-city']);
  });

  it('PUT seguinte atualiza no lugar (200), sem duplicar documento', async () => {
    await request(app).put(rota()).send({ config: configExemplo });
    const res = await request(app)
      .put(rota())
      .send({ config: { ...configExemplo, theme: 'neon' } });

    expect(res.status).toBe(200);
    expect(res.body.dados.revisao).toBe(2);
    expect(res.body.dados.config.theme).toBe('neon');
    expect(await PainelConfig.countDocuments({ dispositivoId: DISPOSITIVO })).toBe(1);
  });

  it('GET devolve a config gravada', async () => {
    await request(app).put(rota()).send({ config: configExemplo });
    const res = await request(app).get(rota());

    expect(res.status).toBe(200);
    expect(res.body.dados.config.video.id).toBe('cyber-city');
    expect(res.body.dados.atualizadoEm).toBeTypeOf('string');
  });

  it('GET de dispositivo sem config devolve 404 com código estável', async () => {
    const res = await request(app).get(rota('turzx-sem-nada-99'));

    expect(res.status).toBe(404);
    expect(res.body.ok).toBe(false);
    expect(res.body.erro.codigo).toBe('CONFIG_NAO_ENCONTRADA');
  });

  it('recusa identificador de dispositivo fora do formato', async () => {
    const res = await request(app).put(rota('curto')).send({ config: configExemplo });

    expect(res.status).toBe(422);
    expect(res.body.erro.codigo).toBe('DADOS_INVALIDOS');
    expect(res.body.erro.detalhes[0].campo).toBe('dispositivoId');
  });

  it('recusa PUT sem o objeto de configuração', async () => {
    const res = await request(app).put(rota()).send({ nome: 'sem config' });

    expect(res.status).toBe(422);
    expect(res.body.erro.codigo).toBe('DADOS_INVALIDOS');
  });

  it('preserva objetos vazios do painel (layout {} não pode sumir)', async () => {
    await request(app)
      .put(rota())
      .send({ config: { ...configExemplo, hud: { style: 'minimal', layout: {} } } });

    const salvo = await PainelConfig.findOne({ dispositivoId: DISPOSITIVO });
    expect(salvo.config.hud.layout).toEqual({});
  });

  it('DELETE remove a cópia da nuvem e depois devolve 404', async () => {
    await request(app).put(rota()).send({ config: configExemplo });

    const remocao = await request(app).delete(rota());
    expect(remocao.status).toBe(200);
    expect(remocao.body.dados.removido).toBe(true);

    const depois = await request(app).delete(rota());
    expect(depois.status).toBe(404);
    expect(await PainelConfig.countDocuments({})).toBe(0);
  });
});
