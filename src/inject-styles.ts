// Imported for its side effect: running at module scope, the default stylesheet lands in the document exactly once,
// no matter how many icons are mounted.

export const DEFAULT_ICON_CSS =
  '@layer cached-icon{' +
  // --cached-icon-size sets the font size and the wrapper is 1em, so em-based values inside the icon follow the
  // icon size; --cached-icon-descent is how far the icon reaches below the baseline, in the icon's em
  '.cached-icon-wrapper{display:inline-flex;align-items:center;justify-content:center;' +
  'font-size:var(--cached-icon-size,1em);width:1em;height:1em;' +
  'margin-bottom:calc(-1*var(--cached-icon-descent,0px))}' +
  // :where() keeps the specificity of .cached-icon-wrapper>svg for rules a consumer adds to the same layer
  '.cached-icon-wrapper:where(:not(.cached-icon-own-size))>svg{width:100%;height:100%}' +
  // opt-in: the svg keeps its width / height attributes and the wrapper takes its size
  '.cached-icon-wrapper.cached-icon-own-size{width:auto;height:auto}' +
  // object-fit is needed here because, unlike an SVG's viewBox, a raster image has no built-in way to keep its
  // aspect ratio when width/height are forced to 100% of the wrapper
  '.cached-icon-wrapper>img{width:100%;height:100%;object-fit:contain}' +
  '}';

if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.setAttribute('data-vue-cached-icon', '');
  style.textContent = DEFAULT_ICON_CSS;
  // first in the document, the layer is declared before any other and has the lowest priority of all layers
  document.head.prepend(style);
}
