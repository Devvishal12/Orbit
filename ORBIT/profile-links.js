export function fullProfileUrl(name, parent) {
  if (name.toLowerCase() === 'earth') return './earth-profile.html';
  const query = new URLSearchParams({ object: name });
  if (parent) query.set('parent', parent.toLowerCase());
  return './object-profile.html?' + query;
}
