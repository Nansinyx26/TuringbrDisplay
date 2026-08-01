// Compositor: mídia de fundo + widgets de HUD -> framebuffer RGB565.
//
// Cada widget é um objeto de dados ({type,x,y,...}) — é exatamente isso que o
// editor drag-and-drop do site produz e o que vai salvo no tema .json.

import { createCanvas } from '@napi-rs/canvas';
import { rgbaToRgb565 } from './pixels.js';

export const WIDGET_TYPES = [
  'text', 'value', 'bar', 'gauge', 'graph', 'clock', 'date'
];

/** Fontes de dados que um widget pode ler do snapshot de sensores. */
export const SENSOR_FIELDS = {
  fps: { label: 'FPS', unit: ' FPS', max: 240 },
  cpuLoad: { label: 'CPU', unit: '%', max: 100 },
  cpuTemp: { label: 'CPU', unit: '°C', max: 100 },
  gpuLoad: { label: 'GPU', unit: '%', max: 100 },
  gpuTemp: { label: 'GPU', unit: '°C', max: 100 },
  ramPercent: { label: 'RAM', unit: '%', max: 100 },
  ramUsed: { label: 'RAM', unit: 'GB', max: null },
  diskPercent: { label: 'DISCO', unit: '%', max: 100 },
  netDown: { label: 'DL', unit: 'MB/s', max: null },
  netUp: { label: 'UL', unit: 'MB/s', max: null },
  fanSpeed: { label: 'FAN', unit: 'RPM', max: 3000 }
};

const DEFAULT_FONT = 'sans-serif';

