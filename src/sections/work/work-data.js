// The projects shown in the Work section, top of the stack first.
// Edit this file to change the cards: no other code needs to change.
//
//   tag      The little paper label at the top: a client logo name or "Personal Project".
//   logo     true shows the BrandContext mark before the label.
//   title    The card's big line (Newspaper font, so letters only read best).
//   summary  One or two sentences.
//   tags     Short labels, shown in capitals.
//   colour   Card colour (from the Figma "casestudy cards" set, 237:10674).
//   shot     A screenshot: put the raw image in assets-src/work/, run `npm run assets`, then
//            use "/assets/work/<name>.webp". Leave null for the blank paper placeholder.
//   href     Where the card goes (a case-study page or an external link).
//
// PLACEHOLDER CONTENT: this is the copy from Figma's Final Design page, where every card
// still carries the same sample text. Replace it once the case studies are written.

const sample = {
  title: 'Making Lenskart’s wallet explain itself',
  summary:
    'Cut overdue tasks by 45% and pushed task completion rates to 85% through a research-led task management system built for enterprise scale.',
  tags: ['Enterprise SaaS', 'Enterprise SaaS', 'Enterprise SaaS'],
  shot: null,
  href: '#work',
};

export const WORK = [
  { ...sample, tag: 'BrandContext', logo: true, colour: '#5ba5ff' },
  { ...sample, tag: 'Personal Project', logo: false, colour: '#529e0b' },
  { ...sample, tag: 'BrandContext', logo: true, colour: '#ff5b5b' },
  { ...sample, tag: 'BrandContext', logo: true, colour: '#5ba5ff' },
  { ...sample, tag: 'Personal Project', logo: false, colour: '#122872' },
];
