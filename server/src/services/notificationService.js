import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';
import { User } from '../models/User.js';
import { logger } from '../config/logger.js';

// Notificar nunca pode derrubar a ação que a gerou: se o comentário foi salvo,
// ele está salvo, mesmo que a notificação falhe.
async function comTolerancia(operacao, contexto) {
  try {
    return await operacao();
  } catch (erro) {
    logger.error({ err: erro, ...contexto }, 'Falha ao gerar notificação');
    return null;
  }
}

const mesmaPessoa = (a, b) => String(a) === String(b);

export async function notificar({ userId, tipo, atorId, themeId, commentId, payload }) {
  // Ninguém é notificado do que fez. É a regra que evita a caixa de
  // notificações virar espelho das próprias ações.
  if (!userId || mesmaPessoa(userId, atorId)) return null;

  return comTolerancia(
    () => Notification.create({ userId, tipo, atorId, themeId, commentId, payload }),
    { tipo, userId: String(userId) }
  );
}

// Reação vira "Fulano e mais 4 reagiram" em vez de cinco notificações. Só
// agrupa o que ainda não foi lido: depois de lida, a próxima abre uma nova.
export async function notificarReacao({ autorDoTema, atorId, themeId, tipo, nomeDoAtor }) {
  if (!autorDoTema || mesmaPessoa(autorDoTema, atorId)) return null;

  return comTolerancia(async () => {
    const existente = await Notification.findOne({
      userId: autorDoTema,
      tipo: 'reacao',
      themeId,
      lida: false
    });

    if (!existente) {
      return Notification.create({
        userId: autorDoTema,
        tipo: 'reacao',
        atorId,
        themeId,
        // `atores` precisa nascer preenchido: sem ele a segunda reação não teria
        // com quem se agrupar e a contagem ficaria travada em 1.
        payload: {
          tipos: [tipo],
          atores: [String(atorId)],
          quantidade: 1,
          ultimoAtor: nomeDoAtor,
          outros: 0
        }
      });
    }

    const atores = new Set([...(existente.payload?.atores ?? []), String(atorId)]);
    const tipos = new Set([...(existente.payload?.tipos ?? []), tipo]);

    existente.atorId = atorId;
    existente.payload = {
      tipos: [...tipos],
      quantidade: atores.size,
      atores: [...atores].slice(0, 20),
      ultimoAtor: nomeDoAtor,
      outros: Math.max(0, atores.size - 1)
    };
    // Marca como nova de novo para o agrupamento subir na lista.
    existente.markModified('payload');
    return existente.save();
  }, { tipo: 'reacao', themeId: String(themeId) });
}

// --- menções ---------------------------------------------------------------
// @handle no corpo do comentário. O regex casa o formato do handle do projeto:
// 3–20 caracteres, minúsculas, números e _.
const PADRAO_MENCAO = /@([a-z0-9_]{3,20})/g;

export function extrairHandles(texto) {
  const achados = [...String(texto ?? '').matchAll(PADRAO_MENCAO)].map((m) => m[1]);
  // No máximo 5: sem isso um comentário com 200 @ viraria 200 notificações.
  return [...new Set(achados)].slice(0, 5);
}

export async function resolverMencoes(corpo) {
  const handles = extrairHandles(corpo);
  if (handles.length === 0) return [];

  const usuarios = await User.find({
    handle: mongoose.trusted({ $in: handles }),
    deletedAt: null
  })
    .select('_id handle')
    .lean();

  return usuarios;
}

export async function notificarMencoes({ mencionados, atorId, themeId, commentId, nomeDoAtor, jaNotificados = [] }) {
  const evitar = new Set([String(atorId), ...jaNotificados.map(String)]);

  await Promise.all(
    mencionados
      .filter((u) => !evitar.has(String(u._id)))
      .map((u) =>
        notificar({
          userId: u._id,
          tipo: 'mencao',
          atorId,
          themeId,
          commentId,
          payload: { nomeDoAtor }
        })
      )
  );
}

export async function notificarModeracao({ userId, aprovado, themeId, motivo }) {
  return comTolerancia(
    () =>
      Notification.create({
        userId,
        tipo: aprovado ? 'tema_aprovado' : 'tema_rejeitado',
        themeId,
        payload: motivo ? { motivo } : null
      }),
    { tipo: 'moderacao', themeId: String(themeId) }
  );
}
