import { readFileSync } from 'node:fs';
import { dirname, relative, resolve, sep } from 'node:path';

export const pages = [
  { directory: '', label: 'Home' },
  { directory: 'about', label: 'About Me' },
  { directory: 'projects', label: 'Projects' },
  { directory: 'personal-info', label: 'Personal Interests' },
  { directory: 'contact', label: 'Contact' },
];

const footer = `
    <footer class="site-footer site-width">
      <span>© 2026 Ali Kalbiyev</span>
      <a class="repository-link" href="https://github.com/alikalbiyev/alikalbiyev.github.io" target="_blank" rel="noopener noreferrer">
        <svg aria-hidden="true" viewBox="0 0 16 16" fill="currentColor">
          <path d="M6.766 11.328c-2.063-.25-3.516-1.734-3.516-3.656 0-.781.281-1.625.75-2.188-.203-.515-.172-1.609.063-2.062.625-.078 1.468.25 1.968.703.594-.187 1.219-.281 1.985-.281.765 0 1.39.094 1.953.265.484-.437 1.344-.765 1.969-.687.218.422.25 1.515.046 2.047.5.593.766 1.39.766 2.203 0 1.922-1.453 3.375-3.547 3.64.531.344.89 1.094.89 1.954v1.625c0 .468.391.734.86.547C13.781 14.359 16 11.53 16 8.03 16 3.61 12.406 0 7.984 0 3.563 0 0 3.61 0 8.031a7.88 7.88 0 0 0 5.172 7.422c.422.156.828-.125.828-.547v-1.25c-.219.094-.5.156-.75.156-1.031 0-1.64-.562-2.078-1.609-.172-.422-.36-.672-.719-.719-.187-.015-.25-.093-.25-.187 0-.188.313-.328.625-.328.453 0 .844.281 1.25.86.313.452.64.655 1.031.655s.641-.14 1-.5c.266-.265.47-.5.657-.656" />
        </svg>
        GitHub
      </a>
    </footer>`;

const loadingOverlay = '<div class="page-loading-overlay" role="status"><span>Loading portfolio…</span></div>';
const loadingHead = `
    <style>
      html.page-loading:root { background: #fff3d8; }
      .page-loading body > :not(.page-loading-overlay) { visibility: hidden; }
      .page-loading-overlay {
        position: fixed;
        inset: 0;
        z-index: 3;
        display: none;
        place-items: center;
        background: #fff3d8;
        color: #253b32;
        font: 600 .9rem system-ui, sans-serif;
      }
      .page-loading .page-loading-overlay { display: grid; }
      .page-loading-overlay span {
        padding: .65rem 1rem;
        background: #f5e4bf;
        clip-path: polygon(0 5%, 27% 0, 62% 4%, 98% 0, 100% 92%, 73% 100%, 35% 95%, 2% 100%);
        opacity: 0;
      }
      .page-loading .page-loading-overlay span { animation: loading-label 0s 180ms forwards; }
      @keyframes loading-label { to { opacity: 1; } }
    </style>
    <script>
      document.documentElement.classList.add('page-loading');
      window.addEventListener('error', (event) => {
        if (event.target?.tagName === 'SCRIPT' && event.target.type === 'module') {
          document.documentElement.classList.remove('page-loading');
        }
      }, true);
    </script>`;

export function portfolioLayout(root) {
  let productionBuild;
  return {
    name: 'portfolio-layout',
    configResolved(config) {
      productionBuild = config.command === 'build';
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        const pageDirectory = dirname(filename);
        const currentDirectory = relative(root, pageDirectory).replaceAll(sep, '/');
        const pathToRoot = relative(pageDirectory, root).replaceAll(sep, '/') || '.';
        if (productionBuild) {
          html = html.replace('<link rel="stylesheet" href="./style.css">', () => {
            const styles = readFileSync(resolve(pageDirectory, 'style.css'), 'utf8');
            return `<style>${styles}</style>`;
          });
        }
        const links = pages.map(({ directory, label }) => {
          const href = directory ? `${pathToRoot}/${directory}/` : `${pathToRoot}/`;
          const current = directory === currentDirectory ? ' aria-current="page"' : '';
          return `          <li><a href="${href}"${current}>${label}</a></li>`;
        });
        const header = `
    <header class="site-header site-width">
      <nav aria-label="Primary">
        <ul>
${links.join('\n')}
        </ul>
      </nav>
    </header>`;

        return html.replace('</head>', `${loadingHead}
    <link rel="preload" as="font" href="${pathToRoot}/src/assets/fonts/fraunces-latin.woff2" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="${pathToRoot}/src/styles/main.css">
  </head>`)
          .replace('<!-- site-header -->', header.trimStart())
          .replace('<!-- site-footer -->', `${footer.trimStart()}\n    ${loadingOverlay}`);
      },
    },
  };
}

export function preloadWorld(root) {
  return {
    name: 'preload-world',
    transformIndexHtml: {
      order: 'post',
      handler(_html, { filename, bundle }) {
        if (!bundle || relative(root, dirname(filename))) return;
        // Only Home preloads the dynamic world bundle. Scrapbook pages stay lightweight.
        const world = Object.values(bundle).find(chunk => chunk.type === 'chunk'
          && chunk.isDynamicEntry && chunk.name === 'view');
        if (world) return [{ tag: 'link', attrs: { rel: 'modulepreload', href: `./${world.fileName}`, crossorigin: true } }];
      },
    },
  };
}
