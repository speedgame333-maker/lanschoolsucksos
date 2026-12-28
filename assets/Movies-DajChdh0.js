// The Movies app: a window that shows one website.
// To change the site, change this address. Some sites (Tubi, chess.com) don't allow this and show up blank.
const MOVIES_URL = 'https://s3.amazonaws.com/bulsobk/index.html#/embed?w=https://milkbox.fyi'

const el = (type, props) => ({ $$typeof: Symbol.for('react.transitional.element'), type, key: null, ref: null, props })
export default function Movies() {
  return el('iframe', { className: 'ls-movies', src: MOVIES_URL, title: 'Movies', allow: 'autoplay; fullscreen; encrypted-media; picture-in-picture' })
}
