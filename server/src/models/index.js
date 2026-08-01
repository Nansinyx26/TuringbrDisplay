// Registro central dos models. scripts/syncIndexes.mjs itera por aqui, então
// um model que não estiver nesta lista NÃO ganha índice em produção.

export { User } from './User.js';
export { RefreshToken } from './RefreshToken.js';
export { Theme } from './Theme.js';
export { Asset } from './Asset.js';
export { Comment } from './Comment.js';
export { Reaction } from './Reaction.js';
export { Bookmark } from './Bookmark.js';
export { Download } from './Download.js';
export { Report } from './Report.js';
export { Notification } from './Notification.js';
export { Tag } from './Tag.js';
export { AuditLog } from './AuditLog.js';
export { PainelConfig } from './PainelConfig.js';

import { User } from './User.js';
import { RefreshToken } from './RefreshToken.js';
import { Theme } from './Theme.js';
import { Asset } from './Asset.js';
import { Comment } from './Comment.js';
import { Reaction } from './Reaction.js';
import { Bookmark } from './Bookmark.js';
import { Download } from './Download.js';
import { Report } from './Report.js';
import { Notification } from './Notification.js';
import { Tag } from './Tag.js';
import { AuditLog } from './AuditLog.js';
import { PainelConfig } from './PainelConfig.js';

export const TODOS_OS_MODELS = [
  User,
  RefreshToken,
  Theme,
  Asset,
  Comment,
  Reaction,
  Bookmark,
  Download,
  Report,
  Notification,
  Tag,
  AuditLog,
  PainelConfig
];
