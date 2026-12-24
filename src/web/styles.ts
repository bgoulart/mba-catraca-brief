/**
 * Folha de estilo do produto, servida em `/estilo.css`. Fica fora do HTML para as
 * páginas levarem só o próprio conteúdo.
 *
 * A linguagem é a do ingresso de papel: canhoto destacável e picote, letreiro
 * condensado de cartaz nos títulos e códigos grandes, legíveis na portaria.
 */
export const STYLESHEET = `
:root {
  --ground: #e9ecf6;
  --paper: #ffffff;
  --ink: #17163b;
  --muted: #575678;
  --line: #c9cce0;
  --blue: #2b2bc4;
  --marigold: #ffcb1f;
  --go: #0a6e44;
  --stop: #b51d35;
  --display: "Big Shoulders Display", "Arial Narrow", "Roboto Condensed", sans-serif;
  --text: "Atkinson Hyperlegible", system-ui, sans-serif;
  --radius: 0.75rem;
}

*, *::before, *::after { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--ground);
  color: var(--ink);
  font: 1.0625rem/1.55 var(--text);
}

a { color: var(--blue); text-underline-offset: 0.18em; }
:focus-visible { outline: 3px solid var(--blue); outline-offset: 3px; }

h1, h2 {
  font-family: var(--display);
  line-height: 1.02;
  margin: 0;
  overflow-wrap: anywhere;
}
h1 { font-size: clamp(2.5rem, 7vw, 4rem); font-weight: 900; margin-bottom: 1.5rem; }
h2 { font-size: 1.75rem; font-weight: 800; margin-bottom: 1rem; }
p { margin: 0 0 1rem; max-width: 65ch; }
dl, dd { margin: 0; }
dt { color: var(--muted); font-size: 0.875rem; }
dd { overflow-wrap: anywhere; }

.wrap { width: min(100% - 2rem, 62rem); margin-inline: auto; }

/* Cabeçalho */
.masthead { background: var(--blue); color: #fff; border-bottom: 0.5rem solid var(--marigold); }
.masthead nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.5rem;
  padding-block: 0.875rem;
}
.masthead a { color: #fff; }
.masthead :focus-visible { outline-color: var(--marigold); }
.masthead .brand {
  margin-right: auto;
  font: 900 2rem/1 var(--display);
  color: var(--marigold);
  text-decoration: none;
}
.masthead form { margin: 0; }
.masthead button {
  min-height: 2.25rem;
  padding: 0.25rem 0.875rem;
  background: transparent;
  border: 2px solid #fff;
  color: #fff;
  font-size: 1rem;
}
.masthead button:hover { background: #fff; color: var(--blue); }

main { padding-block: 2.5rem 4rem; }

/* Formulários */
.field { margin-bottom: 1.125rem; }
.field label { display: block; font-weight: 700; margin-bottom: 0.25rem; }
input {
  width: 100%;
  min-height: 3rem;
  padding: 0.5rem 0.75rem;
  font: inherit;
  color: inherit;
  background: var(--paper);
  border: 2px solid #8a8cab;
  border-radius: 0.5rem;
}
input[aria-invalid="true"] { border-color: var(--stop); }
.field .error { display: block; margin-top: 0.25rem; }
.error { color: var(--stop); font-weight: 700; }

button, .button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 3rem;
  padding: 0.5rem 1.5rem;
  font: 700 1.0625rem var(--text);
  color: #fff;
  background: var(--blue);
  border: 2px solid var(--blue);
  border-radius: 0.5rem;
  text-decoration: none;
  cursor: pointer;
}
button:hover, .button:hover { background: var(--ink); border-color: var(--ink); }
.button--quiet, button.button--quiet { background: transparent; color: var(--stop); border-color: var(--stop); }
.button--quiet:hover, button.button--quiet:hover { background: var(--stop); border-color: var(--stop); color: #fff; }
button.button--danger { background: var(--stop); border-color: var(--stop); }
button.button--danger:hover { background: var(--ink); border-color: var(--ink); }

.panel {
  background: var(--paper);
  border-radius: var(--radius);
  padding: clamp(1.25rem, 4vw, 2rem);
}
.narrow { max-width: 28rem; }
.narrow button { width: 100%; }

.notice {
  padding: 0.875rem 1rem;
  background: var(--paper);
  border-left: 0.5rem solid var(--stop);
  border-radius: 0.5rem;
}
.empty {
  padding: 2rem;
  border: 2px dashed #9a9cbc;
  border-radius: var(--radius);
}
.empty p { margin: 0 0 0.5rem; }
.empty p:last-child { margin: 0; }

/* Ingresso */
.tickets { display: grid; gap: 1.25rem; }
.ticket {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 15rem;
  background: var(--paper);
  border-radius: var(--radius);
}
.ticket__body { padding: 1.5rem; }
.ticket__body h1, .ticket__body h2 { margin-bottom: 0.875rem; }
.ticket__body h2 { font-size: 2.25rem; }
.ticket__body h2 a { color: inherit; text-decoration: none; }
.ticket__stub {
  position: relative;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1.5rem;
  background: var(--marigold);
  border-left: 3px dashed var(--ink);
  border-radius: 0 var(--radius) var(--radius) 0;
}
.ticket__stub dt { color: var(--ink); }
.ticket__stub::before, .ticket__stub::after {
  content: "";
  position: absolute;
  left: -0.8rem;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 50%;
  background: var(--ground);
}
.ticket__stub::before { top: -0.75rem; }
.ticket__stub::after { bottom: -0.75rem; }
.facts { display: flex; flex-wrap: wrap; gap: 0.75rem 2.5rem; }
.price { font: 900 2.25rem/1 var(--display); white-space: nowrap; }

.ticket--link h2 a::after { content: ""; position: absolute; inset: 0; border-radius: var(--radius); }
.ticket--link h2 a:focus-visible { outline: none; }
.ticket--link:focus-within { outline: 3px solid var(--blue); outline-offset: 3px; }
.ticket--link:hover h2 a { color: var(--blue); }

/* Situação do ingresso e do evento */
.tag {
  display: inline-block;
  padding: 0.125rem 0.625rem;
  font-weight: 700;
  background: var(--paper);
  border: 2px solid currentColor;
  border-radius: 0.375rem;
}
.tag--confirmed, .tag--published { color: var(--go); }
.tag--pending, .tag--draft { color: #6b4a00; }
.tag--declined, .tag--cancelled, .tag--refunded { color: var(--stop); }
code { font: 700 1.75rem/1.1 var(--text); letter-spacing: 0.1em; white-space: nowrap; }

.buy { margin-top: 1.5rem; }
.soldout { font: 900 2.5rem/1 var(--display); color: var(--stop); margin: 0; }

/* Área do organizador */
.heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  margin-bottom: 1.5rem;
}
.heading h1 { margin: 0; }
.rows { list-style: none; margin: 0; padding: 0; background: var(--paper); border-radius: var(--radius); }
.rows li {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 1.5rem;
  padding: 1rem 1.25rem;
}
.rows li + li { border-top: 1px solid var(--line); }
.rows a { margin-right: auto; font: 800 1.5rem/1.1 var(--display); overflow-wrap: anywhere; }

.manage { display: grid; gap: 1.25rem; }
.manage > section { min-width: 0; }
.manage h1 { font-size: clamp(2.25rem, 5vw, 3rem); margin-bottom: 1rem; }
.manage .facts { margin-bottom: 1.5rem; }
.manage form { margin: 0; }
details { margin-top: 1.5rem; border-top: 1px solid var(--line); padding-top: 1rem; }
summary { cursor: pointer; }
summary h2 { display: inline; }
details form { padding-top: 1.25rem; }

.numbers { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.numbers div { display: flex; flex-direction: column-reverse; justify-content: flex-end; }
.numbers dd { font: 900 2.5rem/1 var(--display); font-variant-numeric: tabular-nums; }
.numbers .numbers__revenue {
  grid-column: 1 / -1;
  order: -1;
  padding: 0.875rem 1rem;
  background: var(--marigold);
  border-radius: 0.5rem;
}
.numbers__revenue dt { color: var(--ink); }
.numbers .numbers__revenue dd { font-size: 3.25rem; }

/* Resultado do check-in: precisa ser lido de relance na porta. */
.verdict {
  padding: 1rem 1.25rem;
  font: 900 2.25rem/1.05 var(--display);
  color: #fff;
  border-radius: 0.5rem;
}
.verdict--go { background: var(--go); }
.verdict--stop { background: var(--stop); }

@media (min-width: 56rem) {
  .manage { grid-template-columns: minmax(0, 3fr) minmax(0, 2fr); align-items: start; }
  .manage > section:first-of-type { grid-column: 1; grid-row: 1 / span 4; }
  .manage > section:not(:first-of-type) { grid-column: 2; }
}

@media (max-width: 36rem) {
  .ticket { grid-template-columns: minmax(0, 1fr); }
  .ticket__stub {
    border-left: 0;
    border-top: 3px dashed var(--ink);
    border-radius: 0 0 var(--radius) var(--radius);
  }
  .ticket__stub::before, .ticket__stub::after { top: -0.8rem; bottom: auto; }
  .ticket__stub::before { left: -0.75rem; }
  .ticket__stub::after { left: auto; right: -0.75rem; }
}
`;
