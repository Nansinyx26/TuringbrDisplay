// Telemetria simulada da prévia e formatação de leitura de sensor.
//
// Nenhuma API web lê sensor de hardware: no navegador estes valores são
// simulados dentro da faixa declarada em SENSOR_FIELDS.sim. Quem preenche os
// valores reais é o agente do PC (`agent/`), lendo o hardware de verdade.
//
// Vive fora dos componentes porque o montador de HUD e o Painel Clássico
// desenham a mesma telinha e precisam formatar igual — duas cópias sairiam do
// ar uma da outra na primeira mudança de unidade.

import { SENSOR_FIELDS, SENSOR_BY_ID } from './UserPreferences';

/** Unidade e máximo de um sensor; campo desconhecido vira porcentagem. */
export const getSensorMeta = (fieldId) => SENSOR_BY_ID[fieldId] || { unit: '', max: 100 };

/** Nome curto sugerido para um sensor (usado quando o widget não tem nome). */
export const getSensorShortName = (fieldId) => SENSOR_BY_ID[fieldId]?.short || '';

/** Leitura formatada com unidade. Sensor sem valor vira `--`, nunca um número
 *  inventado — é a mesma regra que o agente segue na telinha física. */
export const formatSensorValue = (value, fieldId) => {
  if (value === undefined || value === null) return '--';
  const { unit } = getSensorMeta(fieldId);
  const rounded = typeof value === 'number' ? (Number.isInteger(value) ? value : value.toFixed(1)) : value;
  return `${rounded} ${unit}`.trim();
};

/** Converte a leitura em 0–100 para anel e barra. */
export const calcPercent = (value, fieldId) => {
  if (value === undefined || value === null) return 50;
  const { max } = getSensorMeta(fieldId);
  return Math.min(100, Math.max(0, (value / max) * 100));
};

/** Estado inicial: cada sensor no meio da própria faixa. */
export const buildInitialTelemetry = () => SENSOR_FIELDS.reduce((acc, s) => {
  const [min, max] = s.sim;
  acc[s.id] = Math.round(((min + max) / 2) * 10) / 10;
  return acc;
}, {});

/** Passo de simulação: cada sensor anda um pouco dentro da própria faixa. */
export const driftTelemetry = (prev) => {
  const next = { ...prev };
  SENSOR_FIELDS.forEach((s) => {
    const [min, max] = s.sim;
    const span = max - min;
    const step = (Math.random() - 0.5) * span * 0.18;
    const value = Math.min(max, Math.max(min, (prev[s.id] ?? (min + max) / 2) + step));
    next[s.id] = span > 20 ? Math.round(value) : Math.round(value * 10) / 10;
  });
  return next;
};
