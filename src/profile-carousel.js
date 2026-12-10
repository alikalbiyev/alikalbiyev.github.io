export function setupProfileCarousel(carousel) {
  const photos = Array.from(carousel.querySelectorAll('.profile-photo'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = index => (index + photos.length) % photos.length;
  let current = 0;

  carousel.addEventListener('click', event => {
    const photo = event.target.closest('.profile-photo');
    if (!photo || carousel.querySelector('[data-wrap]')) return;

    const direction = photo.dataset.position === 'previous' ? -1 : 1;
    if (!reducedMotion.matches) {
      photos[wrap(current - direction)].dataset.wrap = direction === 1 ? 'next' : 'previous';
    }
    current = wrap(current + direction);

    for (const [index, slide] of photos.entries()) {
      const position = index === current ? 'current' : index === wrap(current - 1) ? 'previous' : 'next';
      slide.dataset.position = position;
      const label = `Photo ${index + 1} of ${photos.length}`;
      slide.setAttribute('aria-label', position === 'current' ? `${label}. Show next photo` : `Show ${label.toLowerCase()}`);
    }

    if (event.detail === 0) photos[current].focus({ preventScroll: true });
  });

  function finishWrap(event) {
    if (event.animationName === 'wrap-profile-photo') delete event.target.dataset.wrap;
  }
  carousel.addEventListener('animationend', finishWrap);
  carousel.addEventListener('animationcancel', finishWrap);
}
