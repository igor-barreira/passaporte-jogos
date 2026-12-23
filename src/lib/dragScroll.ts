/* Faixas com rolagem lateral (.scroll-x): no computador, arrastar com o mouse e
   usar a roda do mouse também rolam para o lado. No toque, o navegador já faz isso. */
export function initDragScroll() {
  let el: HTMLElement | null = null, startX = 0, startLeft = 0, moved = false;

  addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const box = (e.target as HTMLElement).closest<HTMLElement>(".scroll-x");
    if (!box || box.scrollWidth <= box.clientWidth) return;
    el = box; startX = e.clientX; startLeft = box.scrollLeft; moved = false;
  });
  addEventListener("pointermove", (e) => {
    if (!el) return;
    const dx = e.clientX - startX;
    if (!moved && Math.abs(dx) < 5) return;
    if (!moved) { moved = true; el.classList.add("dragging"); }
    el.scrollLeft = startLeft - dx;
  });
  const end = () => {
    if (!el) return;
    const box = el; el = null;
    if (moved) {
      box.classList.remove("dragging");
      // o clique que vem logo depois de arrastar não deve apertar o chip
      const swallow = (ev: MouseEvent) => { ev.stopPropagation(); ev.preventDefault(); };
      addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", swallow, true), 0);
    }
  };
  addEventListener("pointerup", end);
  addEventListener("pointercancel", end);

  // roda do mouse (vertical) vira rolagem lateral enquanto a faixa ainda pode andar
  addEventListener("wheel", (e) => {
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const box = (e.target as HTMLElement).closest<HTMLElement>(".scroll-x");
    if (!box || box.scrollWidth <= box.clientWidth) return;
    const max = box.scrollWidth - box.clientWidth;
    if ((e.deltaY > 0 && box.scrollLeft >= max - 1) || (e.deltaY < 0 && box.scrollLeft <= 0)) return;
    e.preventDefault();
    box.scrollLeft += e.deltaY;
  }, { passive: false });
}
