// Parts of station names that stay in capitals: station kinds and compass directions.
const CAPITALS = new Set(
  'AAF AFB AP FH MCAS NAS NWS PWC RS USBR WBAS WFO WSO WTP N S E W NE NW SE SW NNE ENE ESE SSE SSW WSW WNW NNW'.split(
    ' ',
  ),
);
/** 'BOSTON LOGAN INTL AP, MA US' as 'Boston Logan Intl AP'. */
export function stationName(raw: string): string {
  return raw.replace(/, [A-Z]{2} [A-Z]{2}$/, '').replace(/[A-Z0-9']+/g, (word) => {
    if (CAPITALS.has(word) || /\d/.test(word)) return word;
    return word.toLowerCase().replace(/^(mc|[od]')?([a-z])/, (_, prefix = '', letter) => {
      const start = prefix && prefix[0].toUpperCase() + prefix.slice(1);
      return start + letter.toUpperCase();
    });
  });
}
