# Vespi Contributions · guía rápida

Vespi Contributions sirve para dejar registrado que alguien ayudó a otra persona. Una persona pide la ayuda, otra cuenta lo que entregó y la primera lo reconoce. Cada paso lo firma quien lo da, con su propia cuenta de Stellar. Esta guía acompaña al snapshot de la Semana 4 y al [README en inglés](./README.md).

## Antes de empezar

- **Dos redes.** Testnet sirve para ensayar. Mainnet es la red real: una transacción firmada ahí no se puede deshacer, y lo que marques como público queda público. Antes de firmar, comprueba que la app diga la red que quieres.
- **Cómo vas a firmar.** Con una billetera de Stellar que ya tengas, o con una cuenta de Vespi protegida por una passkey de tu dispositivo.
  - **Varial**: extensión de navegador, en computador. Andrés, del equipo de Vespi, la usó el 1 de diciembre de 2026 para firmar una REQUEST en mainnet.
  - **LOBSTR**: extensión de escritorio más aprobación en la app del teléfono. Solo mainnet. Sirve para responder a un enlace que ya existe (aportar o aceptar); no sirve para crear la solicitud. Hasta ahora se probó con pruebas automáticas, no con una persona en dispositivos reales. No funciona directo desde Safari en iPhone.
  - **Passkey**: para quien no tiene billetera. El patrocinador de Vespi paga las reservas de la cuenta y las comisiones.
- **Idioma.** La app usa el idioma de tu navegador (español si tu navegador está en español). Para forzarlo, agrega `?lang=es` o `?lang=en` al enlace.

## Registrar una ayuda real en mainnet

Entra a [vespi.xyz/app](https://vespi.xyz/app) y elige pedir un aporte.

1. **Pedir.** Quien necesita la ayuda describe lo que espera y revisa qué texto será público. Puede indicar la cuenta de quien ayudará si ya la conoce; eso produce un enlace de invitación firmado. Antes de firmar, mira la red y la cuenta que muestra la billetera. Firma la solicitud (**REQUEST**) con Varial o con su passkey y comparte el enlace por el medio que prefiera. El servidor no restringe quién puede responder, y solo quien pidió puede firmar ACCEPT.
2. **Aportar.** Quien ayuda abre el enlace con su propia cuenta, comprueba la solicitud, cuenta lo que realmente entregó y firma **CONTRIBUTE**. En mainnet todavía no se adjunta evidencia al recibo; si quieren mostrar algo, compártanlo aparte y solo si ambas personas lo aceptan. Después devuelve el enlace de la entrega.
3. **Aceptar.** Quien pidió abre la entrega y mira si la reconoce. Si la reconoce, firma **ACCEPT**. Si el trabajo no está listo o el texto no refleja lo que pasó, no firma: lo habla con la otra persona y se corrige.
4. **Compartir.** La cadena terminada tiene su propia página pública. Los tres pasos deben mostrar cuentas, digests y transacciones de **mainnet**. Una persona externa puede leer los recibos. Para verificarlos de forma independiente hace falta el paquete exportado, como explica la sección «Verificar una cadena».

## Qué queda público

Cada persona firma solo su paso. Stellar guarda la huella (el digest) del recibo y la transacción, no el texto completo ni los archivos. El recibo en JSON lo sirve la app y se exporta a un paquete público para que se pueda verificar sin depender del servidor de Vespi. El registro muestra que esas cuentas firmaron esas declaraciones en ese orden. No prueba quién es la persona, ni si el trabajo fue bueno o útil, ni que lo dicho sea verdad.

## Tu opinión

Si hiciste una solicitud y no eres del equipo de Vespi, puedes dejar tu opinión en [Vespi – Tu opinión](https://docs.google.com/document/d/1wLvntvlbVzt2ky2jEa3zExHl3m518x8S2eIzFusjRmM/edit).

El documento pide un nombre público; tres preguntas (¿te fue difícil solicitar ayuda y firmar?; ¿para qué lo usarías, si lo usaras?; y ¿quieres agregar algo más?); y una declaración de que no eres del equipo de Vespi. No se pide una opinión favorable.

## Verificar una cadena

Necesitas Node.js 24 (`24.x`) y un clon limpio del [repositorio público](https://github.com/andresanemic/vespi). En Windows, clona en una ruta corta o ejecuta antes `git config --global core.longpaths true`; si no, Git puede omitir archivos de recibos y el verificador responderá `missing-receipt-file`. En PowerShell, usa `npm.cmd` si `npm.ps1` está bloqueado.

Reemplaza `ROOT` por el digest de la solicitud de la cadena. Para la cadena de referencia del equipo es `994fb550c6fa11280b2d30228a956e8d75bd836c9ead3d77973caa71b6fa6886`.

```sh
npm ci --prefix verifier
node verifier/verify.mjs --network mainnet --root ROOT contributions/receipts/mainnet/ROOT
```

Con `--offline` solo se revisa la evidencia local. Las respuestas posibles:

- `VERIFIED` (código 0): pasaron las comprobaciones locales y las de Horizon.
- `CHECKED OFFLINE` (0): pasaron las locales, sin consultar Horizon.
- `REJECTED <motivo>` (1): la evidencia no es válida, y el motivo dice por qué.
- `UNAVAILABLE` (2): Horizon no dio una respuesta utilizable. Reintenta más tarde.

Las instrucciones completas están en el [README del verificador](https://github.com/andresanemic/vespi/tree/verifier-2026-11-30/verifier). Ese paquete cubre la cadena de referencia del equipo de la Semana 2. Las tres cadenas del piloto de la Semana 4 tienen su propio paquete en `receipts/mainnet/`, y las tres devolvieron `VERIFIED` contra Horizon de mainnet: [cadena 1](receipts/mainnet/9c15a650b4fce06481061e5d37fb75809e69552d48711d626b70a18f59bf708a), [cadena 2](receipts/mainnet/ac4aed74b6453ca74b0888d6a87b69329d56b4288859dea12bf24031de16865b) y [cadena 3](receipts/mainnet/465c66a164fbd5ec3024b48a54660138bf29217f78f935e1de8374ecf41f53d7). Resultados en [PILOT_RESULTS.md](../verifier/PILOT_RESULTS.md).

## Si algo se detiene

- Si no aparece la cuenta correcta, o la red dice testnet cuando querías mainnet, vuelve atrás antes de firmar.
- Si la billetera no confirma, abre otra vez el mismo enlace y mira el estado de la cadena antes de reintentar. Una respuesta de red perdida no significa que la transacción haya fallado.
- Si aparece «Waiting for authorization», pide a quien hizo la solicitud el enlace de invitación firmado de esa asignación, o usa el enlace abierto cuando no se fijó una cuenta destinataria.
- Si el patrocinio se agota, la operación se detiene: tiene límites por operación y un presupuesto global.

## Límites que conviene conocer

Las dependencias tienen un solo aviso alto (GHSA-mrhx-c7xc-m3w5, CVSS 8.2 v4) en 11 paquetes. Viene de `zod` 3, que entra por Stellar Wallets Kit, y sigue sin arreglo. Está explicado en el README, sección Known issues.
