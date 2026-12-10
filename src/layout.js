import { dirname, relative, sep } from 'node:path';

export const pages = [
  { directory: '', label: 'Home' },
  { directory: 'about', label: 'About Me' },
  { directory: 'projects', label: 'Projects' },
  { directory: 'personal-info', label: 'Personal Info' },
  { directory: 'contact', label: 'Contact' },
];

const footer = `
    <footer class="site-footer site-width">
      <span>Ali Kalbiyev</span>
      <!-- Replace the GitHub home URL with the portfolio repository URL. -->
      <a class="repository-link" href="https://github.com/">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 16H6a2 2 0 0 0 0 4h13V4H6a2 2 0 0 0-2 2v12m4-9h7m-7 3h4" />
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
  return {
    name: 'portfolio-layout',
    transformIndexHtml: {
      order: 'pre',
      handler(html, { filename }) {
        const pageDirectory = dirname(filename);
        const currentDirectory = relative(root, pageDirectory).replaceAll(sep, '/');
        const pathToRoot = relative(pageDirectory, root).replaceAll(sep, '/') || '.';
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
    <link rel="preload" as="font" href="${pathToRoot}/src/assets/fraunces-latin.woff2" type="font/woff2" crossorigin>
    <link rel="preload" as="image" href="${pathToRoot}/src/assets/paper-grain.png">
    <link rel="stylesheet" href="${pathToRoot}/src/style.css">
  </head>`)
          .replace('<!-- site-header -->', header.trimStart())
          .replace('<!-- site-footer -->', `${footer.trimStart()}\n    ${loadingOverlay}`);
      },
    },
  };
}
