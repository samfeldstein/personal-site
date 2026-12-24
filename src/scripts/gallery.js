const dialog = document.querySelector(".lightbox");
const thumbs = [...document.querySelectorAll(".thumb")];

if (dialog && thumbs.length && typeof dialog.showModal === "function") {
  const image = dialog.querySelector(".lightbox-image");
  const title = dialog.querySelector(".lightbox-title");
  const place = dialog.querySelector(".lightbox-place");
  const date = dialog.querySelector(".lightbox-date");
  let current = 0;

  const at = (index) => (index + thumbs.length) % thumbs.length;

  // Loads the file that fits the full-screen size and returns its address, ready to show.
  const load = async (index) => {
    const file = new Image();
    file.sizes = "90vw";
    file.srcset = thumbs[index].querySelector("img").srcset;
    await file.decode();
    return file.currentSrc;
  };

  const sharpen = async (index) => {
    try {
      const file = await load(index);
      if (index !== current || !dialog.open) return;
      image.src = file;
      await load(at(index + 1));
    } catch {
      // The thumbnail's file stays.
    }
  };

  // The thumbnail's file has usually loaded, so the photo shows at once, and the sharper one replaces it.
  const showPhoto = (index) => {
    const thumbnail = thumbs[index].querySelector("img");
    // Not loaded yet: show no photo rather than the last one under this caption.
    if (!thumbnail.complete || !thumbnail.naturalWidth) image.removeAttribute("src");
    image.src = thumbnail.currentSrc || thumbnail.src;
    sharpen(index);
  };

  const show = (index, pointer = false) => {
    current = at(index);
    const thumb = thumbs[current];
    const source = thumb.querySelector("img");
    image.setAttribute("width", source.getAttribute("width"));
    image.setAttribute("height", source.getAttribute("height"));
    image.style.setProperty("--r", source.getAttribute("width") / source.getAttribute("height"));
    image.alt = source.alt;
    title.textContent = thumb.dataset.title || source.alt;
    place.textContent = thumb.dataset.place || "";
    date.textContent = thumb.dataset.date || "";
    if (!dialog.open) {
      dialog.showModal();
      if (pointer) dialog.focus();
    }
    showPhoto(current);
  };

  thumbs.forEach((thumb, index) => {
    thumb.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      show(index, event.detail > 0);
    });
  });

  dialog.querySelector(".lightbox-prev").addEventListener("click", () => show(current - 1));
  dialog.querySelector(".lightbox-next").addEventListener("click", () => show(current + 1));

  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowLeft") show(current - 1);
    if (event.key === "ArrowRight") show(current + 1);
  });

  window.addEventListener("resize", () => {
    if (dialog.open) sharpen(current);
  });

  dialog.addEventListener("close", () => thumbs[current].focus());

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog || event.target === dialog.querySelector("figure")) dialog.close();
  });
}
