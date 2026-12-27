// Four original folded-metal insignia, built from interlocking kites.
export function crest(i: number) {
  const [base, mid, glow] = [
    ['#0c1639', '#234ebe', '#70d9ff'],
    ['#3a101c', '#d14129', '#ffc769'],
    ['#052333', '#068785', '#72ffde'],
    ['#25163f', '#7139c3', '#ebacff'],
  ][i]
  const spokes = [6, 8, 4, 5][i]
  const repeat = (count: number, markup: string) =>
    Array.from(
      { length: count },
      (_, j) => '<g transform="rotate(' + (360 * j) / count + ')">' + markup + '</g>',
    ).join('')
  return `<svg viewBox="0 0 220 460" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
 <defs><radialGradient id="halo${i}"><stop stop-color="${glow}"/><stop offset=".42" stop-color="${mid}"/><stop offset="1" stop-color="${base}"/></radialGradient>
 <linearGradient id="blade${i}" x2="0" y2="1"><stop stop-color="white"/><stop offset=".35" stop-color="${glow}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs>
 <rect width="220" height="460" fill="${base}"/>
 <ellipse cx="110" cy="184" rx="164" ry="253" fill="url(#halo${i})"/>
 <g transform="translate(110 185)">
 ${repeat(16, '<path d="M0 -102 -22 -270 0 -207Z" fill="' + base + '" opacity=".34"/>')}
 ${Array.from({ length: 9 }, (_, n) => '<path d="M-120 -' + (n * 14 + 52) + 'l120 -105 120 105M-120 ' + (n * 15 + 32) + 'l120 105 120 -105" fill="none" stroke="' + glow + '" opacity=".28"/>').join('')}
 <g fill="none" stroke="${glow}"><circle r="97" opacity=".45"/><circle r="93" stroke-dasharray="1 5"/><circle r="77" opacity=".6"/><path d="M0 -190V178M-110 0H110" opacity=".42"/></g>
 ${repeat(4, '<path fill="' + glow + '" d="M-3 -97 0 -105 3 -97 0 -89Z"/>')}
 ${repeat(spokes, '<path fill="' + base + '" d="M0 -89 24 -40 0 -8 -24 -40Z"/><path fill="url(#blade' + i + ')" d="M0 -87 17 -43 0 -18 -17 -43Z"/><path fill="' + mid + '" d="M0 -87V-18L17 -43Z"/><path fill="' + base + '" d="M0 -62 6 -41 0 -28 -6 -41Z"/>')}
 <path fill="${base}" stroke="${glow}" stroke-width="2" d="M0 -29 26 0 0 29 -26 0Z"/>
 <path fill="#fff" d="M0 -19 5 -5 15 0 5 5 0 19 -5 5 -15 0 -5 -5Z"/>
 </g>
 <path fill="none" stroke="${glow}" opacity=".75" d="M9 16v54l9 9v37M211 16v54l-9 9v37M18 256v37l-9 9v24M202 256v37l9 9v24"/>
 </svg>`
}
