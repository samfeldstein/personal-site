// The gallery's row heights in src/styles/photos.css (--row), as numbers. A row
// stretches to fill the width, by about 1.3 on average.
const ROW = { small: 160, wide: 320, vw: 22, from: 728, to: 1455, stretch: 1.3 };

export const ratioOf = ({ width, height }) => +(width / height).toFixed(3);

export function sizes(ratio) {
  const r = ratio * ROW.stretch;
  const phone = r * ROW.small;
  return `(min-width: ${ROW.to}px) ${Math.round(r * ROW.wide)}px, (min-width: ${ROW.from}px) ${(r * ROW.vw).toFixed(1)}vw, ${phone > 340 ? "100vw" : `${Math.round(phone)}px`}`;
}
