import './style.css';
import { setupWorldReturn } from './world-state.js';

const returnLink = document.querySelector('.scrapbook-header a.return-button');
if (returnLink) setupWorldReturn(returnLink);