function fmt(value, digits = 0) {
  return value == null || Number.isNaN(value) ? '--' : value.toFixed(digits);
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export class HudRenderer {
  constructor({ width = 480, height = 320 } = {}) {
    this.width = width;
    this.height = height;
    this.canvas = createCanvas(width, height);
    this.ctx = this.canvas.getContext('2d');
    this.bgCanvas = createCanvas(width, height);
    this.bgCtx = this.bgCanvas.getContext('2d');
  }

  /**
   * @param {Buffer} bgRgba  frame de fundo já no tamanho do display
   * @param {object} theme   { widgets:[], overlay, accent }
   * @param {object} sensors snapshot do SensorReader
   * @returns {Uint16Array} framebuffer RGB565
   */
  render(bgRgba, theme, sensors) {
    const { ctx, width, height } = this;

    // fundo
    const img = this.bgCtx.createImageData(width, height);
    img.data.set(bgRgba);
    this.bgCtx.putImageData(img, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(this.bgCanvas, 0, 0);

    // véu para o texto ter contraste sobre qualquer fundo
    const overlay = theme.overlay ?? 0.35;
    if (overlay > 0) {
      ctx.fillStyle = `rgba(0,0,0,${overlay})`;
      ctx.fillRect(0, 0, width, height);
    }

    for (const widget of theme.widgets || []) {
      try {
        this.drawWidget(widget, theme, sensors);
      } catch {
        // um widget mal configurado não pode derrubar o frame inteiro
      }
    }

    const data = ctx.getImageData(0, 0, width, height).data;
    return rgbaToRgb565(data, width * height);
  }

  resolve(widget, sensors) {
    const field = widget.field;
    const raw = field ? sensors.raw[field] : null;
    const meta = SENSOR_FIELDS[field] || {};
    const max = widget.max ?? meta.max ?? 100;
    return {
      value: raw,
      label: widget.label ?? meta.label ?? '',
      unit: widget.unit ?? meta.unit ?? '',
      ratio: raw == null || !max ? 0 : Math.max(0, Math.min(1, raw / max)),
      history: sensors.history?.[field] || []
    };
  }

  drawWidget(widget, theme, sensors) {
    const ctx = this.ctx;
    const accent = widget.color || theme.accent || '#00f0ff';
    const x = widget.x ?? 0;
    const y = widget.y ?? 0;

    ctx.save();
    ctx.textBaseline = 'top';

    switch (widget.type) {
      case 'text': {
        ctx.font = `${widget.weight || 700} ${widget.size || 16}px ${widget.font || DEFAULT_FONT}`;
        ctx.fillStyle = accent;
        ctx.fillText(String(widget.text ?? ''), x, y);
        break;
      }

      case 'clock': {
        const now = new Date();
        ctx.font = `${widget.weight || 800} ${widget.size || 30}px ${widget.font || DEFAULT_FONT}`;
        ctx.fillStyle = accent;
        ctx.fillText(now.toLocaleTimeString(widget.locale || 'pt-BR', {
          hour: '2-digit', minute: '2-digit',
          ...(widget.seconds === false ? {} : { second: '2-digit' })
        }), x, y);
        break;
      }

      case 'date': {
        ctx.font = `${widget.weight || 600} ${widget.size || 14}px ${widget.font || DEFAULT_FONT}`;
        ctx.fillStyle = widget.color || theme.muted || '#94a3b8';
        ctx.fillText(new Date().toLocaleDateString(widget.locale || 'pt-BR', {
          day: '2-digit', month: '2-digit', year: 'numeric'
        }), x, y);
        break;
      }

      case 'value': {
        const r = this.resolve(widget, sensors);
        if (r.label && widget.showLabel !== false) {
          ctx.font = `600 ${widget.labelSize || 11}px ${widget.font || DEFAULT_FONT}`;
          ctx.fillStyle = theme.muted || '#94a3b8';
          ctx.fillText(r.label, x, y);
        }
        ctx.font = `${widget.weight || 800} ${widget.size || 22}px ${widget.font || DEFAULT_FONT}`;
        ctx.fillStyle = accent;
        ctx.fillText(
          `${fmt(r.value, widget.digits ?? 0)}${widget.showUnit === false ? '' : r.unit}`,
          x, y + (widget.showLabel === false ? 0 : (widget.labelSize || 11) + 3)
        );
        break;
      }

      case 'bar': {
        const r = this.resolve(widget, sensors);
        const w = widget.width || 120;
        const h = widget.height || 8;
        let top = y;
        if (widget.showLabel !== false && r.label) {
          ctx.font = `600 ${widget.labelSize || 11}px ${widget.font || DEFAULT_FONT}`;
          ctx.fillStyle = theme.muted || '#94a3b8';
          ctx.fillText(r.label, x, y);
          ctx.textAlign = 'right';
          ctx.fillStyle = accent;
          ctx.fillText(`${fmt(r.value, widget.digits ?? 0)}${r.unit}`, x + w, y);
          ctx.textAlign = 'left';
          top = y + (widget.labelSize || 11) + 4;
        }
        ctx.fillStyle = widget.track || 'rgba(255,255,255,0.15)';
        roundRect(ctx, x, top, w, h, h / 2);
        ctx.fill();
        if (r.ratio > 0) {
          ctx.fillStyle = accent;
          roundRect(ctx, x, top, Math.max(h, w * r.ratio), h, h / 2);
          ctx.fill();
        }
        break;
      }

      case 'gauge': {
        const r = this.resolve(widget, sensors);
        const radius = widget.radius || 34;
        const thickness = widget.thickness || 7;
        const cx = x + radius;
        const cy = y + radius;
        const start = -Math.PI * 0.75;
        const sweep = Math.PI * 1.5;

        ctx.lineWidth = thickness;
        ctx.lineCap = 'round';
        ctx.strokeStyle = widget.track || 'rgba(255,255,255,0.15)';
        ctx.beginPath();
        ctx.arc(cx, cy, radius - thickness / 2, start, start + sweep);
        ctx.stroke();

        if (r.ratio > 0) {
          ctx.strokeStyle = accent;
          ctx.beginPath();
          ctx.arc(cx, cy, radius - thickness / 2, start, start + sweep * r.ratio);
          ctx.stroke();
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 ${widget.size || 16}px ${widget.font || DEFAULT_FONT}`;
        ctx.fillStyle = accent;
        ctx.fillText(`${fmt(r.value, widget.digits ?? 0)}${widget.showUnit === false ? '' : r.unit}`, cx, cy - 4);
        if (r.label && widget.showLabel !== false) {
          ctx.font = `600 ${widget.labelSize || 10}px ${widget.font || DEFAULT_FONT}`;
          ctx.fillStyle = theme.muted || '#94a3b8';
          ctx.fillText(r.label, cx, cy + 12);
        }
        break;
      }

      case 'graph': {
        const r = this.resolve(widget, sensors);
        const w = widget.width || 120;
        const h = widget.height || 40;
        const max = widget.max ?? 100;
        const pts = r.history.slice(-Math.max(2, widget.points || 40));

        ctx.strokeStyle = widget.track || 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, w, h);

        if (pts.length >= 2) {
          const step = w / (pts.length - 1);
          ctx.beginPath();
          pts.forEach((v, i) => {
            const py = y + h - (Math.max(0, Math.min(max, v)) / max) * h;
            if (i === 0) ctx.moveTo(x, py); else ctx.lineTo(x + i * step, py);
          });
          if (widget.fill !== false) {
            ctx.lineTo(x + w, y + h);
            ctx.lineTo(x, y + h);
            ctx.closePath();
            ctx.fillStyle = widget.fillColor || 'rgba(0,240,255,0.18)';
            ctx.fill();
            ctx.beginPath();
            pts.forEach((v, i) => {
              const py = y + h - (Math.max(0, Math.min(max, v)) / max) * h;
              if (i === 0) ctx.moveTo(x, py); else ctx.lineTo(x + i * step, py);
            });
          }
          ctx.strokeStyle = accent;
          ctx.lineWidth = widget.lineWidth || 2;
          ctx.stroke();
        }
        break;
      }

      default:
        break;
    }

    ctx.restore();
  }
}
