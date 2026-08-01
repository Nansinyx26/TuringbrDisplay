import { env } from '../../config/env.js';
import { cloudinaryStorage } from './cloudinary.js';
import { s3Storage } from './s3.js';
import { localStorage } from './local.js';

// Trocar de provedor é trocar STORAGE_DRIVER no .env. Nenhum controller conhece
// Cloudinary ou S3 — é isso que deixa a migração de host ser só configuração.
const DRIVERS = {
  cloudinary: cloudinaryStorage,
  s3: s3Storage,
  local: localStorage
};

export function storage() {
  return DRIVERS[env.STORAGE_DRIVER] ?? cloudinaryStorage;
}

// Usado nos testes para injetar um driver falso sem tocar em rede.
let sobrescrita = null;

export function usarStorage(driverFalso) {
  sobrescrita = driverFalso;
}

export function limparStorage() {
  sobrescrita = null;
}

export function driverAtual() {
  return sobrescrita ?? storage();
}
