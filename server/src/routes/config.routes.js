// Persistência da configuração do painel no MongoDB Atlas (o da MONGODB_URI
// do .env). Substitui o "sync simulado" que o front tinha antes.

import { Router } from 'express';
import { z } from 'zod';

import { PainelConfig } from '../models/PainelConfig.js';
import { validate } from '../middleware/validate.js';
import { criarRateLimit } from '../middleware/rateLimit.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/apiError.js';
import { responder } from '../utils/resposta.js';

export const configRouter = Router();

const MINUTO = 60 * 1000;

// O painel salva a cada mudança de tema/HUD; o cliente já agrupa em lote, mas
// o teto aqui impede que um bug de re-render vire escrita infinita no M0.
const limiteEscrita = criarRateLimit({
  janelaMs: 15 * MINUTO,
  maximo: 120,
  codigo: 'MUITAS_ESCRITAS',
  mensagem: 'Muitas gravações seguidas. Aguarde alguns minutos e tente de novo.'
});

const dispositivoParams = z.object({
  dispositivoId: z
    .string()
    .min(8, 'O identificador do dispositivo é curto demais.')
    .max(64, 'O identificador do dispositivo é longo demais.')
    .regex(/^[A-Za-z0-9_-]+$/, 'O identificador só aceita letras, números, hífen e underline.')
});

const corpoConfig = z.object({
  // passthrough: o formato do painel evolui e o servidor não deve travar por
  // causa de uma chave nova que o front acabou de introduzir.
  config: z.object({}).passthrough({ message: 'Envie o objeto de configuração do painel.' }),
  nome: z.string().max(60).optional(),
  origem: z.string().max(40).optional()
});

// GET /config/:dispositivoId — traz a config salva na nuvem
configRouter.get(
  '/config/:dispositivoId',
  validate({ params: dispositivoParams }),
  asyncHandler(async (req, res) => {
    const doc = await PainelConfig.findOne({ dispositivoId: req.params.dispositivoId });

    if (!doc) {
      throw ApiError.naoEncontrado(
        'CONFIG_NAO_ENCONTRADA',
        'Este dispositivo ainda não tem configuração salva na nuvem.'
      );
    }

    return responder(res, doc.paraResposta());
  })
);

// PUT /config/:dispositivoId — grava (cria ou atualiza) a config
configRouter.put(
  '/config/:dispositivoId',
  limiteEscrita,
  validate({ params: dispositivoParams, body: corpoConfig }),
  asyncHandler(async (req, res) => {
    const { config, nome, origem } = req.body;

    const doc = await PainelConfig.findOneAndUpdate(
      { dispositivoId: req.params.dispositivoId },
      {
        $set: {
          config,
          ...(nome !== undefined ? { nome } : {}),
          ...(origem !== undefined ? { origem } : {})
        },
        $inc: { revisao: 1 },
        $setOnInsert: { dispositivoId: req.params.dispositivoId }
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );

    // 201 na criação, 200 na atualização — o cliente distingue "primeira
    // sincronização" de "salvamento comum".
    const criado = doc.revisao === 1;
    return responder(res, doc.paraResposta(), { status: criado ? 201 : 200 });
  })
);

// DELETE /config/:dispositivoId — apaga a cópia da nuvem (o local continua)
configRouter.delete(
  '/config/:dispositivoId',
  limiteEscrita,
  validate({ params: dispositivoParams }),
  asyncHandler(async (req, res) => {
    const removido = await PainelConfig.findOneAndDelete({
      dispositivoId: req.params.dispositivoId
    });

    if (!removido) {
      throw ApiError.naoEncontrado(
        'CONFIG_NAO_ENCONTRADA',
        'Não havia configuração salva na nuvem para este dispositivo.'
      );
    }

    return responder(res, { dispositivoId: removido.dispositivoId, removido: true });
  })
);
