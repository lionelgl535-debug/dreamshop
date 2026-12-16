import './page-menu.js';

const page = document.body;

const chapters = [...document.querySelectorAll('.story-chapter')];
const plates = [...document.querySelectorAll('.story-plate')];
const links = [...document.querySelectorAll('.story-links a')];
const wideStory = matchMedia('(min-width: 901px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let currentChapter = 0;
let frame;

function selectChapter(index) {
  const previous = plates[currentChapter];
  const next = plates[index];
  for (const plate of plates) {
    plate.removeAttribute('data-entering');
    plate.removeAttribute('data-leaving');
  }
  previous.removeAttribute('data-current');
  links[currentChapter].removeAttribute('aria-current');
  currentChapter = index;
  next.setAttribute('data-current', '');
  links[index].setAttribute('aria-current', 'location');
  if (!reducedMotion.matches) {
    previous.setAttribute('data-leaving', '');
    next.setAttribute('data-entering', '');
  }
}

function updateStory() {
  frame = undefined;
  if (!wideStory.matches) return;
  const readingLine = innerHeight * .53;
  let index = chapters.length - 1;
  while (index > 0 && chapters[index].getBoundingClientRect().top > readingLine) index--;
  if (index !== currentChapter) selectChapter(index);
}

function queueStoryUpdate() {
  if (wideStory.matches && frame === undefined) frame = requestAnimationFrame(updateStory);
}

for (const plate of plates) {
  plate.addEventListener('animationend', event => {
    if (event.animationName !== 'story-wipe' || plate !== plates[currentChapter]) return;
    plate.removeAttribute('data-entering');
    for (const item of plates) item.removeAttribute('data-leaving');
  });
}
window.addEventListener('scroll', queueStoryUpdate, { passive: true });
window.addEventListener('resize', queueStoryUpdate);
window.addEventListener('pageshow', queueStoryUpdate);
wideStory.addEventListener('change', queueStoryUpdate);
page.classList.add('story-ready');
queueStoryUpdate();

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.setAttribute('data-visible', '');
      observer.unobserve(entry.target);
    }
  }, { threshold: .12 });
  const animatedSections = document.querySelectorAll('.story-copy, .story-portraits, .story-portrait-inline, .founder-closing-inner');
  for (const section of animatedSections) observer.observe(section);
  page.classList.add('story-reveal-ready');
}
