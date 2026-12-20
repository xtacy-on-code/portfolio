/**
 * Turns the content in site.ts into HTML strings. vite.config.ts calls renderPage() at
 * build time and puts the result into index.html, so the page is readable without
 * JavaScript and search engines see every word.
 */
import { about, contact, credits, india, person, projects, stops, wins, type Project } from './site.ts'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }
export const power = (n: number) => `10${String(n).replace(/./g, (c) => SUP[c] ?? c)}`

const arrow = `<svg class="icon" viewBox="0 0 256 256" aria-hidden="true"><path d="M221.66 133.66l-72 72a8 8 0 0 1-11.32-11.32L196.69 136H40a8 8 0 0 1 0-16h156.69l-58.35-58.34a8 8 0 0 1 11.32-11.32l72 72a8 8 0 0 1 0 11.32Z"/></svg>`
const external = `<svg class="icon" viewBox="0 0 256 256" aria-hidden="true"><path d="M200 64v104a8 8 0 0 1-16 0V83.31L69.66 197.66a8 8 0 0 1-11.32-11.32L172.69 72H88a8 8 0 0 1 0-16h104a8 8 0 0 1 8 8Z"/></svg>`

/** Segment element: the zoom engine reads data-z ("start end") to map scroll to scale. */
const seg = (z: [number, number]) => `data-z="${z[0]} ${z[1]}"`

function hero(): string {
  return `
<section id="orbit" class="stop stop-hero" ${seg([7.32, 7.12])} aria-labelledby="orbit-title">
  <div class="wrap hero-grid">
    <div class="hero-copy">
      <h1 id="orbit-title" class="display" data-reveal="lines">${esc(person.name)}</h1>
      <p class="lede" data-reveal>${esc(person.lede)}</p>
      <ul class="chips" aria-label="Hackathon results" data-reveal>
        ${wins.map((w) => `<li><span class="chip-place">${esc(w.place)}</span>${esc(w.event.split(',')[0].replace('Hacktoberfest ', ''))}</li>`).join('')}
      </ul>
      <div class="hero-actions" data-reveal>
        <a class="btn btn-accent" href="#work">See projects ${arrow}</a>
        <span class="hint">Scroll to zoom in</span>
      </div>
    </div>
  </div>
</section>`
}

function indiaStop(): string {
  return `
<div class="travel" ${seg([7.12, 6.46])} aria-hidden="true"></div>
<section id="india" class="stop stop-india" ${seg([6.46, 6.34])} aria-labelledby="india-title">
  <div class="wrap">
    <h2 id="india-title" class="sr-only">Where I am from</h2>
    <div class="bio-lines">
      ${india.lines.map((l) => `<p class="bio-line" data-reveal>${esc(l)}</p>`).join('')}
    </div>
  </div>
</section>
<div class="travel travel-dive" ${seg([6.34, 0.12])}>
  <p class="dive-caption" data-dive-caption>${esc(india.dive)}</p>
</div>`
}

function deskStop(): string {
  return `
<section id="desk" class="stop stop-desk" ${seg([0.12, -0.12])} aria-labelledby="desk-title">
  <div class="wrap desk-grid">
    <div class="col-text">
      <h2 id="desk-title" class="h2" data-reveal="lines">About</h2>
      ${about.paragraphs.map((p) => `<p class="body" data-reveal>${esc(p)}</p>`).join('')}

      <h3 class="h3" data-reveal>Experience</h3>
      <ol class="xp" data-reveal>
        ${about.experience
          .map(
            (x) => `<li>
          <p class="xp-role">${esc(x.role)}<span class="xp-org">${esc(x.org)}</span></p>
          <p class="xp-when">${esc(x.when)}</p>
          <p class="xp-note">${esc(x.note)}</p>
        </li>`,
          )
          .join('')}
      </ol>

      <h3 class="h3" data-reveal>Toolbox</h3>
      <dl class="toolbox" data-reveal>
        ${about.toolbox.map((t) => `<div><dt>${esc(t.area)}</dt><dd>${esc(t.items)}</dd></div>`).join('')}
      </dl>

      <h3 class="h3" data-reveal>Off the clock</h3>
      <p class="body" data-reveal>${esc(about.offClock)}</p>

      <nav class="hub" aria-label="On the desk" data-reveal>
        <p class="mono-label">On the desk</p>
        <ul>
          ${about.hub.map((h) => `<li><a href="${h.href}" data-hub="${h.object.toLowerCase()}"><span>${esc(h.object)}</span>${esc(h.goes)}</a></li>`).join('')}
        </ul>
      </nav>
    </div>
  </div>
  <div class="hub-tag" data-hub-tag hidden></div>
</section>
<div class="travel" ${seg([-0.12, -0.94])} aria-hidden="true"></div>`
}

function tile(p: Project, i: number): string {
  return `
<article class="tile tile-${i}" data-reveal>
  <a class="tile-art" href="#work-${p.slug}" data-tile-art="${i}" data-art="${p.art}" data-case="${p.slug}" aria-label="${esc(p.name)} case study">
    <span class="tile-art-frame"></span>
  </a>
  <div class="tile-body">
    <p class="tile-meta">${p.meta.map(esc).join('<span aria-hidden="true"> · </span>')}</p>
    <h3 class="h3 tile-name"><a href="#work-${p.slug}" data-case="${p.slug}">${esc(p.name)}</a></h3>
    <p class="tile-pitch">${esc(p.pitch)}</p>
    <ul class="tile-highlights">${p.highlights.map((h) => `<li>${esc(h)}</li>`).join('')}</ul>
    <p class="tile-stack">${p.stack.slice(0, 6).map(esc).join(' · ')}</p>
    <a class="btn btn-ghost" href="#work-${p.slug}" data-case="${p.slug}">Read the case study ${arrow}</a>
  </div>
</article>`
}

