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
      <span>Your Name</span>
      <!-- Replace the GitHub home URL with the portfolio repository URL. -->
      <a class="repository-link" href="https://github.com/">
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 16H6a2 2 0 0 0 0 4h13V4H6a2 2 0 0 0-2 2v12m4-9h7m-7 3h4" />
        </svg>
        GitHub
      </a>
    </footer>`;

export function portfolioLayout(root) {
  return {
    name: 'portfolio-layout',
    transformIndexHtml(html, { filename }) {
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

      return html.replace('<!-- site-header -->', header.trimStart())
        .replace('<!-- site-footer -->', footer.trimStart());
    },
  };
}
