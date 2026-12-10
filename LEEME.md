# IA Gold Signals — puesta en marcha

App web (se instala en el celular como el Journal) donde tus clientes con suscripción ven la señal diaria
del oro y del Nasdaq. Usa el **mismo Firebase del Journal**, con cuentas y aprobaciones aparte.

## 1. Reglas de Firebase (una vez)
Firebase → Firestore Database → **Reglas** → pega el bloque de `reglas_firestore_ia.txt`
dentro de `match /databases/{database}/documents { ... }` (sin borrar lo que ya tienes) → **Publicar**.

## 2. Publicar la web (una vez)
1. En GitHub crea un repositorio nuevo, por ejemplo **IA-GOLD-SIGNALS** (público).
2. **Add file → Upload files** y sube todo lo de esta carpeta (index.html, sw.js, manifest, iconos).
3. **Settings → Pages → Branch: main / root → Save**. En 1–2 minutos queda en
   `https://proyectossmr.github.io/IA-GOLD-SIGNALS/`.
4. Si al entrar sale «dominio no autorizado»: Firebase → Authentication → Configuración →
   Dominios autorizados → agrega `proyectossmr.github.io` (si el Journal ya está en GitHub Pages, ya está).

## 3. El indicador para los clientes (una vez, y cada vez que lo actualices)
1. Abre `IA_Senales_Pro.mq5` (viene en la app IA Oro) en **MetaEditor** y pulsa **F7 (Compilar)**.
2. Sube el `IA_Senales_Pro.ex5` que se crea (carpeta MQL5\Experts) a este mismo repositorio.
   Así tus clientes lo descargan desde la pestaña «Indicador MT5». Nunca compartas el `.mq5`.

## 4. Que tu PC publique la señal
En la app **IA Oro → Configuración → IA GOLD SIGNALS**: escribe tu usuario administrador del Journal y tu
contraseña → **Conectar** → marca «Publicar las señales en IA Gold Signals» → Guardar.
La contraseña no se guarda (solo un permiso de acceso). Pulsa «Calcular ahora» para la primera publicación.

## 5. Vender una suscripción
1. El cliente entra a la web → **Crear cuenta** (o entra con su usuario del Journal) → recibe **7 días de prueba gratis**.
2. Antes de que termine, te paga y te escribe por WhatsApp con su usuario (la app le muestra el botón).
3. Entras a la web con tu usuario administrador → pestaña **Clientes** → **+30 días** (mensual) o **+1 año** (anual).
4. Al vencer, pierde el acceso solo (web y MT5). Para renovar, otra vez **+30 días** o **+1 año**.
5. El precio que ve el cliente se cambia en `index.html`, en la línea `const PRECIO = ...`.
