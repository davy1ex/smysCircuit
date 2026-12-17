export function participantColor(index:number) {
  return ['#52d7e5','#f1a3ab','#bca5ff','#e5b675','#83cfaa','#89b8ee'][index%6] ?? '#52d7e5';
}