function workStop(): string {
  return `
<section id="work" class="stop stop-work" ${seg([-0.94, -1.06])} aria-labelledby="work-title">
  <div class="wrap">
    <h2 id="work-title" class="h2" data-reveal="lines">Selected work</h2>
    <ul class="wins" aria-label="Wins">
      ${wins
        .map(
          (w) => `<li data-reveal>
        <span class="win-place">${esc(w.place)}</span>
        <span class="win-text"><span class="win-event">${esc(w.event)}</span><span class="win-detail">${esc(w.detail)}</span></span>
      </li>`,
        )
        .join('')}
    </ul>
    <div class="tiles">
      ${projects.map(tile).join('')}
    </div>
  </div>
</section>
<div class="travel" ${seg([-1.06, -7.88])} aria-hidden="true"></div>`
}

function contactStop(): string {
  const email = person.email
    ? `<div class="email-row" data-reveal>
        <a class="email" href="mailto:${esc(person.email)}">${esc(person.email)}</a>
        <button class="btn btn-ghost" type="button" data-copy="${esc(person.email)}" aria-live="polite">Copy email</button>
      </div>`
    : ''
  const links = [
    { label: 'GitHub', href: person.github },
    { label: 'LinkedIn', href: person.linkedin },
    ...(person.resume ? [{ label: 'Résumé', href: person.resume }] : []),
  ]
  return `
<section id="contact" class="stop stop-contact" ${seg([-7.88, -8.12])} aria-labelledby="contact-title">
  <div class="wrap">
    <h2 id="contact-title" class="display display-sm" data-reveal="lines">${esc(contact.heading)}</h2>
    <p class="lede" data-reveal>${esc(contact.body)}</p>
    ${email}
    <ul class="contact-links" data-reveal>
      ${links.map((l) => `<li><a href="${esc(l.href)}" rel="noopener" target="_blank">${esc(l.label)} ${external}</a></li>`).join('')}
    </ul>
    <button class="btn btn-ghost back-to-orbit" type="button" data-back-to-orbit>Back to orbit</button>
  </div>
</section>`
}

function caseStudy(p: Project): string {
  return `
<article class="case" id="case-${p.slug}" data-case-article="${p.slug}" hidden aria-labelledby="case-${p.slug}-title">
  <header class="case-head">
    <p class="tile-meta">${p.meta.map(esc).join('<span aria-hidden="true"> · </span>')}</p>
    <h2 id="case-${p.slug}-title" class="h2">${esc(p.name)}</h2>
    <p class="lede">${esc(p.pitch)}</p>
    ${p.links.length ? `<ul class="case-links">${p.links.map((l) => `<li><a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} ${external}</a></li>`).join('')}</ul>` : ''}
  </header>
  <div class="case-body">
    <section><h3 class="h3">The problem</h3><p class="body">${esc(p.problem)}</p></section>
    <section><h3 class="h3">My role</h3><p class="body">${esc(p.role)}</p></section>
    <section><h3 class="h3">What I built</h3><ul class="case-list">${p.built.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></section>
    <section><h3 class="h3">The hard parts</h3>
      <dl class="case-hard">${p.hard.map((h) => `<div><dt>${esc(h.title)}</dt><dd>${esc(h.body)}</dd></div>`).join('')}</dl>
    </section>
    <section><h3 class="h3">Stack</h3><p class="tile-stack">${p.stack.map(esc).join(' · ')}</p></section>
    ${p.status ? `<p class="case-status">${esc(p.status)}</p>` : ''}
  </div>
</article>`
}

export function renderMain(): string {
  return [hero(), indiaStop(), deskStop(), workStop(), contactStop()].join('\n')
}

export function renderRuler(): string {
  return `
<nav class="ruler" aria-label="Zoom level" data-ruler>
  <ol class="ruler-stops">
    ${stops
      .map(
        (s) => `<li style="--z:${s.z}"><a href="#${s.id}" data-stop="${s.id}" data-z="${s.z}"><span class="ruler-pow">${power(s.exponent)} m</span><span class="ruler-name">${esc(s.label)}</span></a></li>`,
      )
      .join('')}
  </ol>
  <div class="ruler-track" data-ruler-track aria-hidden="true">
    <div class="ruler-ticks" data-ruler-ticks></div>
    <div class="ruler-thumb" data-ruler-thumb><span class="ruler-dot"></span><span class="ruler-value" data-ruler-value></span></div>
  </div>
</nav>`
}

export function renderDialog(): string {
  return `
<dialog class="case-dialog" data-case-dialog data-lenis-prevent aria-label="Case study">
  <div class="case-sheet">
    <button class="case-close" type="button" data-case-close aria-label="Close case study">
      <svg class="icon" viewBox="0 0 256 256" aria-hidden="true"><path d="M205.66 194.34a8 8 0 0 1-11.32 11.32L128 139.31l-66.34 66.35a8 8 0 0 1-11.32-11.32L116.69 128 50.34 61.66a8 8 0 0 1 11.32-11.32L128 116.69l66.34-66.35a8 8 0 0 1 11.32 11.32L139.31 128Z"/></svg>
    </button>
    ${projects.map(caseStudy).join('')}
  </div>
</dialog>`
}

export function renderFooter(): string {
  return `
<footer class="site-footer">
  <div class="wrap">
    <p>© 2026 ${esc(person.name)}</p>
    <p>${credits.map(esc).join(' ')}</p>
  </div>
</footer>`
}
