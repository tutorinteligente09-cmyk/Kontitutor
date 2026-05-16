/**
 * TUTOR INTELIGENTE DE INMOVILIZADO MATERIAL
 * Backend Node.js + Express — preparado para Railway
 *
 * Variables de entorno en Railway:
 *   ANTHROPIC_API_KEY  → tu clave de Anthropic (obligatoria)
 *   DOCENTE_PASSWORD   → contraseña del panel docente (defecto: docente2026)
 *   PORT               → Railway lo asigna automáticamente
 *
 * Instalación local:
 *   npm install
 *   ANTHROPIC_API_KEY=sk-ant-... node server.js
 */

const express    = require('express');
const cors       = require('cors');
const bodyParser = require('body-parser');
const https      = require('https');
const fs         = require('fs');
const path       = require('path');

const app  = express();
const PORT = process.env.PORT || 3000;
const DOCENTE_PWD = process.env.DOCENTE_PASSWORD || 'docente2026';

// ── CORS: acepta cualquier origen ──────────────
app.use(cors({ origin: '*' }));
app.use(bodyParser.json({ limit: '30mb' }));
app.use(express.static(__dirname));  // sirve index.html

// ── Persistencia ──────────────────────────────
// En Railway el filesystem es efímero (se borra al reiniciar),
// pero es suficiente para una sesión de clase.
// Para persistencia permanente, sustituir por una DB (Railway ofrece Postgres gratis).
const DATA_DIR     = path.join(__dirname, 'data');
const CONFIG_FILE  = path.join(DATA_DIR, 'config.json');
const CONTENT_FILE = path.join(DATA_DIR, 'content.json');
const LOGS_FILE    = path.join(DATA_DIR, 'logs.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DEFAULT_CONFIG = {
  iva: 21,
  ratioTerreno: 20,
  numEjerciciosBase: 4,
  ejerciciosSorpresa: true,
  apiKey: ''   // se puede sobreescribir con ANTHROPIC_API_KEY
};

function loadJSON(file, def) {
  try { if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) {}
  return def;
}
function saveJSON(file, data) {
  fs.writeFileSync(file, JSON.stringify(data, null, 2), 'utf8');
}

// Obtiene la API key: primero variable de entorno, luego config guardada
function getApiKey() {
  if (process.env.ANTHROPIC_API_KEY) return process.env.ANTHROPIC_API_KEY;
  const cfg = loadJSON(CONFIG_FILE, DEFAULT_CONFIG);
  return cfg.apiKey || '';
}

// ── Proxy Claude (https nativo, sin node-fetch) ─
function claudeProxy(apiKey, body) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const options = {
      hostname: 'api.anthropic.com',
      path:     '/v1/messages',
      method:   'POST',
      headers: {
        'Content-Type':      'application/json',
        'Content-Length':    Buffer.byteLength(payload),
        'x-api-key':         apiKey,
        'anthropic-version': '2023-06-01',
      },
    };
    const req = https.request(options, (res) => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(raw) }); }
        catch (e) { reject(new Error('Respuesta no JSON: ' + raw.slice(0, 300))); }
      });
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

// ── Rutas: Config ──────────────────────────────
app.get('/api/config', (req, res) => {
  const cfg  = loadJSON(CONFIG_FILE, DEFAULT_CONFIG);
  // Si hay variable de entorno, indicar que la key está configurada
  const hasKey = !!(process.env.ANTHROPIC_API_KEY || cfg.apiKey);
  res.json({ ...cfg, apiKey: hasKey ? '****' : '' });
});

app.post('/api/config', (req, res) => {
  const { password, ...data } = req.body;
  if (password !== DOCENTE_PWD) return res.status(403).json({ error: 'Acceso denegado' });
  const updated = { ...loadJSON(CONFIG_FILE, DEFAULT_CONFIG), ...data };
  saveJSON(CONFIG_FILE, updated);
  console.log('✅ Config guardada. API key en config:', !!updated.apiKey, '| En env:', !!process.env.ANTHROPIC_API_KEY);
  res.json({ ok: true });
});

// ── Rutas: Contenido docente ───────────────────
app.get('/api/content', (req, res) => {
  res.json(loadJSON(CONTENT_FILE, { text: '', updatedAt: null }));
});

app.post('/api/content', (req, res) => {
  const { password, text } = req.body;
  if (password !== DOCENTE_PWD) return res.status(403).json({ error: 'Acceso denegado' });
  saveJSON(CONTENT_FILE, { text, updatedAt: new Date().toISOString() });
  res.json({ ok: true });
});

// ── Rutas: Logs ────────────────────────────────
app.get('/api/logs', (req, res) => {
  if (req.query.password !== DOCENTE_PWD) return res.status(403).json({ error: 'Acceso denegado' });
  res.json(loadJSON(LOGS_FILE, []));
});

app.post('/api/logs', (req, res) => {
  const logs = loadJSON(LOGS_FILE, []);
  logs.push({ ...req.body, timestamp: new Date().toISOString() });
  saveJSON(LOGS_FILE, logs);
  res.json({ ok: true });
});

app.get('/api/logs/export', (req, res) => {
  if (req.query.password !== DOCENTE_PWD) return res.status(403).json({ error: 'Acceso denegado' });
  const logs    = loadJSON(LOGS_FILE, []);
  const headers = ['alumno','timestamp','ejercicio','intentos','errores','precision','tiempoSegundos','nivel','autonomia','completado'];
  const rows    = logs.map(l => headers.map(h => JSON.stringify(l[h] ?? '')).join(','));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="resultados_clase.csv"');
  res.send('\uFEFF' + [headers.join(','), ...rows].join('\n')); // BOM para Excel español
});

