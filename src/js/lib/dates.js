// Day keys and streak reset.
const day = (d = new Date()) =>
  d.getFullYear() +
  '-' +
  String(d.getMonth() + 1).padStart(2, '0') +
  '-' +
  String(d.getDate()).padStart(2, '0');
const yest = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return day(d);
};
if (S.last && S.last !== day() && S.last !== yest()) S.streak = 0;
document.documentElement.dataset.theme = S.theme || 'dark';
