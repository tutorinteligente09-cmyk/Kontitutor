# ContaTutor · Inmovilizado Material
**FP Contabilidad · Unidad 7 · PGC España**

---

## Deploy en Railway (producción, recomendado)

### 1. Prepara el repositorio
```bash
# Sube la carpeta a GitHub (repo público o privado)
git init
git add .
git commit -m "ContaTutor inicial"
git remote add origin https://github.com/tu-usuario/tutor-inmovilizado.git
git push -u origin main
```

### 2. Crea el proyecto en Railway
1. Ve a [railway.app](https://railway.app) → **New Project → Deploy from GitHub repo**
2. Selecciona tu repositorio
3. Railway detecta Node.js automáticamente

### 3. Configura la variable de entorno (OBLIGATORIO)
En Railway → tu proyecto → **Variables** → añade:
```
ANTHROPIC_API_KEY = sk-ant-api03-...tu-clave...
```
Opcionalmente:
```
DOCENTE_PASSWORD = docente2026   ← puedes cambiarlo
PORT             = 3000          ← Railway lo asigna solo
```

### 4. Deploy automático
Railway hace el deploy automáticamente. En 1-2 minutos tendrás la URL pública:
```
https://tutor-inmovilizado-production.up.railway.app
```

### 5. Comprueba que funciona
Abre `https://tu-url.railway.app/health` — debe responder:
```json
{"ok": true, "apiKeyPresent": true}
```

---

## Uso en clase

### 👩‍🏫 El docente (antes de la clase)
1. Abre la URL de Railway
2. Pulsa **⚙** (esquina superior, icono del docente) — o en el login
3. Contraseña: **`docente2026`**
4. Pestaña **Config**: verifica que la API key está configurada (aparece `****`)
5. Pestaña **PDF**: pega el texto extraído de la Unidad 7
6. Guarda y comparte la URL con los alumnos

### 👨‍🎓 El alumno
1. Abre la URL
2. Escribe su nombre → **Comenzar Práctica**
3. Trabaja los 4 retos base + posible ejercicio sorpresa
4. Usa el tutor IA del panel derecho (socrático)
5. Al terminar → **Terminar Práctica** → descargar CSV

---

## Añadir imágenes del oso

Crea la carpeta `img/` en la raíz del proyecto y añade:
```
img/oso1.png   ← Nivel 1: Auxiliar en Prácticas
img/oso2.png   ← Nivel 2: Técnico Contable
img/oso3.png   ← Nivel 3: Especialista en Activos
img/oso4.png   ← Nivel 4: Director de Contabilidad
img/oso5.png   ← Nivel 5: Maestro del PGC (ejercicio sorpresa)
```
Si las imágenes no existen, se muestran emojis como fallback automáticamente.

Tamaño recomendado: **200×200 px**, formato PNG con fondo transparente.

---

## Ejecución local (desarrollo)

```bash
npm install
ANTHROPIC_API_KEY=sk-ant-... node server.js
# Abre http://localhost:3000
```

En Windows (PowerShell):
```powershell
$env:ANTHROPIC_API_KEY="sk-ant-..."
node server.js
```

---

## Estructura del proyecto

```
tutor-inmovilizado/
├── index.html          ← Frontend SPA completo
├── server.js           ← Backend Express + proxy Claude
├── package.json        ← Dependencias (express, cors, body-parser)
├── README.md           ← Esta guía
├── img/                ← Imágenes del oso (créala tú)
│   ├── oso1.png
│   └── ...
└── data/               ← Creada automáticamente
    ├── config.json     ← Config docente (la API key va en Railway env vars)
    ├── content.json    ← Texto del PDF
    └── logs.json       ← Logs de alumnos
```

---

## Funcionalidades

| Función | Descripción |
|---|---|
| 🔐 API key protegida | Variable de entorno en Railway, nunca en el HTML |
| 🐻 Avatar oso evolutivo | 5 niveles, soporta imágenes propias (`img/oso1-5.png`) |
| 🎮 Gamificación completa | XP, puntos, gemas, racha, desafíos, recompensas |
| 📊 Sidebar con 7 secciones | Inicio, Ruta, Ejercicios, Desafíos, Ranking, Progreso, Recompensas |
| ✅ Validación doble | Local (matemática) + Claude (lógica), tolerancia ±0,50€ |
| ↷ Botón saltar | Aparece tras 2 fallos consecutivos |
| 👁 Ver solución | Con penalización de puntos, aparece tras 2 fallos |
| 💬 Chat amplio socrático | Claude guía sin dar la solución, pistas progresivas |
| 🔢 Calculadora amortización | Lineal: cuota, acumulada, valor neto contable |
| 📐 Autocompletado cuentas | Sugerencias del PGC al escribir en la tabla |
| ✨ Ejercicio sorpresa | Generado por IA si precisión >70% y tiempo <4 min/reto |
| ⬇ Exportación CSV | Con BOM para Excel español, detalle de errores por tipo |

---

## CSV exportado (columnas)

```
alumno, timestamp, ejercicio, intentos, errores, precision,
tiempoSegundos, nivel, autonomia, completado
```

El campo `errores` indica el **tipo de error** detectado:
- `cuenta_incorrecta` — usó una cuenta equivocada
- `importe_incorrecto` — los importes no cuadran con los datos
- `iva_incorrecto` — error en el cálculo o registro del IVA
- `logica_contable` — error conceptual en la partida doble
- `falta_cuenta` — omitió una cuenta necesaria
- `Saltado` — el alumno saltó el ejercicio
