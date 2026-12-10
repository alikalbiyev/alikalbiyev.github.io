import grainUrl from './assets/paper-grain.png';

const root = document.documentElement;

export function waitForPageStyles() {
  const grain = new Image();
  grain.src = grainUrl;
  const headings = Array.from(document.querySelectorAll('h1, h2'), heading => heading.textContent).join(' ');
  const photos = Array.from(document.querySelectorAll('.profile-carousel img'), photo => photo.decode());
  return Promise.allSettled([document.fonts.load('600 1rem Fraunces', headings), grain.decode(), ...photos]);
}

export function coverPage() {
  root.classList.remove('page-revealing');
  root.classList.add('page-loading');
}

export function revealPage(transition = false) {
  if (transition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('page-revealing');
  }
  root.classList.remove('page-loading');
}
