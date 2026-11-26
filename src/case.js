// Entry for the case study pages (/work/<slug>/). The page itself is built from
// case-studies/<slug>.md by scripts/vite-work.mjs; this only adds styles and motion.
import './styles/base.css';
import './sections/case/case.css';
import { watchReveals } from './core/reveal.js';

watchReveals();
