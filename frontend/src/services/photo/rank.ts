/** PhotoTrace's rules for turning picture-to-text similarity into one possible place, or into no answer. */
export type Kind = 'landmark' | 'city' | 'country' | 'scene' | 'other';
export interface Match {
  name: string;
  /** Average cosine similarity. A way to compare matches, not a probability. */
  score: number;
}
export interface PlaceGuess {
  best: (Match & { kind: Kind }) | null;
  scene: string;
  closest: Match[];
}

export function guessPlace(places: [string, string][], full: number[], centre: number[]): PlaceGuess {
  const top = (kind: Kind) => {
    const list = places
      .map(([type, name], i) => ({ type, kind, name, score: (full[i] + centre[i]) / 2, full: full[i], centre: centre[i] }))
      .filter((item) => item.type === kind)
      .sort((x, y) => y.score - x.score);
    const best = list[0];
    // the leader must win in both views, not only on average
    return { ...best, list, stable: list.every((x) => x.full <= best.full && x.centre <= best.centre), gap: best.score - list[1].score };
  };
  const landmark = top('landmark');
  const city = top('city');
  const country = top('country');
  const scene = top('scene');
  const other = top('other');

  const choose = () => {
    const related = landmark.name.split(', ').slice(1).includes(city.name.split(', ')[0]);
    const regional = city.name.endsWith(`, ${country.name}`);
    // The limits below are PhotoTrace's tested cut-offs for refusing to answer.
    if (other.score >= scene.score - 0.003 || Math.max(landmark.score, city.score, country.score) < 0.257) return null;
    const cityGood = city.stable && city.score >= 0.265 && (city.gap >= 0.008 || regional);
    const landmarkGood = landmark.stable && landmark.score >= 0.279 && (landmark.gap >= 0.01 || (related && landmark.gap >= 0.004));
    if (landmarkGood && (related || !cityGood || landmark.score > city.score + 0.018)) return landmark;
    if (cityGood) return city;
    if (country.stable && country.score >= 0.26 && (country.gap >= 0.009 || regional)) return country;
    return null;
  };
  const best = choose();
  return {
    best: best && { kind: best.kind, name: best.name, score: best.score },
    scene: scene.name,
    closest: best ? best.list.slice(0, 3).map(({ name, score }) => ({ name, score })) : [],
  };
}