// ── Rutas: PDF docente + caché de contexto ────
const PDF_FILE    = path.join(DATA_DIR, 'content.pdf.json');
const CACHE_FILE  = path.join(DATA_DIR, 'contexto_cache.json');

// El alumno solo pide el contexto ya procesado (texto, sin PDF)
app.get('/api/pdf-context', (req, res) => {
  const cache = loadJSON(CACHE_FILE, { contexto: '', updatedAt: null });
  res.json(cache);
});

// El docente sube el PDF → se guarda Y se procesa en Claude una sola vez
app.post('/api/pdf', async (req, res) => {
  const { password, data, name } = req.body;
  if (password !== DOCENTE_PWD) return res.status(403).json({ error: 'Acceso denegado' });
  if (!data) return res.status(400).json({ error: 'Sin datos PDF' });

  saveJSON(PDF_FILE, { data, name: name || 'documento.pdf', updatedAt: new Date().toISOString() });
  console.log('✅ PDF guardado:', name, '| procesando contexto con Claude…');

  // Procesar el PDF con Claude UNA SOLA VEZ y guardar el resultado
  const apiKey = getApiKey();
  if (!apiKey) {
    console.log('⚠️  Sin API key — contexto PDF no procesado');
    return res.json({ ok: true, cached: false, msg: 'PDF guardado pero sin API key para procesar' });
  }

  try {
    const { status, body } = await claudeProxy(apiKey, {
      model: 'claude-sonnet-4-5',
      max_tokens: 1500,
      system: 'Eres un extractor de contenido educativo. Extrae de forma clara y estructurada los conceptos clave del documento.',
      messages: [{
        role: 'user',
        content: [
          { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } },
          { type: 'text', text: 'Extrae los conceptos clave de inmovilizado material de este documento: cuentas contables usadas, valoración inicial, cómo se tratan los gastos adicionales, reglas de amortización, cómo se registran las bajas y ventas, y cualquier ejemplo numérico relevante. Sé conciso y estructurado. Este texto se usará como contexto para un tutor de contabilidad.' }
        ]
      }]
    });

    if (status === 200 && body.content?.[0]?.text) {
      const contexto = body.content[0].text;
      saveJSON(CACHE_FILE, { contexto, nombre: name, updatedAt: new Date().toISOString() });
      console.log('✅ Contexto PDF cacheado (' + Math.round(contexto.length / 1024) + ' KB texto)');
      res.json({ ok: true, cached: true });
    } else {
      console.log('⚠️  Claude no pudo procesar el PDF:', body.error || status);
      res.json({ ok: true, cached: false, msg: 'PDF guardado, Claude no pudo procesarlo' });
    }
  } catch (err) {
    console.error('Error procesando PDF:', err.message);
    res.json({ ok: true, cached: false, msg: 'PDF guardado, error al procesar: ' + err.message });
  }
});

// Re-procesar el PDF si ya está guardado (útil tras cambiar la API key)
app.post('/api/pdf-reprocess', async (req, res) => {
  const { password } = req.body;
  if (password !== DOCENTE_PWD) return res.status(403).json({ error: 'Acceso denegado' });
  if (!fs.existsSync(PDF_FILE)) return res.status(404).json({ error: 'No hay PDF guardado' });
  const pdf = loadJSON(PDF_FILE, {});
  if (!pdf.data) return res.status(404).json({ error: 'PDF vacío' });
  // Reusar la ruta POST simulando la petición
  req.body = { password, data: pdf.data, name: pdf.name };
  // Llamar directamente a la lógica (simplificado: redirigir)
  res.json({ ok: true, msg: 'Sube el PDF de nuevo para reprocesarlo' });
});

// ── Ruta: Proxy Claude ─────────────────────────
app.post('/api/claude', async (req, res) => {
  const apiKey = getApiKey();
  if (!apiKey) {
    return res.status(400).json({
      error: 'API key no configurada. Configúrala como variable de entorno ANTHROPIC_API_KEY en Railway, o en el Panel Docente.'
    });
  }
  try {
    console.log('→ Claude:', req.body.model, '| max_tokens:', req.body.max_tokens);
    const { status, body } = await claudeProxy(apiKey, req.body);
    console.log('← status:', status, body.error ? '| ERROR: ' + JSON.stringify(body.error) : '| OK');
    res.status(status).json(body);
  } catch (err) {
    console.error('Proxy error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── Health check para Railway ──────────────────
app.get('/health', (req, res) => res.json({ ok: true, apiKeyPresent: !!getApiKey() }));

// ── Arranque ───────────────────────────────────
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════╗
║  ContaTutor · Inmovilizado Material          ║
║  http://localhost:${PORT}                       ║
║  Docente → clave: ${DOCENTE_PWD}             ║
╚══════════════════════════════════════════════╝`);
  const apiKey = getApiKey();
  if (apiKey) {
    console.log('✅ API key detectada (' + (process.env.ANTHROPIC_API_KEY ? 'variable de entorno' : 'config.json') + ')');
  } else {
    console.log('⚠️  Sin API key. Configura ANTHROPIC_API_KEY en Railway o en el Panel Docente.');
  }
  console.log('');
});
