// Phones get the controller, everything else gets the game. "?play" and "?pad" override the choice.
const q = new URLSearchParams(location.search), phone = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);
if (q.has('pad') || (phone && !q.has('play'))) void import('./pad.ts'); else void import('./main.ts');
export {};
