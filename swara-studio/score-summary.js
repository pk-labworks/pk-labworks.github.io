export const bestLineAttempts=results=>results.map(result=>
  result.attempts.reduce((winner,attempt)=>!winner||attempt.score>winner.score?attempt:winner,null)
);

export function summarizeLineScores(scores){
  if(!scores.length||scores.some(score=>!Number.isFinite(score)))return null;
  const average=Math.round(scores.reduce((sum,score)=>sum+score,0)/scores.length);
  const lowest=Math.min(...scores),highest=Math.max(...scores);
  const linesFor=value=>scores.flatMap((score,index)=>score===value?[index+1]:[]);
  const below60=scores.filter(score=>score<60).length;
  return {average,score:below60?Math.min(average,59):average,lowest,lowestLines:linesFor(lowest),highest,highestLines:linesFor(highest),below60,total:scores.length};
}

export function lineScoreSummaryMarkup(scores){
  const stats=summarizeLineScores(scores);
  if(!stats)return '';
  const lines=indices=>`${indices.length===1?'Line':'Lines'} ${indices.join(', ')}`;
  return `<dl class="line-score-summary" aria-label="Line score summary">
    <div><dt>Lowest score</dt><dd>${stats.lowest}%<small>${lines(stats.lowestLines)}</small></dd></div>
    <div><dt>Highest score</dt><dd>${stats.highest}%<small>${lines(stats.highestLines)}</small></dd></div>
    <div><dt>Average score</dt><dd>${stats.average}%<small>Across ${stats.total} ${stats.total===1?'line':'lines'}</small></dd></div>
    <div><dt>Lines below 60%</dt><dd>${stats.below60} of ${stats.total}<small>${stats.below60===1?'line':'lines'}</small></dd></div>
  </dl>`;
}
