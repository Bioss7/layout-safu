(() => {
  function initGallery(root) {
    if (root.dataset.initialized) return;
    const viewport = root.querySelector(".js-center-gallery-viewport");
    const image = root.querySelector(".js-center-gallery-image");
    const count = root.querySelector(".js-center-gallery-count");
    const list = root.querySelector(".js-center-gallery-dots");
    const previous = root.querySelector(".js-center-gallery-prev");
    const next = root.querySelector(".js-center-gallery-next");
    if (!viewport || !image || !count || !list || !previous || !next) return;
    root.dataset.initialized = "true";
    // В Figma предоставлен один снимок. Шесть позиций демонстрации используют его повторно.
    const photos = Array.from({ length: 6 }, () => ({
      src: image.getAttribute("src"),
      alt: image.alt,
    }));
    let current = 0;
    let pointer = null;
    const dots = photos.map((photo, index) => {
      const item = document.createElement("li");
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "slider-dots__dot";
      dot.setAttribute("aria-controls", viewport.id);
      dot.setAttribute("aria-label", `Фотография ${index + 1}`);
      dot.addEventListener("click", () => selectPhoto(index));
      item.append(dot);
      list.append(item);
      return dot;
    });
    function selectPhoto(index) {
      current = (index + photos.length) % photos.length;
      image.src = photos[current].src;
      image.alt = photos[current].alt;
      count.textContent = `Фотогалерея · ${current + 1} / ${photos.length}`;
      const start = Math.max(0, Math.min(current - 2, photos.length - 5));
      dots.forEach((dot, index) => {
        const selected = index === current;
        dot.parentElement.hidden = index < start || index >= start + 5;
        dot.classList.toggle("slider-dots__dot--active", selected);
        dot.classList.toggle("slider-dots__dot--edge", index === start + 4 && !selected);
        if (selected) dot.setAttribute("aria-current", "true");
        else dot.removeAttribute("aria-current");
      });
      // При сдвиге окна точек сохраняем клавиатурный фокус на выбранной фотографии.
      const focused = document.activeElement;
      if (dots.includes(focused) && focused.parentElement.hidden) dots[current].focus();
    }
    previous.addEventListener("click", () => selectPhoto(current - 1));
    next.addEventListener("click", () => selectPhoto(current + 1));
    root.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      if (event.key === "Home") selectPhoto(0);
      else if (event.key === "End") selectPhoto(photos.length - 1);
      else selectPhoto(current + (event.key === "ArrowRight" ? 1 : -1));
    });
    viewport.addEventListener("pointerdown", (event) => {
      if (!event.isPrimary || (event.pointerType === "mouse" && event.button !== 0)) return;
      pointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      viewport.setPointerCapture(event.pointerId);
    });
    viewport.addEventListener("pointerup", (event) => {
      if (!pointer || pointer.id !== event.pointerId) return;
      const horizontal = event.clientX - pointer.x;
      const vertical = event.clientY - pointer.y;
      pointer = null;
      if (Math.abs(horizontal) >= 40 && Math.abs(horizontal) > Math.abs(vertical))
        selectPhoto(current + (horizontal < 0 ? 1 : -1));
    });
    viewport.addEventListener("pointercancel", () => {
      pointer = null;
    });
    viewport.addEventListener("lostpointercapture", () => {
      pointer = null;
    });
    selectPhoto(0);
  }
  function init() {
    document.querySelectorAll(".js-center-gallery").forEach(initGallery);
  }
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();
