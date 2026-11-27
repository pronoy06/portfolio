// Entry point. Each section of the page lives in src/sections/<name>/ with its own JS and CSS.
import './core/smooth.js'; // smooth wheel scrolling for the whole page
import './sections/loader/loader.js';
import './sections/hero/hero.js';
import './sections/nav/nav.js';
import './sections/note/note.js';
import './sections/work/work.js';
import './sections/kind-words/kind-words.js';
import './sections/footer/footer.js';

// Headings arrive word by word as they scroll into view (after the loader has gone).
import { watchReveals } from './core/reveal.js';
import { loaderDone } from './sections/loader/loader.js';
watchReveals(loaderDone);
