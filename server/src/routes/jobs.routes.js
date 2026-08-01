import { Router } from 'express';
import * as jobs from '../controllers/jobController.js';
import { requireCronSecret } from '../middleware/cron.js';

export const jobsRouter = Router();

// Os caminhos batem com o vercel.json. No Render, o mesmo endpoint é chamado
// por um cron externo mandando o header X-Cron-Secret.
//
// GET além de POST porque o cron do Vercel dispara GET.
const rota = (caminho, handler) => {
  jobsRouter.post(caminho, requireCronSecret, handler);
  jobsRouter.get(caminho, requireCronSecret, handler);
};

rota('/jobs/flush', jobs.flush);
rota('/jobs/recalc-hot', jobs.recalcularHot);
rota('/jobs/reconcile', jobs.reconciliar);
