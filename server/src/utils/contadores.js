import mongoose from 'mongoose';
import { User } from '../models/User.js';

// `min: 0` no schema é validador de documento e NÃO vale para $inc, que vai
// direto ao banco. Um decremento sem incremento correspondente (tema criado por
// script, migração, reprocessamento) deixaria o contador negativo para sempre.
export async function ajustarStat(userId, campo, delta) {
  if (!userId || !delta) return;

  const filtro =
    delta < 0
      ? { _id: userId, [`stats.${campo}`]: mongoose.trusted({ $gte: Math.abs(delta) }) }
      : { _id: userId };

  await User.updateOne(filtro, { $inc: { [`stats.${campo}`]: delta } });
}
