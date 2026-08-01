import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app, { PREFIXO_API } from '../src/app.js';
import { subirBancoEmMemoria, derrubarBancoEmMemoria } from './helpers/db.js';

describe('infra', () => {
  beforeAll(async () => {
    await subirBancoEmMemoria();
  });

  afterAll(async () => {
    await derrubarBancoEmMemoria();
  });

  it('GET /health responde 200 com o estado do banco', async () => {
    const res = await request(app).get(`${PREFIXO_API}/health`);

    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.dados.status).toBe('ok');
    expect(res.body.dados.db).toBe('up');
    expect(res.body.dados.versao).toBeTypeOf('string');
    expect(res.body.dados.uptime).toBeGreaterThanOrEqual(0);
  });

  it('GET /ping responde 200 sem tocar no banco', async () => {
    const res = await request(app).get(`${PREFIXO_API}/ping`);

    expect(res.status).toBe(200);
    expect(res.text).toBe('pong');
  });

  it('rota inexistente devolve o envelope de erro em pt-BR', async () => {
    const res = await request(app).get(`${PREFIXO_API}/nao-existe`);

    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({
      ok: false,
      erro: { codigo: 'ROTA_NAO_ENCONTRADA' }
    });
    expect(res.body.erro.mensagem).toContain('não existe');
  });

  it('libera origem da whitelist com credentials', async () => {
    const res = await request(app)
      .get(`${PREFIXO_API}/health`)
      .set('Origin', 'http://localhost:5173');

    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-credentials']).toBe('true');
  });

  it('bloqueia origem desconhecida com 403 explícito', async () => {
    const res = await request(app)
      .get(`${PREFIXO_API}/health`)
      .set('Origin', 'https://site-invasor.example');

    expect(res.status).toBe(403);
    expect(res.body.erro.codigo).toBe('ORIGEM_NAO_PERMITIDA');
  });

  it('recusa JSON malformado sem vazar stack', async () => {
    const res = await request(app)
      .post(`${PREFIXO_API}/health`)
      .set('Content-Type', 'application/json')
      .send('{"quebrado":');

    expect(res.status).toBe(400);
    expect(res.body.erro.codigo).toBe('JSON_INVALIDO');
    expect(JSON.stringify(res.body)).not.toContain('at ');
  });
});
