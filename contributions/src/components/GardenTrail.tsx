"use client";

import { useEffect, useRef } from "react";

type Point = { x: number; y: number; r: number; alpha: number; seed: number };

// Port of the sampled, noisy blob trail in playground/patrones/08-orbit-flora.
// The bright treatment is drawn once; a decaying organic mask reveals it.
export default function GardenTrail({ imageSrc, mirrored=false }: { imageSrc: string; mirrored?:boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const hero = canvas?.closest<HTMLElement>(".hero, .v-jardin-interactivo");
    const mq = window.matchMedia("(max-width:760px)");
    // En movil el trail no existe: ni arranca ni escucha ni pinta. El corte es el del sitio.
    if (!canvas || !hero || mq.matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    const mask = document.createElement("canvas"), variant = document.createElement("canvas");
    const maskCtx = mask.getContext("2d"), variantCtx = variant.getContext("2d");
    if (!ctx || !maskCtx || !variantCtx) return;
    const image = new Image(); image.src = imageSrc;
    let width = 1, height = 1, scale = 1, radius = 0, hovering = false, visible = true, drawn = false, time = 0, lastX: number | null = null, lastY: number | null = null, raf = 0;
    const points: Point[] = [];

    function paintVariant() {
      if (!image.complete || !image.naturalWidth) return;
      const ratio = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const sw = width / ratio, sh = height / ratio;
      const focus = width / height < .8 ? .66 : .62;
      variantCtx!.clearRect(0, 0, width, height);
      variantCtx!.filter = "brightness(1.23) saturate(1.08)";
      variantCtx!.save();
      if(mirrored){variantCtx!.translate(width,0);variantCtx!.scale(-1,1);}
      variantCtx!.drawImage(image, (image.naturalWidth - sw) * focus, (image.naturalHeight - sh) * .5, sw, sh, 0, 0, width, height);
      variantCtx!.restore();
      variantCtx!.filter = "none";

    }
    // El rectangulo del hero se mide una vez y se guarda. Antes `add()` llamaba a
    // `getBoundingClientRect()` en cada `pointermove`, o sea una lectura de layout
    // sincronica por cada movimiento del puntero sobre el hero: eso obliga al navegador
    // a recalcular antes de seguir, y es justo lo que se siente como repintado.
    let box = { left: 0, top: 0, width: 0, height: 0 };
    function measure() {
      const r = hero!.getBoundingClientRect();
      box = { left: r.left, top: r.top, width: r.width, height: r.height };
      return box;
    }
    function resize() {
      const r = measure(); scale = Math.min(1, 1200 / r.width);
      const w = Math.max(1, Math.round(r.width * scale)), h = Math.max(1, Math.round(r.height * scale));
      if (w === width && h === height) return;
      width = w; height = h; canvas!.width = w; canvas!.height = h; mask.width = w; mask.height = h; variant.width = w; variant.height = h; paintVariant();
    }
    function blob(context: CanvasRenderingContext2D, p: Point) {
      if (p.r < 2) return;
      const mids = [];
      for (let i = 0; i < 24; i++) {
        const a = i / 24 * Math.PI * 2;
        const noise = Math.sin(a * 3 + time * 1.4 + p.seed) * .45 + Math.sin(a * 5 - time * .9 + p.seed * 2.3) * .3 + Math.cos(a * 2 + time * 1.8 + p.seed * .7) * .25;
        const rad = p.r + noise * 32 * p.r / 92;
        mids.push({ x: p.x + Math.cos(a) * rad, y: p.y + Math.sin(a) * rad });
      }
      context.beginPath(); context.moveTo((mids[0].x + mids[1].x) / 2, (mids[0].y + mids[1].y) / 2);
      for (let i = 0; i < mids.length; i++) { const a = mids[i], b = mids[(i + 1) % mids.length]; context.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2); }
      context.closePath(); context.fill();
    }
    function add(clientX: number, clientY: number) {
      if (!box.height) return;
      // Antes el trail se cortaba en seco al 83% de la altura del hero. Como el hero
      // llena la pantalla, eso dejaba una franja muerta justo en el borde inferior y el
      // efecto se veia apagarse de golpe. Ahora la misma intencion --no manchar el
      // borde-- se cumple con una atenuacion: se desvanece en vez de desaparecer.
      const edge = (clientY - box.top) / box.height;
      if (edge < 0 || edge > 1) return;
      const fade = edge < .76 ? 1 : Math.max(0, (1 - edge) / .24);
      if (fade <= .02) return;
      const x = (clientX - box.left) * scale, y = (clientY - box.top) * scale;
      if (radius > 5 && (lastX === null || Math.hypot(x - lastX, y - lastY!) > 8 * scale)) {
        if (points.length >= 60) points.shift();
        points.push({ x, y, r: radius, alpha: fade, seed: Math.random() * 100 }); lastX = x; lastY = y;
      }
    }
    function move(event: PointerEvent) {
      if ((event.target as Element).closest("a,button,input,form,.os-window,.taskbar")) return;
      hovering = true; add(event.clientX, event.clientY); if (!raf) tick();
    }
    // Al entrar el puntero se vuelve a medir: entre el ultimo scroll y este momento pudo
    // cambiar cualquier cosa, y una medida vieja desplaza el rastro entero.
    function leave() { hovering = false; lastX = null; lastY = null; if (!raf && radius) tick(); }
    function enter() { measure(); hovering = true; if (!raf) tick(); }
    function down(event: PointerEvent) { if (event.pointerType === "touch") { hovering = true; add(event.clientX, event.clientY); if (!raf) tick(); } }
    let lastScrollY = window.scrollY;
    function tick() {
      raf = 0;
      if (!visible || document.hidden) { radius = 0; leave(); points.length = 0; ctx!.clearRect(0, 0, width, height); return; }
      if (window.scrollY !== lastScrollY) { lastScrollY = window.scrollY; measure(); }
      radius += ((hovering ? 140 * scale : 0) - radius) * (hovering ? .14 : .04);
      if (radius < .1) radius = 0;
      for (let i = points.length - 1; i >= 0; i--) { points[i].alpha *= .95; points[i].r *= .995; if (points[i].alpha < .01) points.splice(i, 1); }
      if (radius === 0 && points.length === 0) { if (drawn) ctx!.clearRect(0, 0, width, height); drawn = false; return; }
      if (points.length || !hovering || radius < 139 * scale) raf = requestAnimationFrame(tick);
      time += .016; maskCtx!.clearRect(0, 0, width, height); maskCtx!.fillStyle = "#fff";
      for (const p of points) { maskCtx!.globalAlpha = p.alpha; blob(maskCtx!, p); } maskCtx!.globalAlpha = 1;
      ctx!.clearRect(0, 0, width, height); ctx!.globalCompositeOperation = "source-over"; ctx!.drawImage(variant, 0, 0);
      ctx!.globalCompositeOperation = "destination-in"; ctx!.drawImage(mask, 0, 0); ctx!.globalCompositeOperation = "source-over"; drawn = true;
    }
    image.addEventListener("load", paintVariant); resize();
    hero.addEventListener("pointerenter", enter); hero.addEventListener("pointermove", move); hero.addEventListener("pointerleave", leave); hero.addEventListener("pointerdown", down, { passive: true }); hero.addEventListener("pointerup", leave, { passive: true });
    // El rectangulo se refresca desde el propio rAF comparando `scrollY`, que es una
    // lectura barata, en vez de con un escucha de desplazamiento: el Lore del area
    // prohibe escuchar ese evento porque corre fuera del frame y es la via tipica del
    // jank. Aqui ya hay un bucle por frame, asi que medir solo cuando el scroll cambio
    // sale gratis y no agrega ningun escucha.
    window.addEventListener("resize", resize);
    const observer = new IntersectionObserver(entries => { visible = entries[0].isIntersecting; }); observer.observe(hero);
    // Si la ventana cruza a movil con el trail ya corriendo, se apaga completo: sin el
    // guarda de montaje este cruce dejaba el bucle dibujando a un canvas oculto.
    const stop = () => { cancelAnimationFrame(raf); observer.disconnect(); image.removeEventListener("load", paintVariant); hero.removeEventListener("pointerenter", enter); hero.removeEventListener("pointermove", move); hero.removeEventListener("pointerleave", leave); hero.removeEventListener("pointerdown", down); hero.removeEventListener("pointerup", leave); window.removeEventListener("resize", resize); mq.removeEventListener("change", onMQ); };
    const onMQ = () => { if (mq.matches) stop(); };
    mq.addEventListener("change", onMQ);
    tick();
    return stop;
  }, [imageSrc,mirrored]);
  return <canvas className="hero-morph" ref={canvasRef} aria-hidden="true" />;
}


