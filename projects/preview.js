const preview = document.querySelector('.project-preview');
const title = preview.querySelector('h2');
const image = preview.querySelector('img');
const caption = preview.querySelector('.project-preview-caption');
let activePhoto;

if (typeof preview.showModal === 'function') {
  for (const photo of document.querySelectorAll('.project-photo')) {
    photo.setAttribute('aria-haspopup', 'dialog');
    photo.addEventListener('click', (event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      event.preventDefault();
      activePhoto = photo;
      const thumbnail = photo.querySelector('img');
      title.textContent = photo.closest('article').querySelector('h2').textContent;
      image.alt = thumbnail.alt;
      image.src = photo.href;
      caption.textContent = photo.closest('figure').querySelector('figcaption')?.textContent ?? '';
      caption.hidden = !caption.textContent;
      preview.showModal();
    });
  }

  preview.addEventListener('close', () => activePhoto?.focus({ preventScroll: true }));
}
